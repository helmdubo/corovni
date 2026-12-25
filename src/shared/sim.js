import { START, END, roadZ } from './map.js'
import { ROLES, DASH_CD, PREP, DURATION } from './sim-roles.js'
import {
  BREACH_TIME, CART_RANGE, CAMP_RANGE, CHEST_RANGE, FORGE, LOOT_LIFETIME, MAX_RESOURCE, PULL_RANGE,
  cancelAction, clamp, craftItem, closestCamp, event, length, level,
  near, nearest, push, reward, separate, spawn,
} from './sim-core.js'
import { combat, mend, updateShots } from './sim-combat.js'
import { controlBot } from './bots.js'

export { ROLES, DASH_CD, PREP, DURATION, CART_RANGE, CAMP_RANGE, CHEST_RANGE, FORGE, MAX_RESOURCE, PULL_RANGE }

function heading(c) {
  const slope = roadZ(c.x + 0.5) - roadZ(c.x - 0.5)
  c.ax = 1 / Math.sqrt(1 + slope * slope)
  c.az = slope * c.ax
}

export function createGame(seed = 1) {
  const s = {
    seed: seed >>> 0, tick: 0, nextId: 0,
    elapsed: 0, phase: 'prep', left: PREP, winner: null, stolen: 0,
    cart: {
      x: START, z: roadZ(START), hp: 350, maxHp: 350, speed: 0, cargo: 7,
      shield: 0, boost: 0, slow: 0, breach: 0, hitTime: -10, offset: 0,
      checkpoint: 0, crew: 2,
    },
    players: [], loot: [], shots: [], traps: [], events: [],
  }
  heading(s.cart)
  s.players = ROLES.map((role, id) => {
    const p = {
      id, role: role.id, team: id < 5 ? 'elf' : 'dwarf', maxHp: role.hp,
      resource: id === 2 ? 10 : 5, upgrades: [0, 0, 0], cd: 0,
      kills: 0, deaths: 0, score: 0, hitTime: -10,
    }
    spawn(s, p, true)
    return p
  })
  return s
}

function closestLoot(s, p) {
  return nearest(p, s.loot, CHEST_RANGE)
}

export function interactHint(s, p) {
  if (!p || p.dead || s.phase === 'end') return ''
  if (s.phase === 'prep') {
    return p.role === 'smith' ? 'Снаряди караван у кузницы' : 'Улучши снаряжение'
  }
  const c = s.cart, elf = p.team === 'elf'
  if (p.carry) return 'Отнеси сундук в ближайший лагерь'
  if (closestLoot(s, p)) return elf ? 'Вернуть сундук' : 'Подобрать сундук'
  if (near(c, p, CART_RANGE)) {
    if (elf && c.hp < c.maxHp) return 'Починить повозку'
    if (!elf && !c.hp && c.cargo && !c.shield) return 'Вскрыть груз'
  }
  return ''
}

function canUse(s, p) {
  if (p.carry || p.stun || p.dead || s.phase !== 'run') return false
  if (closestLoot(s, p)) return true
  const c = s.cart
  if (!near(c, p, CART_RANGE)) return false
  return p.team === 'elf' ? c.hp < c.maxHp : !c.hp && !c.shield && c.cargo > 0
}

// A perfect input on the first frame of a breach would let a teammate bot
// repeatedly steal the objective from a human in the same melee. Give nearby
// players a reaction window and honour their active claim on that exact item.
function shareObjective(s, inputs, orders) {
  const claims = []
  const reaction = 0.65
  for (const p of s.players) {
    if (inputs[p.id] == null || p.dead || p.stun || p.carry) continue
    const item = closestLoot(s, p)
    if (item) {
      if (orders[p.id].use || item.time > LOOT_LIFETIME - reaction) claims.push({ team: p.team, id: item.id })
    } else if (p.team === 'dwarf' && !s.cart.hp && !s.cart.shield && near(p, s.cart, CART_RANGE)) {
      if (orders[p.id].use || s.cart.breach > BREACH_TIME - reaction) claims.push({ team: p.team, id: 'open' })
    }
  }
  if (!claims.length) return
  for (const p of s.players) {
    if (inputs[p.id] != null || !orders[p.id].use) continue
    const target = closestLoot(s, p)?.id ?? 'open'
    if (claims.some(claim => claim.team === p.team && claim.id === target)) orders[p.id].use = false
  }
}

function channel(p, focus, label, seconds, dt) {
  if (p.focus !== focus) {
    p.progress = 0
    p.focus = focus
    p.action = label
  }
  p.progress = Math.min(1, p.progress + dt / seconds)
  return p.progress >= 1 - 1e-8
}

