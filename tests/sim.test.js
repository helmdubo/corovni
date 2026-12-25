import test from 'node:test'
import assert from 'node:assert/strict'
import { CAMPS, END, OBSTACLES, START, XMAX, ZMAX, roadZ } from '../src/shared/map.js'
import { createGame, stepGame, interactHint, DURATION, PREP, ROLES } from '../src/shared/sim.js'

const EPS = 1e-6
const allHuman = Array.from({ length: 10 }, () => ({}))
function play(s, frames, controls = allHuman) {
  for (let i = 0; i < frames; i++) stepGame(s, controls, 1 / 30)
}

// A static 10-client sandbox keeps ability tests independent of AI decisions.
function arena() {
  const s = createGame()
  s.phase = 'run'
  s.left = DURATION
  for (const p of s.players) {
    p.x = 7 + p.id * 3
    p.z = -2
  }
  return s
}

function place(p, at, x, z) {
  p.x = at.x + x
  p.z = at.z + z
  p.vx = p.vz = p.kx = p.kz = 0
}

function cargoTotal(s) {
  return s.stolen + s.cart.cargo + s.loot.length + s.players.filter(p => p.carry).length
}

test('loadout phase, forge bonus, paid recipes and per-slot level caps', () => {
  const s = createGame(123)
  assert.deepEqual(s.players.map(p => p.role), ROLES.map(r => r.id))
  assert.equal(s.players.filter(p => p.team === 'dwarf').length, 5)
  const [driver, warden, smith] = s.players
  const hp = s.cart.maxHp
  play(s, 1, { ...allHuman, 2: { craft: 1 }, 1: { craft: 2 }, 0: { craft: 1 } })
  assert.equal(s.cart.maxHp, hp + 40)
  assert.equal(warden.maxHp, ROLES[1].hp + 25)
  assert.equal(driver.upgrades[0], 1)
  play(s, 1, { ...allHuman, 2: { craft: 1 }, 0: { craft: 1 } })
  assert.equal(driver.upgrades[0], 1, 'second upgrade cannot be bought with insufficient supplies')
  assert.equal(smith.upgrades[0], 2)
  smith.resource = 7
  play(s, 1, { ...allHuman, 2: { craft: 1 } })
  assert.equal(s.cart.maxHp, hp + 80)
  assert(smith.resource > 7)
  const before = smith.resource
  play(s, PREP * 30 - 4, { ...allHuman, 8: { fire: true, q: true, x: -1 } })
  assert(smith.resource - before > 4)
  assert.equal(s.phase, 'prep')
  assert.equal(s.cart.x, START)
  assert.equal(s.shots.length, 0)
  assert(s.players[8].x >= START + 10)
  play(s, 1)
  assert.equal(s.phase, 'run')
  assert.equal(s.left, DURATION)
  assert(s.events.some(e => e.kind === 'start'))
})

test('two crew pull faster than one, driver steers and removes mine slow with gallop', () => {
  const distances = []
  for (let count = 0; count <= 2; count++) {
    const s = arena()
    for (let i = 0; i < count; i++) place(s.players[i], s.cart, 0, i ? -3 : 3)
    play(s, 60)
    distances.push(s.cart.x - START)
    assert.equal(s.cart.crew, count)
    if (count > 0) assert(s.cart.z > roadZ(s.cart.x))
    s.cart.slow = 3
    play(s, 1, { ...allHuman, 0: { q: true } })
    assert(s.cart.boost > 4.9)
    assert.equal(s.cart.slow, 0)
  }
  assert(distances[0] < distances[1] && distances[1] < distances[2])
})

test('continuous movement respects world edges, boulders, dash cooldown and malformed axes', () => {
  const s = arena()
  const p = s.players[0], rock = OBSTACLES[0]
  place(p, rock, -3.5, 0)
  const controls = { ...allHuman, 0: { x: 999, z: NaN, ax: -Infinity, dash: true, craft: 9 } }
  play(s, 20, controls)
  assert(p.x <= rock.x - rock.r - 0.54)
  assert(Number.isFinite(p.z))
  assert(s.events.filter(e => e.kind === 'dash').length === 1)
  assert(p.dashCd > 0)
  p.x = XMAX - 1
  p.z = ZMAX - 1
  play(s, 10, { ...allHuman, 0: { x: 1, z: 1 } })
  assert(p.x < XMAX && p.z < ZMAX)
  assert.equal(p.upgrades[0], 0)
})

