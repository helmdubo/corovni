import { OBSTACLES } from './map.js'
import { ROLES } from './sim-roles.js'
import {
  BREACH_TIME, LOOT_LIFETIME, cancelAction, clamp, dist, event, length, level, near, push, random, reward,
} from './sim-core.js'

export function mend(s, c, amount, source) {
  const gain = Math.min(c.maxHp - c.hp, amount)
  c.hp += gain
  if (c.hp > 0) c.breach = 0
  if (gain > 0 && source >= 0) event(s, 'repair', c, source, { value: Math.ceil(gain) })
  return gain
}

function heal(s, p, amount, source) {
  if (p.dead) return
  const gain = Math.min(p.maxHp - p.hp, amount)
  p.hp += gain
  if (gain > 0) event(s, 'heal', p, source, { target: p.id, value: Math.ceil(gain) })
  if (source !== p.id) reward(s.players[source], Math.floor(gain / 12))
}

function hurt(s, attacker, victim, amount, force = 0, stun = 0, from = attacker) {
  if (victim.dead || victim.shield > 0) return false
  victim.hp = Math.max(0, victim.hp - amount)
  victim.hitTime = s.elapsed
  event(s, 'hit', victim, attacker.id, { target: victim.id, value: amount })
  if (force) push(victim, victim.x - from.x, victim.z - from.z, force)
  if (stun && victim.hp > 0) {
    victim.stun = Math.max(victim.stun, stun)
    cancelAction(victim)
    event(s, 'stun', victim, attacker.id, { target: victim.id })
  }
  if (victim.hp > 0) return true
  victim.dead = 5.8 + random(s) * 1.3
  victim.vx = victim.vz = victim.kx = victim.kz = victim.stun = 0
  victim.deaths++
  cancelAction(victim)
  attacker.kills++
  reward(attacker, 20, 1)
  event(s, 'ko', victim, attacker.id, { target: victim.id })
  if (victim.carry) {
    victim.carry = false
    s.loot.push({ id: ++s.nextId, x: victim.x, z: victim.z, time: LOOT_LIFETIME })
    event(s, 'drop', victim, victim.id, { text: 'Сундук выпал!' })
  }
  return true
}

function damageCart(s, p, damage) {
  const c = s.cart
  if (c.shield || !c.hp) return
  const loss = Math.min(damage, c.hp)
  c.hp -= loss
  c.hitTime = s.elapsed
  p.armorDamage = (p.armorDamage || 0) + loss
  reward(p, Math.floor(p.armorDamage / 40))
  p.armorDamage %= 40
  event(s, 'hit', c, p.id, { target: -1, value: Math.ceil(loss) })
  if (c.hp <= 0) {
    c.breach = BREACH_TIME
    reward(p, 15, 1)
    event(s, 'boom', c, p.id, { text: 'Броня разбита! Груз открыт' })
  }
  const spikes = s.players[2].upgrades[2]
  if (spikes && near(c, p, 4.8)) hurt(s, s.players[2], p, Math.ceil(loss * 0.12 * spikes))
}

function blast(s, p, center, radius, damage, cartDamage, force, stun) {
  event(s, 'boom', center, p.id, { value: radius })
  for (const v of s.players) {
    if (v.team !== p.team && near(v, center, radius)) {
      hurt(s, p, v, damage, force, stun, center)
    }
  }
  if (cartDamage && near(center, s.cart, radius + 1.1)) damageCart(s, p, cartDamage)
}

function aim(p, dx, dz) {
  const m = length(dx, dz)
  if (m > 0.01) {
    p.ax = dx / m
    p.az = dz / m
  }
}

// Manual melee swings have a generous forward arc. With no mouse/stick aim,
// select the closest hittable target and lead moving targets for projectiles.
function acquire(s, p, range, manual, includeCart, projectileSpeed) {
  let best = Infinity, target
  const consider = (obj, extra) => {
    const dx = obj.x - p.x, dz = obj.z - p.z
    const d = length(dx, dz)
    if (d > range + extra) return
    const alignment = (dx * p.ax + dz * p.az) / (d || 1)
    if (manual && alignment < 0.25) return
    const weight = d - extra + (manual ? 2 * (1 - alignment) : 0)
    if (weight < best) {
      target = obj
      best = weight
    }
  }
  if (includeCart && p.team === 'dwarf' && s.cart.hp && !s.cart.shield) consider(s.cart, 1.25)
  for (const v of s.players) {
    if (v.team !== p.team && !v.dead && !v.shield) consider(v, 0)
  }
  if (!manual && target) {
    const lead = projectileSpeed ? Math.min(dist(p, target) / projectileSpeed, 0.32) : 0
    aim(p, target.x - p.x + (target.vx || 0) * lead, target.z - p.z + (target.vz || 0) * lead)
  }
  return target
}

function shoot(s, p, kind, speed, damage, range, angle = 0) {
  const co = Math.cos(angle), si = Math.sin(angle)
  const vx = (p.ax * co - p.az * si) * speed
  const vz = (p.az * co + p.ax * si) * speed
  const ttl = range / speed
  s.shots.push({
    id: ++s.nextId, owner: p.id, team: p.team, kind,
    x: p.x, z: p.z, vx, vz, ttl, life: ttl, damage,
  })
}

