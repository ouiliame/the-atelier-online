// Audio travels between nearby players. Only SDP and ICE are relayed by the
// room. The Cloudflare STUN endpoint is documented at
// https://developers.cloudflare.com/realtime/sfu/get-started/connection-patterns/
const rtc = {iceServers: [{urls: 'stun:stun.cloudflare.com:3478'}]}
const near = 1.6, far = 10
const size = data => new TextEncoder().encode(JSON.stringify(data)).length

export function voice({send, notice, change}) {
  const peers = new Map(), muted = new Set()
  let quiet=false
  let me, players = [], context, output, mic, pending, next = 0, lastWarning = -Infinity
  const available = () => globalThis.RTCPeerConnection && (globalThis.AudioContext || globalThis.webkitAudioContext)
  const alive = p => peers.get(p.id) === p

  // Enter the audio graph on the join gesture, even for listeners who will
  // never grant microphone permission.
  function enableAudio() {
    const AudioGraph = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!AudioGraph) return
    if (!context) {
      context = new AudioGraph()
      output = context.createDynamicsCompressor()
      output.threshold.value = -10
      output.knee.value = 10
      output.ratio.value = 6
      output.connect(context.destination)
    }
    if (context.state !== 'running') context.resume().catch(() => {})
    for (const p of peers.values()) {
      if (!p.source && p.stream) listen(p)
      if (p.audio?.paused) p.audio.play().catch(() => {})
    }
  }

  function listen(p) {
    // Chromium can leave a remote Web Audio source silent without a media
    // sink. Keep it muted so only the spatial mix reaches the speakers.
    const audio = p.audio = new Audio()
    audio.muted = true
    audio.autoplay = true
    audio.srcObject = p.stream
    audio.play().catch(() => {})
    p.source = context.createMediaStreamSource(p.stream)
    p.gain = context.createGain()
    p.gain.gain.value = 0
    p.pan = context.createStereoPanner()
    p.source.connect(p.gain).connect(p.pan).connect(output)
    mix(p)
  }

  function mix(p) {
    if (!p.gain) return
    const t = Math.max(0, Math.min(1, (p.distance - near) / (far - near)))
    const volume = quiet || muted.has(p.id) || !p.speaking ? 0 : .92 * (1-t)**2 * (1+t)
    const now = context.currentTime
    if (p.volume !== volume) p.gain.gain.setTargetAtTime(volume, now, volume ? .055 : .012)
    if (p.balance !== p.right) p.pan.pan.setTargetAtTime(p.right, now, .055)
    p.volume = volume
    p.balance = p.right
  }

  function mute(id, on = true) {
    if (on) muted.add(id)
    else muted.delete(id)
    const p = peers.get(id)
    if (p) mix(p)
  }

  function signal(p, data) {
    const message = {type:'signal', to:p.id, data:{key:p.key, ...data}}
    if (alive(p) && size(message) < 16000) send(message)
  }

  function close(p, notify = true) {
    if (!alive(p)) return
    if (notify && p.key && p.pc) signal(p, {bye:true})
    peers.delete(p.id)
    clearTimeout(p.batch)
    if (p.audio) {
      p.audio.pause()
      p.audio.srcObject = null
    }
    p.source?.disconnect()
    p.gain?.disconnect()
    p.pan?.disconnect()
    p.pc?.close()
    p.stream?.getTracks().forEach(t => t.stop())
  }

  function failed(p) {
    if (!alive(p)) return
    const now = performance.now()
    if (now - lastWarning > 30000) {
      lastWarning = now
      notice('Couldn’t connect to a nearby voice. Retrying.')
    }
    close(p)
  }

  // Serialize ICE and SDP operations. A delayed candidate from a previous
  // session must never be applied to a new connection for the same player.
  function enqueue(p, work) {
    p.queue = p.queue.then(() => alive(p) && work()).catch(() => failed(p))
  }

  function transmit(p) {
    if (!p.sender) return
    // Stop sending samples outside earshot, even if the receiver changes gain.
    // Keep the connection a little longer to avoid renegotiating at the edge.
    const track = p.distance < far && mic ? mic : null
    if (p.outgoing === track) return
    p.outgoing = track
    enqueue(p, () => p.sender.replaceTrack(p.outgoing))
  }

  function open(p, offer) {
    const pc = p.pc = new RTCPeerConnection(rtc)
    p.started = performance.now()
    const ice = []
    function flush() {
      p.batch = 0
      if (!p.described || !ice.length || !alive(p)) return
      signal(p, {ice: ice.splice(0)})
    }
    pc.onicecandidate = e => {
      if (!alive(p)) return
      if (!e.candidate) return flush()
      // One audio transport. Batch all interfaces and STUN results to stay
      // under the room's signaling budget even when 11 peers arrive together.
      if (ice.length < 24 && size(ice) + size(e.candidate.toJSON()) < 14500) ice.push(e.candidate.toJSON())
      if (!p.batch) p.batch = setTimeout(flush, 95)
    }
    pc.ontrack = e => {
      if (!alive(p) || e.track.kind !== 'audio' || p.stream) return
      p.stream = new MediaStream([e.track])
      if (context) listen(p)
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') failed(p)
      if (pc.connectionState === 'connected') p.disconnected = 0
      if (pc.connectionState === 'disconnected') p.disconnected = performance.now()
    }
    enqueue(p, async () => {
      let transceiver
      if (offer) {
        await pc.setRemoteDescription(offer)
        transceiver = pc.getTransceivers()[0]
        transceiver.direction = 'sendrecv'
      } else {
        transceiver = pc.addTransceiver('audio', {direction:'sendrecv'})
      }
      if (!alive(p)) return
      p.sender = transceiver.sender
      transmit(p)
      await pc.setLocalDescription(offer ? await pc.createAnswer() : await pc.createOffer())
      if (!alive(p)) return
      signal(p, {description: pc.localDescription.toJSON()})
      p.described = true
      flush()
    })
  }

  function receive(msg) {
    const p = peers.get(msg?.from), data = msg?.data
    if (msg?.type !== 'signal' || !p || typeof data?.key !== 'string' ||
        data.key.length > 64 || !data.key || size(data) > 16000) return
    // Only the lower ID makes offers. The higher ID requests one once its
    // own player snapshot confirms the two are nearby. No offer collision.
    if (data.ready && p.caller) {
      if (p.key === data.key) return
      if (p.pc) {
        close(p, false)
        sync(me, players)
      }
      const fresh = peers.get(msg.from)
      if (fresh) {
        fresh.key = data.key
        open(fresh)
      }
      return
    }
    if (p.key !== data.key) return
    if (data.bye) return close(p, false)
    const d = data.description
    if (d && typeof d.sdp === 'string') {
      // Accept a single audio media section only.
      const media = d.sdp.match(/^m=.*/gm)
      if (media?.length !== 1 || !media[0].startsWith('m=audio ')) return
      if (!p.caller && !p.pc && d.type === 'offer') open(p, d)
      else if (p.caller && p.pc && d.type === 'answer' && !p.answered) {
        p.answered = true
        enqueue(p, () => p.pc.setRemoteDescription(d))
      }
    } else if (p.pc && Array.isArray(data.ice) && data.ice.length <= 24) {
      enqueue(p, async () => {
        if (!p.pc.remoteDescription) return
        for (const c of data.ice) {
          if (typeof c?.candidate === 'string') await p.pc.addIceCandidate(c).catch(() => {})
        }
      })
    }
  }

  function sync(self, roster) {
    if (me && self?.id !== me.id) stop()
    me = self
    players = roster || []
    if (!me || !available()) return
    const now = performance.now(), seen = new Set()
    const sin = Math.sin(me.yaw || 0), cos = Math.cos(me.yaw || 0)
    for (const player of players) {
      const id = player.id
      if (id === me.id || (!mic && !player.mic) || seen.size === 11) continue
      const dx = player.x - me.x, dz = player.z - me.z, distance = Math.hypot(dx, dz)
      let p = peers.get(id)
      if (!(distance < far + (p ? 2 : .75))) continue
      seen.add(id)
      if (!p) {
        const caller = String(me.id) < String(id)
        p = {id, caller, key:caller ? null : Date.now().toString(36)+'-'+(++next), ask:0, queue:Promise.resolve()}
        peers.set(id, p)
      }
      p.distance = distance
      p.speaking = !!player.mic
      // In this Y-up scene camera forward is (sin(yaw),0,cos(yaw)).
      p.right = .78 * (dz * sin - dx * cos) / Math.max(distance, .65)
      if (!p.pc && !p.caller && now >= p.ask) {
        p.ask = now + 1100
        signal(p, {ready:true})
      }
      if (p.pc && (p.disconnected ? now - p.disconnected > 5000 :
          p.pc.connectionState !== 'connected' && now - p.started > 18000)) {
        failed(p)
        continue
      }
      transmit(p)
      mix(p)
    }
    for (const p of peers.values()) if (!seen.has(p.id)) close(p)
  }

  function release() {
    pending = null
    if (!mic) return
    const old = mic
    mic = null
    old.onended = null
    old.stop()
    change(false)
    send({type:'mic', on:false})
  }

  async function toggle() {
    if (mic || pending) {
      release()
      sync(me, players)
      return false
    }
    if (!available() || !navigator.mediaDevices?.getUserMedia) {
      notice('Voice needs a browser with microphone access on HTTPS.')
      return false
    }
    enableAudio()
    const request = pending = {}
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {echoCancellation:true, noiseSuppression:true, autoGainControl:true, channelCount:1}
      })
      if (request !== pending) {
        stream.getTracks().forEach(t => t.stop())
        return false
      }
      pending = null
      mic = stream.getAudioTracks()[0]
      mic.onended = () => {
        release()
        sync(me, players)
        notice('Microphone disconnected.')
      }
      change(true)
      send({type:'mic', on:true})
      sync(me, players)
      return true
    } catch (error) {
      if (pending === request) {
        pending = null
        notice(error.name === 'NotAllowedError' ? 'Allow microphone access in your browser to talk.' :
          'Couldn’t open your microphone. Check your audio input.')
      }
      return false
    }
  }

  function stop() {
    release()
    for (const p of peers.values()) close(p, false)
    muted.clear()
    context?.close().catch(() => {})
    me = context = output = null
    players = []
  }

  function hush(on) {
    quiet=on
    // Never resume a live microphone without a new deliberate action.
    if(on)release()
    for(const p of peers.values())mix(p)
  }
  return {toggle, sync, receive, stop, enableAudio, mute, hush, get outputContext(){return context}}
}
