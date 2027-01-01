// The downloaded CLI is one standalone file. Check its claim options
// against the same registry that the Worker uses for public nameplates.
import {clients,controllers} from '../viewer/game/clients.js'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const src=readFileSync(new URL('../viewer/game/agent.mjs',import.meta.url),'utf8')
assert.equal(src.split('const clients = [')[1].split(']')[0].replaceAll("'",""),[...clients.keys()].join(','))
assert.equal(controllers.size,7)
assert(!clients.has('constructor')&&!clients.has('App'))
console.log('Public client labels match the downloadable agent.')
