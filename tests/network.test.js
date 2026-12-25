import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { WebSocket } from 'ws'
import { controls, expand, validCode, VERSION } from '../src/shared/protocol.js'
import { Room, TICK } from '../src/shared/room.js'

let server, port

before(async () => {
  // Reserve a free local port without touching a developer's running match.
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  port = probe.address().port
  await new Promise(resolve => probe.close(resolve))
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  })
  await Promise.race([
    once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) }),
    once(server, 'exit').then(([code]) => { throw Error('Server exited before setup: ' + code) }),
  ])
})

after(async () => {
  if (!server?.pid || server.exitCode !== null || server.signalCode !== null) return
  const stopped = once(server, 'exit')
  server.kill()
  await stopped
})

async function connect(t) {
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/game')
  t.after(() => ws.terminate())
  const messages = []
  ws.on('message', raw => {
    const msg = JSON.parse(raw)
    messages.push(msg.t === 'frame' ? expand(msg) : msg)
  })
  await once(ws, 'open')
  // Retain messages for simultaneous broadcasts. Fences are message indices,
  // not wall-clock sleeps, so a slow runner cannot miss a packet.
  async function wait(type, accept = () => true, from = 0) {
    const signal = AbortSignal.timeout(4000)
    let index = from
    for (;;) {
      while (index < messages.length) {
        const msg = messages[index++]
        if (msg.t === type && accept(msg)) return msg
      }
      assert.equal(ws.readyState, WebSocket.OPEN, 'Disconnected while awaiting ' + type)
      await once(ws, 'message', { signal })
    }
  }
  return {
    messages, wait,
    send: msg => ws.send(JSON.stringify(msg)),
    close: () => ws.close(),
    closed: once(ws, 'close'),
  }
}

async function join(t, options) {
  const client = await connect(t)
  client.send({ t: 'join', version: VERSION, ...options })
  const { id } = await client.wait('hello')
  const roster = await client.wait('roster')
  const { slot } = roster.members.find(m => m.id === id)
  return { ...client, id, slot, roster, code: roster.code }
}

test('connection checks version and room code, rejects invalid requests cleanly', async t => {
  for (const request of [{ version: VERSION + 1, make: true }, { version: VERSION, code: '?' }]) {
    const peer = await connect(t)
    peer.send({ t: 'join', ...request })
    assert.ok((await peer.wait('error')).message)
    assert.equal((await peer.closed)[0], 1008)
  }
  const response = await fetch('http://127.0.0.1:' + port + '/api/status')
  assert.equal((await response.json()).service, 'corovni')
})

test('ten real clients receive one ordered match, restricted to their own room and team', async t => {
  const host = await join(t, { make: true, slot: 0, name: ' <Ветер!> ' })
  const { code } = host
  assert.ok(validCode(code))
  assert.equal(host.id, host.roster.host)
  assert.equal(host.roster.members[0].name, 'Ветер')
  const guest = await join(t, { code, slot: 0 })
  assert.notEqual(guest.slot, host.slot)
  guest.send({ t: 'slot', slot: 0 })
  assert.ok((await guest.wait('notice')).message)
  guest.send({ t: 'slot', slot: 1 })
  await host.wait('roster', r => r.members.some(m => m.id === guest.id && m.slot === 1))
  const rest = await Promise.all(Array.from({ length: 8 }, (_, i) => join(t, { code, slot: i + 2 })))
  const peers = [host, guest, ...rest]
  const rosters = await Promise.all(peers.map(p => p.wait('roster', r => r.members.length === 10)))
  const ids = new Set(peers.map(p => p.id))
  assert.equal(ids.size, 10)
  for (const roster of rosters) {
    assert.equal(roster.host, host.id)
    assert.deepEqual(new Set(roster.members.map(m => m.id)), ids)
    assert.deepEqual(roster.members.map(m => m.slot).sort(), [0,1,2,3,4,5,6,7,8,9])
  }
  const extra = await connect(t)
  extra.send({ t: 'join', version: VERSION, code })
  assert.ok((await extra.wait('error')).message)
  assert.equal((await extra.closed)[0], 1008)
  const outsider = await join(t, { make: true, slot: 0 })
  assert.notEqual(outsider.code, code)

  // A pong on the same ordered socket confirms the earlier command was processed.
  guest.send({ t: 'start' })
  guest.send({ t: 'ping', time: 17 })
  await guest.wait('pong', m => m.time === 17)
  assert.ok(!guest.messages.some(m => m.t === 'frame'))
  host.send({ t: 'start' })
  const initial = await Promise.all(peers.map(p => p.wait('frame')))
  for (const frame of initial) assert.deepEqual(frame, initial[0])
  assert.equal(initial[0].phase, 'prep')
  assert.equal(initial[0].players.length, 10)
  const first = initial[0]
  host.send({ t: 'pause', on: true })
  host.send({ t: 'input', x: 1000, z: '1000', slot: 2, craft: -1, hp: 99999 })
  rest[0].send({ t: 'input', craft: 1 })
  const update = await guest.wait('frame', f => f.players[2].upgrades[0] === 1 && f.players[0].x > first.players[0].x)
  assert.equal(update.cart.maxHp, first.cart.maxHp + 40)
  assert.equal(update.players[0].hp, first.players[0].hp)
  assert.deepEqual(update.players[0].upgrades, [0, 0, 0])
  assert.equal(update.players[0].vz, 0)
  assert.ok(update.players[0].vx > 0 && update.players[0].vx < 10)
  await Promise.all(peers.map(async peer => {
    const frame = await peer.wait('frame', f => f.elapsed === update.elapsed)
    assert.deepEqual(frame, update)
    const frames = peer.messages.filter(m => m.t === 'frame')
    assert.ok(frames.slice(1).every((f, i) => f.elapsed > frames[i].elapsed))
  }))

  host.send({ t: 'mark', x: 2000, z: 0 })
  host.send({ t: 'mark', x: null, z: 0 })
  host.send({ t: 'mark', x: '4', z: 7 })
  host.send({ t: 'mark', x: -25, z: 7 })
  host.send({ t: 'mark', x: -14, z: 6 })
  host.send({ t: 'ping', time: 18 })
  await host.wait('pong', m => m.time === 18)
  const mark = await guest.wait('mark')
  assert.deepEqual(mark, { t: 'mark', slot: 0, x: -25, z: 7 })
  await Promise.all(peers.map(peer => {
    peer.send({ t: 'ping', time: 19 })
    return peer.wait('pong', m => m.time === 19)
  }))
  for (const [slot, peer] of peers.entries()) {
    assert.equal(peer.messages.filter(m => m.t === 'mark').length, slot < 5 ? 1 : 0)
  }
  outsider.send({ t: 'ping', time: 5 })
  await outsider.wait('pong')
  assert.deepEqual(outsider.messages.map(m => m.t), ['hello','roster','pong'])
})

