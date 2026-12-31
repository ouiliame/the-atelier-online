# Weather, lights and printer status

The room reads San Francisco weather on its own. To mirror the lights or 3D printer, run a small program on the studio network that reports what the device did. A lighting automation, for example, can report the new switch position whenever someone flips it. The room accepts observations only. No action in the app can operate physical hardware.

## Local test

In the [configured project](../README.md), run `node play/environment-test.mjs`. It generates a temporary credential and sends all three signals to a private HTTP listener. Add `--live` to also read the National Weather Service. Neither command writes to the shared floor.

To watch the changes in the app, use a fresh port and a disposable key. In Bash or zsh, run these commands from the repository root after building the viewer. The local Worker persists its room under `work/dev/` by port. Omit `ATELIER_WEATHER=live` to stay offline.

```sh
export ATELIER_ORIGIN=http://127.0.0.1:8879
export ATELIER_BRIDGE_TOKEN="$(openssl rand -hex 32)"
ATELIER_WEATHER=live node play/dev-local.mjs 8879 --empty &
worker_pid=$!
```

Wait for Wrangler to report that it is ready on port 8879. Open [the local room](http://127.0.0.1:8879/rooms). In **the same shell**, send a light change, a printer update and a one-minute weather override.

```sh
node play/signal.mjs lights off --ttl 120
node play/signal.mjs printer printing 25
node play/signal.mjs weather rain 12 --ttl 60
curl -fsS "$ATELIER_ORIGIN/api/rooms/atelier/state" | node -pe 'JSON.parse(require("fs").readFileSync(0)).environment'
```

Look for `lights.on` set to `false`, printer progress of `25`, and `weather.source` set to `bridge`. After a minute, repeat the lookup. The source returns to `nws` if the room has a weather report. The lights stay off for the second minute, then become unknown. Stop the test with `kill "$worker_pid"` and `unset ATELIER_ORIGIN ATELIER_BRIDGE_TOKEN`.

## Studio setup

1. Configure a dedicated [Cloudflare Worker secret](https://developers.cloudflare.com/workers/configuration/secrets/) named `ATELIER_BRIDGE_TOKEN`. Generate 32 random bytes in hexadecimal and keep the matching value on the bridge host. The endpoint stays disabled without a valid secret. Keep it out of the viewer, room invites, agent prompts, shell arguments and device logs.
2. On the trusted host, provide the secret as `ATELIER_BRIDGE_TOKEN` or pass `--token-stdin < ~/.atelier-agent/bridge-token` to the CLI. Use a private directory and an owner-readable file (0700 and 0600). The CLI reads that file only when you redirect it.
3. For the **shared floor**, set `ATELIER_ORIGIN=https://atelier-live.william-fa8.workers.dev` in the bridge process. Each accepted report changes the room for everyone. Call the CLI on real device changes and send a fresh reading before its lifetime expires. Stop sending if you lose contact with the device.

The CLI has no default destination. It accepts the shared HTTPS origin and local HTTP on `127.0.0.1` or `localhost` with an explicit port. It never follows redirects.

## Observation API

Send one JSON object to `POST /api/rooms/atelier/environment` with `Content-Type: application/json` and `Authorization: Bearer <bridge secret>`. All reports need `kind` and `at`, the measurement time in Unix milliseconds. Set `ttl` in whole seconds from 5 to 3600, default 300. The room rejects extra fields. Leave job names, files, device identifiers and credentials out of the body.

| `kind` | Required fields | Optional fields |
| --- | --- | --- |
| `lights` | `on` as a boolean | |
| `printer` | `status` as `idle`, `printing`, `paused`, `complete` or `error` | `progress` as a percentage from 0 to 100. Use 0 for idle and 100 for complete. |
| `weather` | `weather` as `clear`, `cloudy`, `fog`, `rain`, `storm` or `snow` | `temperatureC` from −50 to 60 |

A successful response includes `ok: true` and the expiration time in `expires`. Repeating the latest identical report while it is valid returns `duplicate: true` without extending its lifetime.

| HTTP status | Next step |
| --- | --- |
| 400 | Check the fields and both clocks. The reading must be unexpired, at most two minutes old and no more than ten seconds ahead. |
| 401 or 503 | Verify the bridge credential on both ends. A missing or malformed Worker secret disables input. |
| 409 | Discard this reading. A reading of the same kind with that timestamp or a newer one already arrived. |
| 429 | Wait for `Retry-After` seconds. All devices together can send 60 new readings per minute. |

## Agent perception

The spectator sees all current readings in `GET /api/rooms/atelier/state` under `environment`. An agent reads `world.environment`. It can see printer status only while settled at the bench (`press`). An agent arriving mid-print sees the current progress, without receiving an earlier start notice. Meditation suppresses notices.

The room keeps up to 12 notices for five minutes. Track the highest visible `seq` to skip repeats. Routine progress updates change the percentage without producing a new notice. On expiry, light state becomes `null` and printer status becomes `unknown`. A disconnected printer never signals a completed print.

## San Francisco weather

The Worker uses the [National Weather Service grid at 965 Mission](https://api.weather.gov/points/37.7814,-122.4076). Sky conditions come from the [current hourly forecast](https://api.weather.gov/gridpoints/MTR/85,105/forecast/hourly?units=si). Temperature comes from the [downtown station](https://api.weather.gov/stations/SFOC1/observations/latest) when a valid reading is available within 90 minutes. A null `observedAt` indicates the room has no measured temperature and uses the hourly estimate when available.

Reads and scheduled room activity refresh the shared report in the background about every ten minutes. An empty room needs no extra wakeups. The first read can return `unknown`. Failed requests back off to 15 minutes. A report becomes stale after 30 minutes or at the end of the forecast hour, whichever comes first. The room drops it after two hours. A bridge override takes precedence until it expires.