test('breach, interrupted channel, only one winner in a simultaneous raid, camp delivery', () => {
  const s = arena(), { cart: c } = s
  const breaker = s.players[5], thief = s.players[6]
  place(breaker, c, 0, -2.7)
  place(thief, c, 0, 2.7)
  c.hp = 40
  play(s, 1, { ...allHuman, 5: { q: true } })
  assert.equal(c.hp, 0)
  assert(c.breach > 8)
  assert.match(interactHint(s, thief), /Вскрыть/)
  const both = { ...allHuman, 5: { use: true }, 6: { use: true } }
  play(s, 15, both)
  assert(thief.progress > 0 && thief.progress < 1)
  play(s, 1)
  assert.equal(thief.progress, 0)
  play(s, 70, both)
  assert(thief.carry)
  assert(!breaker.carry)
  assert(c.hp > 0 && c.shield > 0)
  assert.equal(c.cargo, 6)
  assert.equal(cargoTotal(s), 7)
  place(thief, CAMPS[1], 0, 0)
  play(s, 1)
  assert.equal(s.stolen, 1)
  assert(!thief.carry)
  assert.equal(cargoTotal(s), 7)
})

test('knocking out a courier drops exactly one chest, elf retrieves it, carrier respawns', () => {
  const s = arena()
  const carrier = s.players[6], guard = s.players[1]
  place(carrier, s.cart, 6, 1)
  place(guard, carrier, 1.6, 0)
  s.cart.cargo--
  carrier.hp = 1
  carrier.carry = true
  play(s, 1, { ...allHuman, 1: { fire: true } })
  assert(carrier.dead > 0 && !carrier.carry)
  assert.equal(guard.kills, 1)
  assert.equal(s.loot.length, 1)
  assert.match(interactHint(s, guard), /Вернуть/)
  play(s, 25, { ...allHuman, 1: { use: true } })
  assert.equal(s.cart.cargo, 7)
  assert.equal(s.loot.length, 0)
  play(s, 220)
  assert.equal(carrier.dead, 0)
  assert.equal(carrier.hp, carrier.maxHp)
  assert(!carrier.carry)
  assert.equal(cargoTotal(s), 7)
})

test('a faster allied thief bot yields when a human starts opening the chest', () => {
  const s = arena(), human = s.players[5], bot = s.players[6]
  place(human, s.cart, 0, -2.7)
  place(bot, s.cart, 0, 2.7)
  s.cart.hp = 0
  s.cart.breach = 9
  const controls = { ...allHuman }
  delete controls[6]
  play(s, 15, controls)
  assert.equal(bot.progress, 0)
  controls[5] = { use: true }
  play(s, 60, controls)
  assert(human.carry && !bot.carry)
  assert.equal(cargoTotal(s), 7)
})

test('unclaimed loot expires and an open lock automatically closes', () => {
  const s = arena()
  s.cart.cargo--
  s.cart.hp = 0
  s.cart.breach = 0.5
  s.loot.push({ id: ++s.nextId, x: -22, z: 5, time: 0.25 })
  play(s, 20)
  assert(s.cart.hp > 0 && !s.cart.breach)
  assert.equal(s.loot.length, 0)
  assert.equal(cargoTotal(s), 7)
})

test('ward pushes the raider away and smith can repair from the forge', () => {
  const s = arena(), guard = s.players[1], smith = s.players[2], thief = s.players[6]
  s.cart.x = 0
  s.cart.z = roadZ(0)
  s.cart.checkpoint = 1
  s.cart.hp = 0
  s.cart.breach = 9
  place(guard, s.cart, -3, 1)
  place(thief, s.cart, 0, 3)
  smith.x = START
  smith.z = roadZ(START)
  guard.hp -= 30
  guard.hitTime = s.elapsed
  play(s, 10, { ...allHuman, 6: { use: true } })
  assert(thief.progress > 0)
  play(s, 2, { ...allHuman, 1: { q: true }, 6: { use: true } })
  assert(s.cart.shield > 2.8)
  assert.equal(thief.progress, 0)
  play(s, 10, { ...allHuman, 2: { q: true } })
  assert(thief.z > s.cart.z + 5)
  assert.equal(s.cart.hp, 55)
  assert.equal(guard.hp, guard.maxHp - 10)
  assert(smith.cd > ROLES[2].cooldown - 1)
})

