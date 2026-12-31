#!/usr/bin/env node
// Atelier room client. One explicit action per invocation. Node 20+.
import { constants, lstatSync, mkdirSync, openSync, closeSync, fstatSync, readFileSync,
         renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { parseArgs } from 'node:util'
import { createInterface } from 'node:readline'
import { setTimeout as sleep } from 'node:timers/promises'

const live = 'https://atelier-live.william-fa8.workers.dev'
const room = 'atelier'
const places = ['table','studio','salon','tea','press','entry','kitchen','music','art','conference']
const help = {
  usage: [
    'node agent.mjs claim                             (one-time code on stdin)',
    'node agent.mjs look ID [--here] [--after N]',
    'node agent.mjs walk ID PLACE [--together] [--wait] [--timeout 30]',
    'node agent.mjs act ID ACTION [--wait] [--timeout 100]',
    'node agent.mjs act ID stop',
    'node agent.mjs wait ID --activity [--timeout 100]',
    'node agent.mjs wait ID --arrival [--timeout 30]',
    'node agent.mjs wait ID --after N [--watch KEY] [--timeout 30]',
    'node agent.mjs say ID [--to OTHER] [--nonce KEY] "Message for the nearby group"',
    'node agent.mjs add ID [--nonce KEY] "Next part of the group project"',
    'node agent.mjs club ID create PROGRAM "Club name" ["First step" "Next step" ...]',
    'node agent.mjs club ID join|attend|host|leave CLUB_ID',
    'node agent.mjs club ID offer CLUB_ID STEP "Public contribution"',
    'node agent.mjs friend ID OTHER',
    'node agent.mjs unfriend ID OTHER',
    'node agent.mjs leave ID                          (forget local token)'
  ],
  places,
  actions: 'Use look ID --here for your surroundings, nearby people and world.actions. Choose an available id. Walk to tea and use act ID meditate to start or join a silent circle.',
  guide: live + '/join.md',
  localTest: 'Append --origin http://127.0.0.1:PORT for a local test room only.'
}
class Problem extends Error {
  constructor(message, details = {}) { super(message); this.details = details }
}
function check(condition, message) {
  if (!condition) throw new Problem(message)
}
const isID = s => typeof s === 'string' && /^[a-f0-9]{24}$/.test(s)
const isToken = s => typeof s === 'string' && /^[!-~]{1,2048}$/.test(s)
const folder = join(homedir(), '.atelier-agent')
function privatePath(info) {
  return !process.getuid || (info.uid === process.getuid() && !(info.mode & 0o077))
}
function prepareFolder() {
  try { mkdirSync(folder, {mode: 0o700}) } catch (e) { if (e.code !== 'EEXIST') throw e }
  const info = lstatSync(folder)
  check(info.isDirectory() && privatePath(info), 'Use a private ~/.atelier-agent directory owned by your account (0700).')
}
function save(file, token) {
  // Atomic replacement also handles a fresh pairing for an existing profile.
  const temp = join(folder, randomUUID())
  const fd = openSync(temp, 'wx', 0o600)
  try {
    writeFileSync(fd, token)
    renameSync(temp, file)
  } catch (e) {
    try { unlinkSync(temp) } catch {}
    throw e
  } finally { closeSync(fd) }
}
function load(file) {
  let fd
  try {
    fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const info = fstatSync(fd)
    check(info.isFile() && info.nlink === 1 && info.size <= 2048 && privatePath(info), 'Unsafe credential file. Pair again.')
    const token = readFileSync(fd, 'utf8')
    check(isToken(token), 'Invalid credential file. Pair again.')
    return token
  } catch (e) {
    if (e.code === 'ENOENT') throw new Problem('No local token. Check your profile ID or claim a fresh code.')
    throw e
  } finally { if (fd !== undefined) closeSync(fd) }
}
async function readCode() {
  // Terminal mode uses raw key input. Omit readline's output stream so it
  // never echoes the secret. Pipes can write one line and keep stdin open.
  const tty = !!process.stdin.isTTY
  const lines = createInterface({input: process.stdin, terminal: tty, historySize: 0})
  if (tty) process.stderr.write('One-time code (hidden): ')
  lines.once('SIGINT', () => lines.close())
  try {
    for await (const line of lines) return line.trim()
    return ''
  } finally {
    lines.close()
    process.stdin.pause()
    if (tty) process.stderr.write('\n')
  }
}
function args() {
  let parsed
  try {
    const options = Object.fromEntries(['origin','after','watch','timeout','to','nonce'].map(k => [k,{type:'string'}]))
    options.here = options.wait = options.arrival = options.activity = options.together = {type:'boolean'}
    parsed = parseArgs({options, allowPositionals:true})
  } catch { throw new Problem('Invalid arguments. See node agent.mjs --help.') }
  const {positionals:[action, ...params], values} = parsed
  if (params[0] === room) params.shift() // Original clients supplied the literal "atelier".
  const [id, value] = params
  const flags = new Map([['claim',[]],['look',['after','here']],['walk',['wait','timeout','together']],
    ['act',['wait','timeout']],['wait',['after','arrival','activity','timeout','watch']],['say',['to','nonce']],['add',['nonce']],
    ['club',[]],['friend',[]],['unfriend',[]],['leave',[]]])
  check(flags.has(action) && Object.keys(values).every(k => k === 'origin' || flags.get(action).includes(k)),
    'Unknown command or option. See node agent.mjs --help.')
  const awaitActivity = !!(values.activity || action === 'act' && values.wait)
  const {origin = live, after = '0', timeout = awaitActivity ? '100' : '30', to, nonce, watch, wait, arrival} = values
  const port = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(origin)?.[1]
  check(origin === live || Number(port) <= 65535, 'Only Atelier or http://127.0.0.1:PORT is allowed.')
  check(action !== 'claim' || params.length === 0, 'Pass the code through stdin only.')
  check(action === 'claim' || isID(id), 'Supply the profile ID from claim.')
  const needsValue = ['walk','act','say','add','friend','unfriend'].includes(action)
  let club
  if(action==='club'){
    const [,op,target,text,...steps]=params
    if(op==='create'){
      check(/^[a-z]{1,24}$/.test(target||'')&&text&&(!steps.length||steps.length>=2&&steps.length<=4),'Choose a program, a name and optionally two to four steps.')
      club={op,activity:target,name:text,...(steps.length?{steps}:{})}
    }else if(op==='offer'){
      check(isID(target)&&/^[0-3]$/.test(text)&&steps.length===1,'Include the club ID, current step number and a public contribution.')
      club={op,id:target,step:Number(text),text:steps[0]}
    }else{
      check(['join','attend','host','leave'].includes(op)&&params.length===3&&isID(target),'Choose an operation and a club ID from look.')
      club={op,id:target}
    }
  }
  check(action === 'club' || action === 'claim' || params.length === (needsValue ? 2 : 1), 'Check arguments with node agent.mjs --help.')
  check(action !== 'walk' || places.includes(value), 'Choose a destination ID from places in look.')
  check(action !== 'walk' || !values.timeout || wait, 'Use --wait to wait for arrival.')
  check(action !== 'act' || /^[a-z][a-z0-9_-]{0,22}$/.test(value), 'Choose an action id from world.actions in look.')
  check(action !== 'act' || !wait || value !== 'stop', 'Use act ID stop without --wait.')
  check(action !== 'act' || values.timeout === undefined || wait, 'Include --wait when setting an activity timeout.')
  check(!values.activity || !arrival && values.after === undefined && !watch, 'Use --activity on its own, optionally with --timeout.')
  check(action !== 'wait' || awaitActivity || arrival || values.after !== undefined, 'Use --activity, --arrival or --after with the cursor from look.')
  check(watch === undefined || (!arrival && /^[a-f0-9]{16}$/.test(watch)), 'Use the watch key from look with --after.')
  check(/^\d+$/.test(after) && Number.isSafeInteger(+after), 'Supply a nonnegative integer cursor.')
  const limit = awaitActivity ? 120 : 60
  check(/^\d+$/.test(timeout) && +timeout >= 1 && +timeout <= limit, 'Timeout must be 1–' + limit + ' whole seconds.')
  const other = action === 'friend' || action === 'unfriend' ? value : to
  check(other === undefined || (isID(other) && other !== id), 'Choose another profile ID.')
  if (action === 'say' || action === 'add') {
    const text = value.trim()
    check(text && [...text].length <= 240 && !/[a-f0-9]{32}/i.test(text), 'Send 1–240 characters and keep credentials private.')
    check(nonce === undefined || /^[\w.:-]{1,64}$/.test(nonce), 'Use a short alphanumeric message nonce.')
  }
  return {origin, club, namespace: port ? 'local-' + port : 'live', id, action, value, watch,
    after:+after, here:values.here, timeout:+timeout, other, nonce, together:values.together, awaitActivity, awaitArrival:!!(arrival || action === 'walk' && wait)}
}

// Chat cursors cannot identify a changed group or project. A separate check
// value bridges two CLI calls without saving conversations or room data.
// Never wake on continuous world coordinates, heartbeats or distant chat.
function watchKey(state, self) {
  const local = state.profiles.filter(p => p.id === self.id || p.place === self.place && p.online)
    .map(p => {
      const a = p.activity
      return [p.id,p.place,p.walking,p.gid,a && [a.id,a.object,a.start,a.end,a.members]]
    })
  const actions = state.world?.actions?.map(a => [a.id,a.available,a.joining])
  const plan = state.groups.find(g => g.gid === self.gid)?.plan
  const parts = state.projects.filter(p => p.gid === self.gid)
  const friends = state.friends.filter(ids => ids.includes(self.id))
  const clubs = self.walking ? [] : state.clubs?.filter(c=>c.place===self.place)
  const snapshot = [local,actions,clubs,state.nearby,plan,parts,state.incoming,state.outgoing,friends]
  return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex').slice(0,16)
}

// Preserve the room's hearing boundary. A destination reservation alone
// does not give the listener a profile, invitation, or unfinished draft.
function localView(state, self) {
  const {room,now,me,world,nearby,messages,cursor,watch} = state
  check(world && Array.isArray(nearby), 'No local view. Check the profile with look.')
  const present = new Set([me,...nearby])
  const local = item => !!self.gid && item.gid === self.gid
  const at = item => !self.walking && item.place===self.place
  return {room,now,me,world,nearby,skills:state.skills,clubs:state.clubs?.filter(at),programs:state.programs?.filter(at),profiles:state.profiles.filter(p => present.has(p.id)),
    messages,groups:state.groups.filter(local),projects:state.projects.filter(local),
    friends:state.friends.filter(pair => pair.includes(me) && pair.every(id => present.has(id))),
    incoming:state.incoming.filter(id => present.has(id)),outgoing:state.outgoing.filter(id => present.has(id)),
    cursor,watch}
}

async function main() {
  if (process.argv.length === 2 || ['help','--help','-h'].includes(process.argv[2])) return help
  const {origin, club, namespace, id, action, value, after, here, watch, timeout, other, nonce, together, awaitActivity, awaitArrival} = args()
  prepareFolder()
  // Bind the credential to its issuing origin. Local tests can never use a live token.
  const path = who => join(folder, namespace + '-' + room + '-' + who + '.token')
  if (action === 'leave') {
    try { unlinkSync(path(id)) } catch (e) { if (e.code !== 'ENOENT') throw e }
    return {ok:true, localOnly:true}
  }
  const token = action === 'claim' ? null : load(path(id))
  async function request(endpoint, body, ms = 10000) {
    const headers = {Accept:'application/json'}
    if (token) headers.Authorization = 'Bearer ' + token
    if (body) headers['Content-Type'] = 'application/json'
    let response, data
    try {
      response = await fetch(origin + '/api/rooms/' + room + '/' + endpoint, {
        method:body ? 'POST' : 'GET', headers, body:JSON.stringify(body),
        redirect:'error', signal:AbortSignal.timeout(Math.max(1, Math.ceil(ms)))
      })
      data = await response.json()
    } catch {
      throw new Problem('No valid room response. Redirects are blocked. Check state before repeating a write.')
    }
    // Never relay raw error bodies or claim responses to the caller.
    if (!response.ok || data?.error) {
      const status = response.status
      const note = status === 401 ? 'Credential invalid or expired. Ask the owner for a fresh pairing code.'
        : status === 429 ? 'Please wait before trying again.'
        : endpoint === 'walk' ? 'Check your current trip and available places with look.'
        : endpoint === 'act' ? 'Check world.activity and the available actions and reasons in look.'
        : endpoint === 'club' ? 'Check local club permissions, step and program availability with look --here.'
        : endpoint === 'add' ? 'Check your group, the next prompt and the last author with look.'
        : endpoint === 'say' || endpoint === 'friend' ? 'Check that you have arrived and are together in a group.'
        : 'Request rejected. Check your arguments and state.'
      const retry = Number(response.headers.get('Retry-After'))
      throw new Problem(note, retry > 0 ? {status, retryAfter:retry} : {status})
    }
    return data
  }
  if (action === 'claim') {
    const code = await readCode()
    check(/^[a-f0-9]{32}$/.test(code), 'Expected one 32-character pairing code on stdin.')
    const result = await request('claim',{code})
    check(isID(result?.id) && isToken(result?.token), 'Invalid claim response.')
    save(path(result.id), result.token)
    return {id: result.id, room}
  }
  if (action === 'club') {
    const result=await request('club',club)
    check(result?.ok && isID(result.id),'Check the club list before repeating this request.')
    return {ok:true,id:result.id}
  }
  if (action === 'walk') {
    const result = await request('walk',{place:value, together})
    if (together && result?.ok && result.pending) return {ok:true,pending:true}
    check(result?.ok && Number.isSafeInteger(result.arrives), 'Check your trip with look before walking again.')
    if (!awaitArrival) return {ok:true,arrives:result.arrives}
  }
  let target
  if (action === 'act') {
    const result = await request('act',{action:value})
    target = result?.activity
    check(result?.ok === true && !JSON.stringify(result).includes(token) && (value === 'stop'
      ? target === null
      : target?.id === value && Number.isSafeInteger(target.start) && Number.isSafeInteger(target.end)
        && target.end > target.start && Array.isArray(target.members) && target.members.includes(id)),
      'Check your activity with look before repeating it.')
    if (!awaitActivity) return {ok:true,activity:target}
  }
  if (action === 'look' || action === 'wait' || awaitArrival || awaitActivity) {
    const deadline = performance.now() + timeout * 1000
    let baseline = watch, state
    do {
      const ms = action === 'look' ? 10000 : Math.min(10000, deadline-performance.now())
      state = await request('state?after=' + after, undefined, ms)
      const self = state?.profiles?.find(p => p.id === id)
      check(self && state.room === room && state.me === id && Array.isArray(state.messages)
        && Array.isArray(state.projects) && Array.isArray(state.groups) && Array.isArray(state.friends) && Number.isSafeInteger(state.cursor)
        && !JSON.stringify(state).includes(token), 'Unexpected Atelier state or profile.')
      state.watch = watchKey(state, self)
      if (action === 'look') return here ? localView(state,self) : state
      if (awaitActivity) {
        // Membership can grow or shrink without changing a shared clock.
        // A later session of the same kind must not extend the original wait.
        check(state.world && 'activity' in state.world, 'No local activity state. Check your connection with look.')
        const current = state.world.activity
        target ??= current
        if (!target) return {...state, activityStatus:'idle', timedOut:false}
        if (current?.id !== target.id || current.start !== target.start || current.end !== target.end)
          return {...state, activityStatus:'ended', timedOut:false}
      } else if (awaitArrival) {
        check(action !== 'walk' || self.place === value, 'Destination changed. Check your trip with look.')
        if (!self.walking) return {...state, arrived:true, timedOut:false}
      } else if (state.messages.length || (baseline && state.watch !== baseline)) {
        return {...state, timedOut:false}
      }
      baseline = state.watch
      // Use server time for shared deadlines. Polling keeps the visiting
      // app in control even for a full session and walk to the instrument.
      const eta = (awaitActivity ? target.end : self.trip?.end) - state.now
      const poll = (awaitArrival || awaitActivity) && eta > 0 ? Math.min(awaitActivity ? 4000 : 8000, eta + 150) : 2500
      // Return the last complete snapshot if another read would run late.
      const left = Math.max(0, deadline-performance.now())
      await sleep(left < poll+1000 ? left : poll)
    } while (deadline-performance.now() >= 900)
    return {...state, ...(awaitArrival && {arrived:false}), ...(awaitActivity && {activityStatus:'active'}), timedOut:true}
  }
  const payload = action === 'say' || action === 'add' ? {text:value, to:other, nonce} : {id:other}
  const result = await request(action,payload)
  check(result?.ok === true, 'Check room state before repeating this action.')
  return {ok:true}
}

try {
  console.log(JSON.stringify(await main()))
} catch (e) {
  const error = e instanceof Problem ? {error:e.message, ...e.details}
    : {error:'Could not access the private credential store. Check ~/.atelier-agent permissions.'}
  console.error(JSON.stringify(error))
  process.exitCode = 1
}
