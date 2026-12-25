import { CAMPS, OBSTACLES, START, XMAX, ZMAX, roadZ } from './map.js'
import { ROLES } from './sim-roles.js'

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
export const length = (x, z) => Math.sqrt(x * x + z * z)
export const dist = (a, b) => length(a.x - b.x, a.z - b.z)
export const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= r * r
export const MAX_RESOURCE = 15
export const PULL_RANGE = 7
export const CAMP_RANGE = 2.7
export const CHEST_RANGE = 2.15
export const CART_RANGE = 3.75
export const LOOT_LIFETIME = 16
export const BREACH_TIME = 9
export const FORGE = { x: START, z: roadZ(START) }

export function random(s) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0
  return s.seed / 4294967296
}

export function event(s, kind, at, source = -1, detail) {
  s.events.push({ id: ++s.nextId, kind, x: at.x, z: at.z, source, time: s.elapsed, ...detail })
}

export function reward(p, points, ore = 0) {
  p.score += points
  p.resource = Math.min(MAX_RESOURCE, p.resource + ore)
}

export function nearest(point, list, range = Infinity) {
  let found
  let best = range * range
  for (const item of list) {
    const d2 = (point.x - item.x) ** 2 + (point.z - item.z) ** 2
    if (d2 <= best) {
      best = d2
      found = item
    }
  }
  return found
}

export function closestCamp(p) {
  return nearest(p, CAMPS)
}

export function level(p, id) {
  const index = ROLES[p.id].crafts.findIndex(c => c.id === id)
  return index < 0 ? 0 : p.upgrades[index]
}

export function craftItem(s, p, key) {
  const index = key - 1
  const recipe = ROLES[p.id].crafts[index]
  if (!recipe || p.resource < recipe.cost || p.upgrades[index] >= recipe.max) return
  p.resource -= recipe.cost
  p.upgrades[index]++
  if (recipe.id === 'mail') {
    p.maxHp += 25
    p.hp += 25
  }
  if (recipe.id === 'plating') {
    s.cart.maxHp += 40
    if (s.cart.hp > 0) s.cart.hp += 40
  }
  reward(p, 5)
  event(s, 'craft', p, p.id, { text: recipe.name + ' · ' + p.upgrades[index], value: key })
}

export function cancelAction(p) {
  p.action = ''
  p.focus = ''
  p.progress = 0
}

// Independent forces decay separately, so releasing a key never cancels knockback.
export function push(p, x, z, speed) {
  const m = length(x, z) || 1
  p.kx = clamp(p.kx + x / m * speed, -28, 28)
  p.kz = clamp(p.kz + z / m * speed, -28, 28)
}

function displace(p, x, z, radius) {
  let dx = p.x - x, dz = p.z - z
  const d2 = dx * dx + dz * dz
  if (d2 >= radius * radius) return
  if (!d2) dz = 1
  const k = radius / (Math.sqrt(d2) || 1)
  p.x = x + dx * k
  p.z = z + dz * k
  // Remove only the inward component of the impulse, allowing slides along a wall.
  const inward = (p.kx * dx + p.kz * dz) / (d2 || 1)
  if (inward < 0) {
    p.kx -= inward * dx
    p.kz -= inward * dz
  }
}

export function constrain(s, p) {
  const c = s.cart
  if (Math.abs(p.x - c.x) < 7 && Math.abs(p.z - c.z) < 6) {
    const along = (p.x - c.x) * c.ax + (p.z - c.z) * c.az
    const body = clamp(along, -0.97, 0.97)
    const yoke = clamp(along, 3.8, 4.96)
    displace(p, c.x + c.ax * body, c.z + c.az * body, 1.7)
    displace(p, c.x + c.ax * yoke, c.z + c.az * yoke, 1.38)
  }
  for (const o of OBSTACLES) {
    if (Math.abs(o.x - p.x) < o.r + 0.55) displace(p, o.x, o.z, o.r + 0.55)
  }
  p.x = clamp(p.x, -XMAX + 0.55, XMAX - 0.55)
  p.z = clamp(p.z, -ZMAX + 0.55, ZMAX - 0.55)
  if (s.phase === 'prep') {
    p.x = p.team === 'elf' ? Math.min(START + 7, p.x) : Math.max(START + 10, p.x)
  }
}

export function separate(s) {
  for (const a of s.players) {
    if (a.dead) continue
    for (let j = a.id + 1; j < s.players.length; j++) {
      const b = s.players[j]
      if (b.dead || Math.abs(b.x - a.x) > 1.04) continue
      const dx = a.x - b.x, dz = a.z - b.z
      const d = length(dx, dz)
      if (d >= 1.04) continue
      const scale = (1.04 - d) * 0.5 / (d || 1)
      a.x += (d ? dx : 1) * scale
      b.x -= (d ? dx : 1) * scale
      a.z += dz * scale
      b.z -= dz * scale
    }
    constrain(s, a)
  }
}

export function spawn(s, p, first = false) {
  const c = s.cart, elf = p.team === 'elf'
  const start = [
    [2.8, 2.6], [1.8, -2.9], [-3.7, 1.2], [-1.9, -3.5], [-1.2, 3.5],
    [12, -2.6], [11, 2.5], [14, 3.7], [15, -4.3], [14, -0.3],
  ]
  if (first) {
    p.x = c.x + start[p.id][0]
    p.z = roadZ(p.x) + start[p.id][1]
  } else {
    const side = random(s) < 0.5 ? 1 : -1
    p.x = c.x + (elf ? -1 : 1) * (6 + random(s) * 3)
    p.z = c.z + (elf ? 4 + random(s) * 2 : 7 + random(s) * 3) * side
  }
  p.hp = p.maxHp
  p.dead = p.kx = p.kz = p.vx = p.vz = p.stun = p.slow = p.haste = p.attack = p.dashCd = 0
  p.shield = first ? 0 : 1.25
  p.ax = elf ? 1 : -1
  p.az = 0
  p.carry = false
  cancelAction(p)
  constrain(s, p)
  if (!first) event(s, 'respawn', p, p.id)
}
