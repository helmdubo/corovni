import { OBSTACLES, roadZ } from './map.js'
import { ROLES } from './sim-roles.js'
import { CART_RANGE, CHEST_RANGE, closestCamp, dist, length, near, nearest } from './sim-core.js'

const EMPTY = { x: 0, z: 0, ax: 0, az: 0 }

const priorities = [
  [1, 2, 3], [2, 1, 3], [1, 3, 2], [1, 2, 3], [3, 2, 1],
  [1, 3, 2], [2, 1, 3], [3, 1, 2], [1, 3, 2], [2, 1, 3],
]

function planCraft(s, p) {
  if ((s.tick + 17 * p.id) % 90 !== 30) return 0
  const recipes = ROLES[p.id].crafts
  for (let stage = 1; stage <= 2; stage++) {
    for (const key of priorities[p.id]) {
      if (p.upgrades[key - 1] < stage && p.resource >= recipes[key - 1].cost) return key
    }
  }
  return 0
}

function approach(input, p, target, stop, c, sprint) {
  const dx = target.x - p.x, dz = target.z - p.z, d = length(dx, dz)
  if (d <= stop) return
  let x = dx / d, z = dz / d, clear = true
  // Take a tangent around the first rock on our path. Treat the wagon as a
  // moving blocker unless the wagon itself is the destination.
  let horizon = Math.min(d - 0.3, 4)
  let avoidX = 0, avoidZ = 0
  const avoid = (o, radius) => {
    const ox = o.x - p.x, oz = o.z - p.z
    const along = ox * x + oz * z
    if (along <= 0 || along >= horizon) return
    const across = ox * z - oz * x
    if (Math.abs(across) >= radius) return
    const side = across > 0 ? 1 : -1
    const strength = Math.min(1.5, (radius - Math.abs(across) + 0.45) / Math.max(0.7, along - radius + 0.7))
    avoidX = -z * side * strength
    avoidZ = x * side * strength
    horizon = along
    clear = false
  }
  for (const o of OBSTACLES) {
    if (Math.abs(o.x - p.x) < 6 && Math.abs(o.z - p.z) < 6) avoid(o, o.r + 0.68)
  }
  if (target !== c && !near(target, c, 2.1)) avoid(c, 2.32)
  if (near(p, c, 10)) avoid({ x: c.x + c.ax * 4.37, z: c.z + c.az * 4.37 }, 1.75)
  x += avoidX
  z += avoidZ
  const m = length(x, z)
  input.x = x / m
  input.z = z / m
  input.dash = clear && sprint && d > stop + (p.carry ? 3.3 : 5.2) && !p.dashCd
}

function opponent(s, p) {
  let best = Infinity, target
  for (const v of s.players) {
    if (v.team === p.team || v.dead || v.shield > 0) continue
    const d = dist(v, p)
    const score = d - (v.carry ? 7 : v.action ? 2 : 0) - (1 - v.hp / v.maxHp) * 1.5
    if (score < best) {
      best = score
      target = v
    }
  }
  return target
}

function targetWeapon(s, p, target, input) {
  if (!target) return
  const role = ROLES[p.id]
  const d = dist(p, target)
  const lead = role.projectile ? Math.min(0.24, d / 30) : 0
  const dx = target.x - p.x + (target.vx || 0) * lead
  const dz = target.z - p.z + (target.vz || 0) * lead
  const m = length(dx, dz) || 1
  // Small, deterministic drift keeps long-range dodges effective.
  const drift = role.projectile ? Math.sin(s.elapsed * 3 + p.id * 4) * 0.065 : 0
  input.ax = (dx - dz * drift) / m
  input.az = (dz + dx * drift) / m
  input.fire = p.attack <= 0 && s.elapsed >= (p.botFire || 0) && d <= role.range + (target === s.cart ? 1.15 : 0)
  if (input.fire) p.botFire = s.elapsed + role.period + 0.2
}