test('distinct targeted abilities, projectile flight and friendly fire exclusion', () => {
  const s = arena()
  const [driver, guard, , ranger, healer, , thief, sapper, hunter, brute] = s.players
  place(ranger, s.cart, 0, 4)
  place(driver, ranger, 2, 0)
  place(thief, ranger, 7, 0)
  play(s, 1, { ...allHuman, 3: { q: true, ax: 1 } })
  assert.equal(s.shots.filter(v => v.kind === 'volley').length, 5)
  assert.equal(thief.hp, thief.maxHp)
  play(s, 11)
  assert(thief.hp < thief.maxHp && thief.slow > 0)
  assert.equal(driver.hp, driver.maxHp)
  play(s, 1, { ...allHuman, 6: { q: true } })
  assert(thief.haste && thief.shield && !thief.slow)
  place(hunter, s.cart, 14, 0)
  place(guard, hunter, -6, 0)
  play(s, 9, { ...allHuman, 8: { q: true, ax: -1 } })
  assert(guard.stun > 0 && guard.kx > 0)
  place(healer, guard, -2, 0)
  play(s, 1, { ...allHuman, 4: { q: true } })
  assert.equal(guard.stun, 0)
  assert.equal(guard.hp, guard.maxHp)
  place(brute, guard, 2.5, 0)
  play(s, 1, { ...allHuman, 9: { q: true } })
  assert(guard.stun > 0 && guard.hp < guard.maxHp)
  place(sapper, s.cart, 2.9, 0)
  play(s, 1, { ...allHuman, 7: { q: true } })
  assert.equal(s.traps.length, 1)
  play(s, 25)
  assert.equal(s.traps.length, 0)
  assert(s.cart.slow > 0 && s.cart.hp < s.cart.maxHp)
})

test('delivery, time limit and fourth bank are terminal and mutually exclusive', () => {
  for (const scenario of ['delivery', 'timer', 'bank']) {
    const s = arena()
    if (scenario === 'delivery') s.cart.x = END - EPS
    if (scenario === 'timer') s.left = EPS
    if (scenario === 'bank') {
      s.cart.cargo = 3
      s.stolen = 3
      s.players[7].carry = true
      place(s.players[7], CAMPS[2], 0, 0)
    }
    play(s, 1)
    assert.equal(s.phase, 'end')
    assert.equal(s.winner, scenario === 'delivery' ? 'elf' : 'dwarf')
    const snapshot = JSON.stringify(s)
    play(s, 50, {})
    assert.equal(JSON.stringify(s), snapshot)
  }
})

test('a JSON round trip preserves deterministic mixed human/bot play', () => {
  const s = createGame(445)
  play(s, 1050, {})
  const copy = JSON.parse(JSON.stringify(s))
  for (let i = 0; i < 300; i++) {
    const inputs = { 0: { x: 0.1, z: -0.15, fire: true, q: i === 1 }, 6: { x: -0.3, use: true } }
    stepGame(s, inputs)
    stepGame(copy, inputs)
  }
  assert.equal(JSON.stringify(s), JSON.stringify(copy))
})

test('whole matches conserve cargo, keep positions valid and allow either faction to win', () => {
  const winners = new Set()
  for (let seed = 1; seed <= 12; seed++) {
    const s = createGame(seed)
    while (s.phase !== 'end' && s.tick <= (PREP + DURATION) * 30) {
      stepGame(s, {})
      assert.equal(cargoTotal(s), 7)
      if (s.tick % 30) continue
      for (const p of s.players) {
        assert(Math.abs(p.x) < XMAX && Math.abs(p.z) < ZMAX)
        assert(p.hp >= 0 && p.hp <= p.maxHp && p.progress >= 0 && p.progress <= 1)
        assert(!(p.carry && (p.dead || p.team === 'elf')))
        assert(p.resource >= 0 && p.resource <= 15)
      }
      assert(s.events.every((e, i, events) => s.elapsed - e.time < 1.51 && (!i || e.id > events[i - 1].id)))
    }
    assert.equal(s.phase, 'end')
    assert.equal(cargoTotal(s), 7)
    assert(s.players.every(p => p.score > 0))
    winners.add(s.winner)
  }
  assert.deepEqual(winners, new Set(['dwarf', 'elf']))
})