function attack(s, p, manual) {
  const role = ROLES[p.id]
  const damage = Math.round(role.damage * (1 + level(p, 'might') * 0.18))
  const projectileSpeed = role.projectile ? (role.projectile === 'bomb' ? 12 : 22) : 0
  const target = acquire(s, p, role.range, manual, true, projectileSpeed)
  p.attack = role.period
  if (role.projectile) {
    const range = role.projectile === 'bomb' && target && !manual ? dist(p, target) : role.range
    shoot(s, p, role.projectile, projectileSpeed, damage, Math.max(0.5, range))
    event(s, 'shot', p, p.id)
  } else {
    event(s, 'swing', p, p.id)
    if (target === s.cart) damageCart(s, p, damage)
    else if (target) hurt(s, p, target, damage, role.id === 'brute' ? 6.5 : 3.8)
  }
}

function ability(s, p, manual) {
  const c = s.cart, role = ROLES[p.id]
  p.cd = role.cooldown * (1 - level(p, 'charm') * 0.15)
  switch (p.role) {
    case 'driver':
      c.boost = 5
      c.slow = 0
      p.haste = 3
      event(s, 'dash', c, p.id, { text: 'Галоп!' })
      break
    case 'warden':
      c.shield = Math.max(c.shield, 3)
      for (const v of s.players) {
        if (v.team === 'dwarf' && !v.dead && !v.shield && near(c, v, 5.4)) {
          push(v, v.x - c.x, v.z - c.z, 23)
          cancelAction(v)
        }
      }
      event(s, 'shield', c, p.id, { text: 'Защитный купол' })
      break
    case 'smith':
      mend(s, c, 55, p.id)
      for (const v of s.players) {
        if (v.team === 'elf' && near(c, v, 7)) heal(s, v, 20, p.id)
      }
      event(s, 'craft', c, p.id, { text: 'Полевой ремонт' })
      break
    case 'ranger':
      if (!manual) acquire(s, p, 14, false, false, 23)
      for (let i = -2; i <= 2; i++) shoot(s, p, 'volley', 23, 10, 14, i * 0.17)
      event(s, 'shot', p, p.id)
      break
    case 'healer':
      for (const v of s.players) {
        if (v.team === 'elf' && !v.dead && near(v, p, 8)) {
          heal(s, v, 45, p.id)
          v.stun = v.slow = 0
        }
      }
      event(s, 'heal', p, p.id, { text: 'Цветение' })
      break
    case 'breaker':
      blast(s, p, p, 4, 18, 65, 8, 0.15)
      break
    case 'thief':
      p.shield = 1.2
      p.haste = 3
      p.slow = 0
      event(s, 'shield', p, p.id)
      break
    case 'sapper':
      s.traps.push({ id: ++s.nextId, kind: 'mine', owner: p.id, x: p.x, z: p.z, r: 4, arm: 0.7, time: 18 })
      event(s, 'trap', p, p.id)
      break
    case 'hunter':
      if (!manual) acquire(s, p, 14, false, false, 24)
      shoot(s, p, 'hook', 24, 15, 14)
      event(s, 'shot', p, p.id)
      break
    case 'brute':
      blast(s, p, p, 5, 24, 0, 23, 0.75)
      break
  }
}

export function combat(s, p, input, using) {
  if (p.dead || p.stun || s.phase !== 'run') return
  const manual = length(input.ax, input.az) > 0.05
  if (manual) aim(p, input.ax, input.az)
  if (input.q && !p.cd) ability(s, p, manual)
  if (input.fire && !using && !p.dead && !p.attack) attack(s, p, manual)
}

export function updateShots(s, dt) {
  for (let i = s.shots.length - 1; i >= 0; i--) {
    const shot = s.shots[i], p = s.players[shot.owner]
    const t = Math.min(dt, shot.life)
    shot.life -= dt
    shot.x += shot.vx * t
    shot.z += shot.vz * t
    const bomb = shot.kind === 'bomb'
    let stop = shot.life <= 0
    const blocked = !bomb && OBSTACLES.some(o => near(shot, o, o.r + 0.1))
    if (blocked) stop = true
    else {
      let collided = false
      for (const v of s.players) {
        if (v.dead || v.team === p.team || !near(v, shot, 0.8)) continue
        collided = true
        if (!bomb) {
          const hook = shot.kind === 'hook'
          const force = hook ? -clamp(dist(p, v) * 6, 9, 28) : 2.5
          if (hurt(s, p, v, shot.damage, force, hook ? 0.6 : 0) && shot.kind === 'volley') {
            v.slow = 1.3
          }
        }
        break
      }
      if (!collided && p.team === 'dwarf' && shot.kind !== 'hook' && near(shot, s.cart, 1.9)) {
        if (!bomb) damageCart(s, p, shot.damage)
        collided = true
      }
      stop ||= collided
      if (stop && bomb) blast(s, p, shot, 2.35, shot.damage, shot.damage, 6, 0)
    }
    if (stop) s.shots.splice(i, 1)
  }
  for (let i = s.traps.length - 1; i >= 0; i--) {
    const mine = s.traps[i]
    mine.arm = Math.max(0, mine.arm - dt)
    mine.time -= dt
    if (mine.time <= 0) {
      s.traps.splice(i, 1)
      continue
    }
    if (mine.arm) continue
    if (!near(s.cart, mine, 3.5) && !s.players.some(v => v.team === 'elf' && !v.dead && near(v, mine, 2.6))) continue
    blast(s, s.players[mine.owner], mine, mine.r, 32, 40, 14, 0.45)
    if (!s.cart.shield && near(s.cart, mine, 5.1)) {
      s.cart.slow = 4
      s.cart.boost = 0
    }
    s.traps.splice(i, 1)
  }
}