function escort(s, p, input, enemy, item) {
  const c = s.cart, d = dist(c, p)
  const targetDist = enemy ? dist(enemy, p) : Infinity
  const pursue = enemy && enemy.carry && dist(c, enemy) < 24
  const front = p.role === 'warden' || p.role === 'driver'
  const repair = p.role === 'smith' && c.hp < c.maxHp * 0.8
  const inDanger = s.players.some(v => v.team === 'dwarf' && !v.dead && near(v, c, 5))
  if (item && (p.role === 'ranger' || !front && near(item, p, 6))) {
    approach(input, p, item, 1.2, c, true)
    input.use = near(p, item, CHEST_RANGE)
  } else if (repair) {
    approach(input, p, c, 2.95, c, true)
    input.use = d <= CART_RANGE
  } else if (enemy && ((pursue && !front && p.role !== 'smith') ||
      (front && near(enemy, c, p.role === 'driver' ? 4.4 : 6.2)) ||
      (p.role === 'smith' && near(enemy, c, 5)))) {
    approach(input, p, enemy, ROLES[p.id].projectile ? 6 : 1.85, c, pursue)
  } else {
    const [x, z] = [[2.6, 1.6], [1.4, -3], [-2.7, 1.4], [1.9, 4.6], [-4, -2.8]][p.id]
    const offset = Math.sin(s.elapsed * 0.9 + p.id * 3) * 0.65
    const at = { x: c.x + x, z: roadZ(c.x + x) + z + offset }
    approach(input, p, at, 0.65, c, d > 9)
  }
  targetWeapon(s, p, enemy, input)
  if (p.cd || (s.tick + p.id * 5) % 6) return
  switch (p.role) {
    case 'driver': input.q = c.hp > 0 && d < 7 && (!inDanger || c.slow > 0); break
    case 'warden': input.q = !c.shield && inDanger && c.hp < c.maxHp * 0.4; break
    case 'smith': input.q = c.hp < c.maxHp * 0.5 && !c.shield; break
    case 'ranger': input.q = targetDist < 7; break
    case 'healer': input.q = s.players.some(v => v.team === 'elf' && !v.dead && v.hp < v.maxHp * 0.54 && near(p, v, 8)); break
  }
}

function raid(s, p, input, enemy, item) {
  const c = s.cart, d = dist(c, p)
  const enemyDist = enemy ? dist(enemy, p) : Infinity
  const courier = s.players.find(v => v.carry && near(p, v, 12))
  const canBreach = !c.hp && !c.shield && c.cargo
  let target = enemy
  if (p.carry) {
    approach(input, p, closestCamp(p), 0, c, true)
  } else if (item && (p.role !== 'hunter' || near(item, p, 5))) {
    approach(input, p, item, 1.2, c, true)
    input.use = near(p, item, CHEST_RANGE)
  } else if (canBreach) {
    approach(input, p, c, 2.75, c, true)
    input.use = d <= CART_RANGE
  } else if (courier && (p.role === 'brute' || p.role === 'hunter')) {
    approach(input, p, courier, 3.4, c, true)
  } else if (p.role === 'hunter' || p.role === 'brute') {
    const chase = enemy && near(enemy, c, 9)
    approach(input, p, chase ? enemy : c, p.role === 'hunter' ? 6 : 2.1, c, true)
    if (enemyDist > ROLES[p.id].range && !c.shield && c.hp) target = c
  } else {
    approach(input, p, c, p.role === 'sapper' ? 3.4 : 2.6, c, true)
    if (!c.shield && c.hp) target = c
  }
  targetWeapon(s, p, target, input)
  if (p.cd || (s.tick + p.id * 5) % 6) return
  switch (p.role) {
    case 'breaker': input.q = d <= 4.6 && c.hp > 0 && !c.shield; break
    case 'thief': input.q = p.carry || (canBreach && d <= 3.8) || p.hp < 20; break
    case 'sapper': input.q = d < 4.5 && !c.shield; break
    case 'hunter': input.q = enemyDist < 11 && target === enemy; break
    case 'brute': input.q = enemyDist < 4.4; break
  }
}

export function controlBot(s, p) {
  if (p.dead || p.stun) return EMPTY
  const input = { ...EMPTY, craft: planCraft(s, p) }
  if (s.phase === 'prep') {
    // Small formation changes while waiting for equipment.
    const side = p.id % 2 ? 1 : -1
    const x = p.team === 'elf' ? s.cart.x + [3, 2, -3, 0, -2][p.id] : s.cart.x + 11 + (p.id % 3) * 1.4
    const z = roadZ(x) + side * (2.8 + Math.cos(p.id + s.elapsed * 0.85) * 1.1)
    approach(input, p, { x, z }, 0.7, s.cart, false)
    return input
  }
  const enemy = opponent(s, p)
  const item = nearest(p, s.loot, 14)
  if (p.team === 'elf') escort(s, p, input, enemy, item)
  else raid(s, p, input, enemy, item)
  return input
}