test('host exit, bot backfill, late join and reconnection keep the current round alive', async t => {
  const token = 'test-client-123456789'
  const owner = await join(t, { make: true, slot: 9, token })
  const { code } = owner
  const next = await join(t, { code, slot: 0 })
  owner.send({ t: 'start' })
  const first = await next.wait('frame')
  owner.close()
  const roster = await next.wait('roster', r => r.host === next.id)
  assert.equal(roster.members.length, 1)
  assert.equal(roster.round, 1)
  const bot = await next.wait('frame', f => f.players[9].z !== first.players[9].z)
  assert.equal(bot.players.length, 10)
  const late = await join(t, { code, slot: 1 })
  const mid = await late.wait('frame')
  assert.ok(mid.elapsed >= bot.elapsed)
  assert.equal(late.roster.status, 'prep')
  const back = await join(t, { code, slot: 3, token })
  assert.equal(back.slot, 9)
  assert.equal(back.roster.host, next.id)
  assert.ok((await back.wait('frame')).elapsed >= mid.elapsed)
  assert.ok(back.roster.members.every(m => !('token' in m)))
})

test('room enforces input types, timeouts, solo pause, and rematch ownership', () => {
  assert.deepEqual(controls({
    x: Infinity, z: -1e30, ax: null, az: '5', use: 1, fire: true, q: {}, dash: 'yes', craft: 1.3,
  }), { x: 0, z: -1, ax: 0, az: 0, use: false, fire: true, q: false, dash: false, craft: 0 })
  const room = new Room('ABC123', () => {})
  room.attach('A', { slot: 2 })
  room.attach('B', { slot: 6 })
  room.receive('A', { t: 'start' })
  room.receive('B', { t: 'slot', slot: 5 })
  assert.equal(room.members.get('B').slot, 6)
  room.receive('A', { t: 'input', x: -1, craft: 1 })
  room.receive('A', { t: 'input', x: -1 })
  for (let i = 0; i < 25; i++) room.advance(TICK)
  assert.deepEqual(room.game.players[2].upgrades, [1, 0, 0])
  assert.equal(room.members.get('A').keys.x, 0)
  room.game.phase = 'end'
  room.receive('B', { t: 'again' })
  assert.equal(room.game.phase, 'end')
  room.receive('A', { t: 'again' })
  assert.equal(room.info().status, 'lobby')
  room.receive('A', { t: 'start' })
  assert.equal(room.info().round, 2)
  assert.equal(room.game.elapsed, 0)
  assert.deepEqual(room.game.players[2].upgrades, [0, 0, 0])
  const solo = new Room('', () => {}, true)
  solo.attach('owner', { slot: 4 })
  solo.receive('owner', { t: 'start' })
  solo.receive('owner', { t: 'pause', on: true })
  solo.advance(TICK)
  assert.equal(solo.game.elapsed, 0)
  solo.receive('owner', { t: 'pause', on: false })
  solo.advance(TICK)
  assert.equal(solo.game.elapsed, TICK)
})