function returnLoot(s, item, by) {
  s.loot.splice(s.loot.indexOf(item), 1)
  s.cart.cargo++
  event(s, 'return', item, by, { text: 'Сундук возвращён!' })
}

function interact(s, p, dt) {
  const c = s.cart
  const elf = p.team === 'elf'
  const item = closestLoot(s, p)
  const tools = level(p, 'tools')
  if (item) {
    const label = elf ? 'Возврат' : 'Подбор'
    if (!channel(p, item.id, label, 0.6 / (1 + tools * 0.2), dt)) return
    if (elf) returnLoot(s, item, p.id)
    else {
      s.loot.splice(s.loot.indexOf(item), 1)
      p.carry = true
      event(s, 'steal', p, p.id, { text: 'Сундук подобран' })
    }
    reward(p, elf ? 40 : 10, 1)
  } else if (elf) {
    const broken = !c.hp
    const repairTime = (p.role === 'smith' ? 0.72 : 1) * (broken ? 2.8 : 1.6)
    if (!channel(p, broken ? 'lock' : 'repair', 'Ремонт', repairTime, dt)) return
    const gain = mend(s, c, broken ? 60 : 32, p.id)
    reward(p, Math.floor(gain / 10))
  } else {
    const time = (p.role === 'thief' ? 1.5 : 1.95) / (1 + tools * 0.2)
    if (!channel(p, 'open', 'Взлом', time, dt)) return
    p.carry = true
    c.cargo--
    // Every chest is separately locked. Cover the escape instead of having
    // five players grab every remaining chest in the same breach.
    mend(s, c, c.maxHp, -1)
    c.shield = 5
    reward(p, 25, 1)
    event(s, 'steal', p, p.id, { text: 'Гном унёс сундук!' })
  }
  cancelAction(p)
}

function tickPlayer(s, p, dt) {
  p.cd = Math.max(0, p.cd - dt)
  p.dashCd = Math.max(0, p.dashCd - dt)
  p.attack = Math.max(0, p.attack - dt)
  p.stun = Math.max(0, p.stun - dt)
  p.shield = Math.max(0, p.shield - dt)
  p.slow = Math.max(0, p.slow - dt)
  p.haste = Math.max(0, p.haste - dt)
  if (p.dead) {
    p.dead = Math.max(0, p.dead - dt)
    if (!p.dead) spawn(s, p)
    return
  }
  if (s.elapsed - p.hitTime > 5) p.hp = Math.min(p.maxHp, p.hp + dt * 5.5)
  const atForge = p.role === 'smith' && near(FORGE, p, 7)
  const income = atForge ? 0.32 : 0.125
  p.resource = Math.min(MAX_RESOURCE, p.resource + income * dt)
}

function move(s, p, input, dt) {
  if (p.dead) return
  const magnitude = length(input.x, input.z)
  const x = p.stun ? 0 : input.x / Math.max(magnitude, 1)
  const z = p.stun ? 0 : input.z / Math.max(magnitude, 1)
  if (!p.stun && !p.attack && magnitude > 0.05) {
    p.ax = input.x / magnitude
    p.az = input.z / magnitude
  }
  if (!p.stun && input.dash && !p.dashCd) {
    const dx = magnitude > 0.05 ? x : input.ax || (input.az ? 0 : p.ax)
    const dz = magnitude > 0.05 ? z : input.az || (input.ax ? 0 : p.az)
    push(p, dx, dz, p.carry ? 15 : 24)
    p.dashCd = DASH_CD
    event(s, 'dash', p, p.id)
  }
  const load = p.carry ? (p.role === 'thief' ? 0.69 : 0.65) : 1
  const speed = ROLES[p.id].speed * (1 + level(p, 'boots') * 0.09) *
    (p.haste ? 1.28 : 1) * (p.slow ? 0.52 : 1) * load * (p.action ? 0.45 : 1)
  const accel = 1 - Math.exp(-dt * 18)
  p.vx += (x * speed - p.vx) * accel
  p.vz += (z * speed - p.vz) * accel
  const decay = Math.exp(-dt * 6)
  p.x += p.vx * dt + p.kx * (1 - decay) / 6
  p.z += p.vz * dt + p.kz * (1 - decay) / 6
  p.kx *= decay
  p.kz *= decay
}

function updateCart(s, dt) {
  const c = s.cart
  c.shield = Math.max(0, c.shield - dt)
  c.boost = Math.max(0, c.boost - dt)
  c.slow = Math.max(0, c.slow - dt)
  if (c.breach) {
    c.breach = Math.max(0, c.breach - dt)
    if (!c.breach) mend(s, c, 60, -1)
  } else if (s.elapsed - c.hitTime > 4) {
    mend(s, c, s.players[2].upgrades[1] * 2 * dt, -1)
  }
  const [driver, warden] = s.players
  const pulling = !driver.dead && near(driver, c, PULL_RANGE)
  const guiding = !warden.dead && near(warden, c, PULL_RANGE)
  c.crew = Number(pulling) + Number(guiding)
  const aimOffset = pulling ? clamp(driver.z - roadZ(driver.x), -1.8, 1.8) : 0
  const drive = [0.15, 0.55, 0.75][c.crew]
  const speed = c.hp ? drive * (1 + driver.upgrades[0] * 0.05) *
    (c.boost ? 1.8 : 1) * (c.slow ? 0.28 : 1) : 0
  c.speed += (speed - c.speed) * (1 - Math.exp(-dt * 4))
  if (c.speed < 0.005) c.speed = 0
  const previous = c.x
  c.x = Math.min(END, c.x + c.speed * dt)
  if (Math.floor((previous - START) / 3) < Math.floor((c.x - START) / 3)) {
    if (pulling) reward(driver, 1)
    if (guiding) reward(warden, 1)
  }
  c.offset += clamp(aimOffset - c.offset, -dt * c.speed, dt * c.speed)
  c.z = roadZ(c.x) + c.offset
  heading(c)
  if (c.checkpoint < 2 && c.x >= START + (END - START) * (c.checkpoint + 1) / 3) {
    c.checkpoint++
    mend(s, c, 70, -1)
    for (const p of s.players) reward(p, 5, 2)
    event(s, 'checkpoint', c, -1, { text: 'Привал · +2 припаса' })
  }
}

function finish(s, winner) {
  s.winner = winner
  s.phase = 'end'
  s.left = 0
  s.cart.speed = 0
  for (const p of s.players) cancelAction(p)
  event(s, 'win', s.cart, -1, { text: winner === 'elf' ? 'Караван доставлен!' : 'Гномы победили!' })
}

// Human inputs are normalized here too, since the same simulation powers a
// local practice game, a browser-hosted room and the dedicated Node server.
function sanitize(input) {
  const axis = n => Number.isFinite(n) ? clamp(n, -1, 1) : 0
  return {
    x: axis(input.x), z: axis(input.z), ax: axis(input.ax), az: axis(input.az),
    fire: !!input.fire, use: !!input.use, q: !!input.q, dash: !!input.dash,
    craft: Number.isInteger(input.craft) && input.craft >= 1 && input.craft <= 3 ? input.craft : 0,
  }
}

export function stepGame(s, inputs = {}, dt = 1 / 30) {
  if (s.phase === 'end' || !(dt > 0) || !Number.isFinite(dt)) return
  s.tick++
  s.elapsed += dt
  s.left = Math.max(0, s.left - dt)
  while (s.events.length && s.events[0].time < s.elapsed - 1.5) s.events.shift()
  if (s.phase === 'prep' && s.left < 1e-8) {
    s.phase = 'run'
    s.left = DURATION
    event(s, 'start', s.cart, -1, { text: 'Караван в пути!' })
  }
  for (const p of s.players) tickPlayer(s, p, dt)
  const orders = s.players.map(p => inputs[p.id] != null ? sanitize(inputs[p.id]) : controlBot(s, p))
  for (const p of s.players) {
    const input = orders[p.id]
    if (input.craft && !p.dead) craftItem(s, p, input.craft)
    move(s, p, input, dt)
  }
  separate(s)
  if (s.phase !== 'run') return
  if (!s.cart.hp || s.loot.length) shareObjective(s, inputs, orders)

  // Rotate initiative so simultaneous melee and chest claims don't always
  // resolve in favour of the same team.
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[(i + s.tick) % s.players.length]
    const input = orders[p.id]
    combat(s, p, input, input.use && canUse(s, p))
  }
  updateShots(s, dt)
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[(i + s.tick) % s.players.length]
    if (orders[p.id].use && canUse(s, p)) interact(s, p, dt)
    else cancelAction(p)
    if (p.carry && near(p, closestCamp(p), CAMP_RANGE)) {
      p.carry = false
      s.stolen++
      reward(p, 90, 2)
      event(s, 'bank', p, p.id, { text: 'Добыча в лагере · ' + s.stolen + ' из 4' })
      if (s.stolen >= 4) return finish(s, 'dwarf')
    }
  }
  for (let i = s.loot.length - 1; i >= 0; i--) {
    const item = s.loot[i]
    item.time -= dt
    if (item.time <= 0) returnLoot(s, item, -1)
  }
  updateCart(s, dt)
  if (s.cart.x >= END) finish(s, 'elf')
  else if (s.left < 1e-8) finish(s, 'dwarf')
}
