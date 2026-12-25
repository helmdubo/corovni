import * as THREE from 'three'
import { ROLES } from '../shared/sim-roles.js'

const { sin, cos, PI } = Math
const TAU = 2 * PI
const UP = cos(48 * PI / 180), BACK = sin(48 * PI / 180)
const FLOOR = .085 // above the ford and bridge decks
const clamp = x => Math.max(0, Math.min(1, x))
const ease = t => t * (2 - t)
const ICE = 0x71eaff, JADE = 0x41ffb2, RED = 0xff4a35, FIRE = 0xff9129
const GOLD = 0xffcc36, LEMON = 0xfffa94, WHITE = 0xfffbe0, INK = 0x302538
const teamColor = team => team === 'dwarf' ? 0xff7443 : 0x56ffeb

// Linear RGBA8. All effects share three dynamic meshes, regardless of how many
// shots, particles or actors there are. Upload only the live prefix each frame.
const linear = Array.from({ length: 256 }, (_, i) => new THREE.Color(i).b * 255)
class Layer {
  constructor(parent, name, capacity, order, blending) {
    const geo = new THREE.BufferGeometry()
    const attribute = (array, size, normalized) =>
      new THREE.BufferAttribute(array, size, normalized).setUsage(THREE.DynamicDrawUsage)
    this.xyz = new Float32Array(capacity * 3)
    this.rgba = new Uint8ClampedArray(capacity * 4)
    this.indices = new Uint16Array(capacity * 6)
    geo.setAttribute('position', attribute(this.xyz, 3))
    geo.setAttribute('color', attribute(this.rgba, 4, true))
    geo.setIndex(attribute(this.indices, 1))
    this.attributes = [geo.attributes.position, geo.attributes.color, geo.index]
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
      depthWrite: !blending, transparent: !!blending, blending: blending ?? THREE.NoBlending,
    })
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.name = name
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
    parent.add(this.mesh)
    this.reset()
    this.flush()
  }

  reset() { this.n = this.count = 0 }

  vertex(x, y, z, color, alpha = 1, light = 1) {
    if (this.n * 3 >= this.xyz.length) return -1
    const i = this.n++
    this.xyz[i * 3] = x
    this.xyz[i * 3 + 1] = y
    this.xyz[i * 3 + 2] = z
    this.rgba[i * 4] = linear[color >> 16] * light
    this.rgba[i * 4 + 1] = linear[(color >> 8) & 255] * light
    this.rgba[i * 4 + 2] = linear[color & 255] * light
    this.rgba[i * 4 + 3] = 255 * alpha
    return i
  }

  tri(a, b, c) {
    if (a < 0 || b < 0 || c < 0 || this.count + 3 > this.indices.length) return
    this.indices[this.count++] = a
    this.indices[this.count++] = b
    this.indices[this.count++] = c
  }

  quad(a, b, c, d) {
    this.tri(a, b, c)
    this.tri(c, d, a)
  }

  flush() {
    this.mesh.visible = this.count > 0
    this.mesh.geometry.setDrawRange(0, this.count)
    if (!this.count) return
    for (const a of this.attributes) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, a.itemSize === 1 ? this.count : this.n * a.itemSize)
      a.needsUpdate = true
    }
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

// CPU templates only. Bake directional highlights into the moving facets.
const disk = new THREE.CylinderGeometry(1, 1, 1, 10)
const rock = new THREE.DodecahedronGeometry(1)
const point = new THREE.ConeGeometry(1, 1, 5)
const gem = new THREE.OctahedronGeometry(1)
const rotation = new THREE.Matrix4(), angles = new THREE.Euler()
function solid(layer, shape, x, y, z, w, h, d, color, yaw = 0, pitch = 0, roll = 0, alpha = 1) {
  const { position, normal } = shape.attributes
  const base = layer.n, end = base + position.count
  if (end * 3 > layer.xyz.length) return
  const m = rotation.makeRotationFromEuler(angles.set(pitch, yaw, roll, 'YXZ')).elements
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) * w, v = position.getY(i) * h, s = position.getZ(i) * d
    const ny = normal.getX(i) * m[1] + normal.getY(i) * m[5] + normal.getZ(i) * m[9]
    layer.vertex(x + m[0]*u + m[4]*v + m[8]*s, y + m[1]*u + m[5]*v + m[9]*s,
      z + m[2]*u + m[6]*v + m[10]*s, color, alpha, .8 + ny * .4)
  }
  if (shape.index) {
    const a = shape.index.array
    for (let j = 0; j < a.length; j += 3) layer.tri(base + a[j], base + a[j+1], base + a[j+2])
  } else {
    for (let j = base; j < end; j += 3) layer.tri(j, j+1, j+2)
  }
}

// Camera-facing ribbons keep a consistent width even on shots towards +Z.
function beam(l, x, y, z, X, Y, Z, width, color, alpha = 1, tip = width, fade = alpha) {
  const dx = X - x, dy = (Y - y) * UP - (Z - z) * BACK
  const k = .5 / (Math.sqrt(dx*dx + dy*dy) || 1)
  const u = dy * k, v = -dx * k * UP, s = dx * k * BACK
  l.quad(l.vertex(x-u*width, y-v*width, z-s*width, color, alpha),
    l.vertex(x+u*width, y+v*width, z+s*width, color, alpha),
    l.vertex(X+u*tip, Y+v*tip, Z+s*tip, color, fade),
    l.vertex(X-u*tip, Y-v*tip, Z-s*tip, color, fade))
}

function star(l, x, y, z, r, color, alpha, spin = 0, points = 4) {
  const center = l.vertex(x, y, z, color, alpha)
  let last
  for (let i = 0; i <= points * 2; i++) {
    const a = spin + i * PI / points
    const size = i % 2 ? r * (points === 5 ? .5 : .26) : r
    const v = size * cos(a)
    const next = l.vertex(x + size * sin(a), y + v*UP, z - v*BACK, color, alpha)
    if (i) l.tri(center, last, next)
    last = next
  }
}

function halo(l, x, y, z, r, color, alpha, flat = false) {
  const center = l.vertex(x, y, z, color, alpha)
  let last
  for (let i = 0; i <= 10; i++) {
    const a = i * TAU / 10, v = r * sin(a)
    const next = l.vertex(x + r*cos(a), flat ? y : y + v*UP, flat ? z + v : z - v*BACK, color, 0)
    if (i) l.tri(center, last, next)
    last = next
  }
}

function ring(l, x, y, z, radius, width, color, alpha, angle = 0, arc = TAU, feather = false) {
  const steps = Math.max(2, Math.ceil(arc * (radius > 2 ? 6 : 4)))
  const inner = Math.max(0, radius - width)
  let a, b
  for (let i = 0; i <= steps; i++) {
    const t = angle + arc * i / steps, u = cos(t), v = sin(t)
    const c = l.vertex(x + u*inner, y, z + v*inner, color, feather ? 0 : alpha)
    const d = l.vertex(x + u*radius, y, z + v*radius, color, alpha)
    if (i) l.quad(a, b, d, c)
    a = c
    b = d
  }
}

function projectile({ body, ink, light }, shot, owner, time) {
  const { x, z, vx, vz, kind } = shot
  const a = Math.atan2(vz, vx), u = cos(a), v = sin(a)
  const t = clamp(1 - shot.life / (shot.ttl || 1))
  const trail = clamp(t * shot.ttl * 11)
  if (kind === 'bomb') {
    const y = 1.15 - .85*t + 6.4*t*(1-t)
    const fx = x - .14*u, fz = z - .14*v, size = .16 + .05*sin(47*time)
    halo(ink, x, FLOOR, z, .55, INK, .6, true)
    solid(body, rock, x, y, z, .29, .29, .29, 0x44374d)
    solid(body, disk, x, y, z, .284, .066, .284, FIRE, -a, 0, .5)
    beam(body, x, y+.21, z, fx, y+.41, fz, .065, GOLD)
    star(ink, fx, y+.41, fz, size, LEMON, 1, 12*time)
    halo(light, fx, y+.41, fz, .41, FIRE, .59)
    for (let i = 1; i <= 3; i++) {
      const d = i * .026 / shot.ttl
      if (t < d) break
      const h = 1.56 - .85*(t-d) + 6.4*(t-d)*(1-t+d)
      star(ink, fx - u*i*.31, h, fz - v*i*.31, .13-i*.022, FIRE, 1-i*.18, i+time)
    }
    return
  }

  const y = 1.13 + .2*sin(PI*t)
  if (kind === 'hook' && owner) {
    beam(ink, owner.x, 1.06, owner.z, x, y, z, .09, INK, .85)
    beam(ink, owner.x, 1.06, owner.z, x, y, z, .04, 0xffc383, .95)
  }
  const color = kind === 'volley' ? 0x8dff75 : teamColor(shot.team)
  const magic = kind === 'spark', hook = kind === 'hook'
  const length = (magic ? 2.2 : hook ? .96 : 1.95) * trail
  beam(ink, x, y, z, x-u*length, y, z-v*length, magic ? .37 : .18, color, .8, .018, 0)
  halo(light, x, y, z, magic ? .58 : .27, color, magic ? .53 : .31)
  if (magic) {
    solid(body, gem, x, y, z, .25, .16, .16, 0xbaff90, -a, 11*time)
    star(ink, x, y+.12, z+.09, .32, WHITE, .95, 6*time)
    for (let i = 1; i <= 4; i++) {
      const d = .36*i*trail, b = 24*time + 1.6*i
      star(ink, x-u*d-v*.15*cos(b), y+.17*sin(b), z-v*d+u*.15*cos(b), .13-i*.018, JADE, .92, b)
    }
    return
  }

  const bolt = kind === 'bolt', shaft = bolt ? .65 : .88, head = hook ? .18 : .153
  const tx = x-u*shaft, tz = z-v*shaft
  beam(body, tx, y, tz, x, y, z, bolt ? .11 : .09, INK)
  beam(ink, tx, y+.034, tz, x, y+.034, z, .035, LEMON)
  solid(body, point, x-.052*u, y, z-.052*v, head*1.11, .47, head*1.11, INK, -a, 0, -PI/2)
  solid(body, point, x, y, z, head, hook ? .51 : .46, head, hook ? 0xd4e0ef : WHITE, -a, 0, -PI/2)
  for (let side = -1; side <= 1; side += 2) {
    const dx = -v * side, dz = u * side
    if (hook) {
      const bx = x-.26*u+.27*dx, bz = z-.26*v+.27*dz
      beam(body, x+.08*u, y, z+.08*v, bx, y, bz, .125, FIRE)
      beam(body, bx, y, bz, bx-.16*u-.13*dx, y, bz-.16*v-.13*dz, .115, WHITE, 1, .01)
    } else {
      beam(body, tx+.29*u, y, tz+.29*v, tx+.145*dx, y, tz+.145*dz, .109, color, 1, .05)
    }
  }
}

function mine({ body, ink, light }, m, time) {
  const { x, z } = m
  const armed = m.arm <= 0, pulse = .5 + .5*sin(time * (m.time < 2 ? 19 : 7))
  const color = armed ? RED : GOLD
  halo(ink, x, FLOOR, z, .82, INK, .67, true)
  solid(body, disk, x, .15, z, .45, .18, .45, INK)
  solid(body, disk, x, .258, z, .34, .063, .34, 0xbe7837)
  solid(body, gem, x, .31, z, .24, .155, .24, color, time)
  const progress = armed ? 1 : clamp(1 - m.arm / .7)
  ring(ink, x, .253, z, .443, .078, color, .96, -PI/2, TAU*progress)
  halo(light, x, .46, z, .32 + pulse*.27, color, armed ? .96 : .48)
  if (armed) {
    // Broken perimeter marks the blast area, leaving the road visible inside.
    for (let i = 0; i < 24; i++) {
      ring(ink, x, FLOOR, z, m.r, .067, RED, .34 + pulse*.24, i*TAU/24, .113)
    }
    ring(ink, x, FLOOR, z, .83 + pulse*.11, .12, RED, .85, 0, TAU, true)
  }
}

const shell = new THREE.IcosahedronGeometry(1, 2).attributes.position
function shield({ ink, light }, p, cart, time) {
  const { x, z } = p
  const r = (cart ? 3.2 : 1.21) + .023*sin(5*time)
  const y = cart ? 1.08 : 1.04, fade = clamp(p.shield * 5)
  // Fresnel-like silhouette, almost completely clear over the protected unit.
  for (let i = 0; i < shell.count; i++) {
    const u = shell.getX(i), v = shell.getY(i), w = shell.getZ(i)
    const edge = 1 - Math.abs(v*BACK + w*UP)
    const j = ink.vertex(x+u*r, y+v*r, z+w*r, ICE, (.023 + .35*edge**4) * fade)
    if (i % 3 === 2) ink.tri(j-2, j-1, j)
  }
  const base = Math.sqrt(r*r - (y-.17)**2)
  ring(ink, x, .17, z, base, .08, ICE, .83*fade)
  // Two short highlights give the upper edge a glassy silhouette.
  for (let i = 0; i < 15; i++) {
    if (i === 9 || i === 10) continue
    const a = -.28 + i*.088 + .09*cos(2*time), b = a + .088
    beam(ink, x-r*cos(a), y+r*sin(a)*UP, z-r*sin(a)*BACK,
      x-r*cos(b), y+r*sin(b)*UP, z-r*sin(b)*BACK,
      cart ? .052 : .034, 0xe4fffc, .78*fade*sin(PI*(i+.5)/15))
  }
  for (let i = 0; i < 3; i++) {
    const a = time*1.85 + i*TAU/3, h = .24*sin(2*a)
    const radius = r * Math.sqrt(1 - h*h)
    const px = x + radius*cos(a), pz = z + radius*sin(a)
    ring(light, x, .18, z, base+.055, .12, ICE, .8*fade, a-.67, .67)
    star(ink, px, y+h*r, pz, cart ? .21 : .117, WHITE, .94*fade, a)
  }
}

function status(fx, p, cart, time) {
  if (p.dead > 0) return
  const { ink, light } = fx, { x, z } = p
  if (p.shield > 0) shield(fx, p, cart, time)
  if (p.stun > 0) {
    // Keep the stars alongside the helmet, below the overhead health bar.
    const y = p.team === 'dwarf' ? 1.76 : 2.04, fade = clamp(p.stun*15)
    let top, bottom
    for (let i = 0; i <= 24; i++) {
      const a = 5*time + i*TAU/24, u = cos(a), v = sin(a)
      const X = x + .86*u, Y = y + .055*sin(a*2), Z = z + .34*v
      const f = fade*(.42 + .58*Math.abs(u))
      const hi = ink.vertex(X, Y, Z, GOLD, .66*f)
      const lo = ink.vertex(X, Y-.044, Z+.026, GOLD, .66*f)
      if (i) ink.quad(top, bottom, lo, hi)
      top = hi
      bottom = lo
      if (i%6 || i === 24) continue
      const size = .165 + .066*Math.abs(u)
      star(ink, X, Y, Z, size, 0xb55a1b, f, -a, 5)
      star(ink, X, Y, Z, size*.78, LEMON, f, -a, 5)
      halo(light, X, Y, Z, .3, GOLD, .34*f)
    }
  }
  if (p.haste > 0 || p.boost > 0) {
    const moving = !cart && (Math.abs(p.vx) + Math.abs(p.vz) > .1)
    const a = Math.atan2(moving ? p.vz : p.az || 0, moving ? p.vx : p.ax ?? 1)
    const u = cos(a), v = sin(a), color = cart ? GOLD : teamColor(p.team)
    for (let i = 0; i < 4; i++) {
      const t = (time*3 + i*.27) % 1
      const side = (i%2 ? -1 : 1) * (cart ? 1.39 : .47)
      const d = (cart ? 1.7 : .05) + t*.6, size = cart ? 1.85 : .92
      const X = x - u*d - v*side, Z = z - v*d + u*side, y = .27 + (i%3)*.17
      beam(ink, X, y, Z, X-u*size, y+.15, Z-v*size, .123, color, sin(t*PI), .012, 0)
    }
  }
  if (p.slow > 0) {
    const radius = cart ? 2.83 : .79
    for (let i = 0; i < 6; i++) {
      const a = i*TAU/6 - time*.92
      ring(ink, x, .18, z, radius, .096, 0x9482ff, .87, a, .71)
      solid(ink, gem, x+radius*cos(a), .2, z+radius*sin(a), .09, .17, .09, ICE, a, 0, 0, .88)
    }
  }
}

// Seeded analytic trajectories. Retain one record per event, no particle
// objects or mutable simulation references, and no dependence on frame rate.
function spray(l, e, y, t, number, radius, height, color) {
  for (let i = 0; i < number; i++) {
    const a = e.seed + i * 2.39996
    const q = t * (1.17 + .18*sin(3*a))
    if (q >= 1) continue
    const u = cos(a), v = sin(a), k = .74 + .26*cos(7*a)
    const d = (.14 + .86*ease(q)) * k * radius
    const h = height * (.8 + .2*sin(8*a))
    const x = e.x + u*d, z = e.z + v*d, py = FLOOR + (1-q)*(y + 4*h*q)
    const tail = .18 * (1-q)
    beam(l, x, py, z, x-u*tail*radius, py-tail*((1-2*q)*3*h-y), z-v*tail*radius,
      (.06 + .08*k)*(1-q*.65), i%3 ? color : WHITE, clamp(3-3*q), .008, .08)
  }
}

function slash({ ink, light }, e, t) {
  const head = -.31 + 1.59*ease(clamp(t*1.6)), tail = -1.28 + 2.32*t*t
  const opacity = clamp(2.2*(1-t)), radius = e.range * (.62 + .24*ease(clamp(3*t)))
  let inner, edge, rim
  for (let i = 0; i <= 20; i++) {
    const k = i/20, theta = tail + (head-tail)*k
    const a = e.angle + theta, u = cos(a), v = sin(a)
    const y = 1.16 - theta*.24
    const r = radius * (.83 + .17*k)
    const w = Math.sqrt(sin(k*PI)) * (1-t*.7)
    const x = e.x + u*r, z = e.z + v*r
    const p = ink.vertex(x-u*.51*w, y-.08, z-v*.51*w, e.color, 0)
    const q = ink.vertex(x-u*.085*w, y, z-v*.085*w, e.color, opacity)
    const s = ink.vertex(x, y, z, WHITE, opacity)
    if (i) {
      ink.quad(inner, edge, q, p)
      ink.quad(edge, rim, s, q)
    }
    inner = p
    edge = q
    rim = s
    if (i === 19) {
      star(ink, x, y, z, .17*opacity, WHITE, opacity, a)
      halo(light, x, y, z, .42, e.color, .66*opacity)
    }
  }
}

function wave({ ink, light }, e, t, radius, color, strength = 1) {
  if (t >= 1) return
  const alpha = clamp(2.1*(1-t)) * strength
  const r = radius * (.15 + .85*ease(t))
  ring(ink, e.x, FLOOR, e.z, r, .045+.083*(1-t), color, alpha)
  ring(light, e.x, FLOOR, e.z, r, .18+.1*radius, color, .36*alpha, 0, TAU, true)
}

function blast(fx, e, t) {
  const { ink, light } = fx
  const r = e.value || 3.8, y = e.value ? .36 : 2.73
  const quake = e.value && (e.role === 'brute' || e.role === 'breaker')
  const color = quake ? (e.role === 'brute' ? 0xcc8aff : GOLD) : FIRE
  const flash = clamp(1-3*t), fade = clamp(1.75-2*t)
  wave(fx, e, clamp(t*1.5), r, color)
  halo(light, e.x, y, e.z, r*.76, color, flash*.85)
  star(ink, e.x, y+.4, e.z, (1-flash)*r*.58, LEMON, flash, .25, 8)
  spray(ink, e, y, t, 21, r, 1.68, color)
  if (!fade) return
  for (let i = 0; i < 9; i++) {
    const a = e.seed + i*TAU/9, u = cos(a), v = sin(a)
    const size = .75 + .22*sin(i*9)
    const d = r * size * ease(t) * (quake ? 1 : .68)
    const x = e.x + u*d, z = e.z + v*d
    const h = sin(PI*t)*size, w = size*fade
    if (quake) {
      beam(ink, e.x+.47*u, FLOOR, e.z+.47*v, x, FLOOR, z, .145, color, .8*fade, .02)
      solid(ink, gem, x, .14+h*.6, z, w*.18, w*.67, w*.18, 0x98706a, -a, .4, -.65, fade)
    } else {
      const flame = i%2 ? 0xff6828 : GOLD
      const smoke = clamp((t-.24)*3)
      if (smoke > 0) {
        const s = (.13+.32*h)*size
        solid(ink, rock, x, y+1.5*h, z, s, s*.92, s, 0x76383a, a+t, t, a, .25*smoke*fade)
      }
      solid(ink, point, x, y+h*.73, z, w*.43, w*1.42, w*.43, flame, -a, .17, -.8, .75*fade)
      halo(light, x, y+h*.64, z, w*.68, FIRE, .55*fade)
    }
  }
}

function restore(fx, e, t, target) {
  const { ink, light } = fx
  if (e.kind === 'heal' && e.target == null && !e.value) {
    wave(fx, e, t, 8, JADE, .66)
    spray(ink, e, .25, t, 12, 2.3, 1.3, JADE)
    return
  }
  const cart = e.kind === 'repair', count = cart ? 5 : 3
  const x = target?.x ?? e.x, z = target?.z ?? e.z
  wave(fx, e, t, cart ? 3.4 : 1.31, JADE)
  for (let i = 0; i < count; i++) {
    const q = 1.3*t - .12*i
    if (q < 0 || q > 1) continue
    const a = e.seed + i*TAU/count + q*.65, r = cart ? 2.7 : .82
    const X = x + r*cos(a), Z = z + r*sin(a)
    const Y = .46 + (cart ? 2.84 : 1.8)*q
    const f = clamp(9*q)*clamp(3-3*q), s = (cart ? .26 : .19)*Math.sqrt(f)
    for (let k = 0; k < 2; k++) {
      const size = k ? .82*s : s, color = k ? 0xbaff96 : 0x079672
      const w = k ? .59*s : .93*s
      beam(ink, X-size, Y, Z, X+size, Y, Z, w, color, f)
      beam(ink, X, Y-UP*size, Z+BACK*size, X, Y+UP*size, Z-BACK*size, w, color, f)
    }
    halo(light, X, Y, Z, s*2.4, JADE, .53*f)
  }
}

function treasure(fx, e, t) {
  const { body, ink, light } = fx
  const bank = e.kind === 'bank', drop = e.kind === 'drop', back = e.kind === 'return'
  const count = bank ? 11 : drop ? 4 : 6
  wave(fx, e, t, bank ? 2.7 : 1.58, back ? JADE : GOLD)
  for (let i = 0; i < count; i++) {
    const q = t * 1.28 - .25*i/count
    if (q <= 0 || q >= 1) continue
    const a = e.seed + i*2.39996, spin = a + 8*q
    const d = .22 + (back ? 1-ease(q) : ease(q)) * ((bank ? 1.9 : 1.08)+.29*sin(a*3))
    const x = e.x + cos(a)*d, z = e.z + sin(a)*d
    const y = .17 + (1-q)*.65 + 4*q*(1-q)*((bank ? 2.87 : drop ? .77 : 1.99) + .37*cos(a*5))
    const r = .186*clamp(10*q)*clamp(5-5*q)
    solid(body, disk, x, y, z, r, r*.37, r, 0xd27b15, 0, .73, spin)
    const offset = Math.sign(cos(spin))*r*.21
    solid(body, disk, x-sin(spin)*offset, y+cos(spin)*offset*BACK, z+cos(spin)*offset*UP,
      r*.76, r*.08, r*.76, 0xffdf48, 0, .73, spin)
    const glint = Math.abs(cos(spin))**8
    star(ink, x+.084, y+.13, z+.08, r*1.42, WHITE, glint, q)
    halo(light, x, y, z, 2.35*r, GOLD, .25)
  }
}

const duration = {
  start: .96, hit: .31, swing: .26, shot: .16, heal: .79, shield: .57, dash: .35,
  boom: .66, stun: .3, trap: .44, repair: .9, craft: .58, steal: .84, drop: .61,
  return: .87, bank: 1.16, ko: .71, respawn: .72, checkpoint: 1, ping: 1.1, win: 1.6, lose: 1.1,
}

function animate(fx, e, state) {
  const { ink, light } = fx, { x, z, angle, color, kind } = e
  const t = e.age / duration[kind], fade = 1-t
  switch (kind) {
    case 'swing':
      return slash(fx, e, t)
    case 'boom':
      return blast(fx, e, t)
    case 'steal': case 'drop': case 'return': case 'bank':
      return treasure(fx, e, t)
    case 'heal': case 'repair':
      return restore(fx, e, t, kind === 'repair' ? state.cart : state.players?.[e.target])
    case 'hit': {
      const size = .77 + clamp(e.value/40)*.5, h = e.target === -1 ? 1.94 : 1.28
      star(ink, x, h, z, .57*size*fade, RED, fade, e.seed, 6)
      star(ink, x, h, z, .44*size*fade, WHITE, clamp(2*fade), e.seed+t*.5)
      halo(light, x, h, z, size*.83, FIRE, fade*.64)
      spray(ink, e, h, t, 8, size*1.27, .48, GOLD)
      return wave(fx, e, t, size, FIRE, .68)
    }
    case 'shot': {
      const X = x + .82*cos(angle), Z = z + .82*sin(angle)
      halo(light, X, 1.21, Z, .78*fade, color, fade)
      star(ink, X, 1.21, Z, .35*fade, WHITE, fade, angle+t)
      break
    }
    case 'dash': {
      const d = e.cart ? 2.6 : .4, u = cos(angle), v = sin(angle)
      const length = e.cart ? 4 : 3.3*ease(t)
      for (let i = -2; i <= 2; i++) {
        const w = i * (e.cart ? 1 : .29), y = .49 + .23*cos(i*2)
        const X = x-u*d-v*w, Z = z-v*d+u*w
        beam(ink, X+u*length, y, Z+v*length, X-u, y+.08, Z-v, .115,
          i%2 ? WHITE : color, fade, .014, 0)
      }
      return wave(fx, e, t, e.cart ? 3.88 : .94, color, .72)
    }
    case 'shield':
      return wave(fx, e, t, e.cart ? 5.4 : 1.67, ICE)
    case 'stun':
      star(ink, x, 2.4, z, .42*fade, LEMON, fade, -t, 5)
      return spray(ink, e, 2.31, t, 5, 1, .35, GOLD)
    case 'trap':
      wave(fx, e, t, 1.28, FIRE)
      return spray(ink, e, .2, t, 7, .97, .51, GOLD)
    case 'craft':
      wave(fx, e, t, e.cart ? 3.37 : 1.37, GOLD)
      return spray(ink, e, e.cart ? 2.52 : 1, t, 15, e.cart ? 3.85 : 1.68, 1.19, GOLD)
    case 'respawn': case 'ko': {
      const up = kind === 'respawn', tint = up ? ICE : 0xc38aff
      wave(fx, e, t, 1.52, tint)
      for (let i = 0; i < 9; i++) {
        const a = e.seed + i*TAU/9 + t*1.25, r = up ? 1.28-t*.67 : .4+t*.91
        const X = x+r*cos(a), Z = z+r*sin(a), h = .3+t*(2.7+.64*sin(i*4))
        star(ink, X, h, Z, .15*fade, i%2 ? WHITE : tint, fade, a)
        beam(light, X, h, Z, X, Math.max(FLOOR, h-.96), Z, .17, tint, fade, .035, 0)
      }
      break
    }
    case 'ping':
      wave(fx, e, t, 2.3, color)
      if (t > .24) wave(fx, e, (t-.24)/.76, 1.54, WHITE)
      ring(ink, x, FLOOR, z, .43, .08, color, clamp(3*fade))
      break
    case 'start': case 'checkpoint': case 'win': case 'lose': {
      const win = kind === 'win', tint = kind === 'lose' ? 0xb798ee : color
      wave(fx, e, t, win ? 6.4 : 4.4, tint)
      for (let i = 0; i < (win ? 32 : 16); i++) {
        const q = 1.35*t - .1*(i%4)
        if (q < 0 || q >= 1) continue
        const a = e.seed + i*2.39996, d = 1.93 + ease(q)*(win ? 3.49 : 1.73)
        const y = .38 + (win ? 4.8 : 2.83)*4*q*(1-q)*(.81+.19*cos(i*3))
        const X = x+d*cos(a), Z = z+d*sin(a), f = clamp(4-4*q)
        star(ink, X, y, Z, .19*f, i%2 ? tint : LEMON, f, a+q*4)
        halo(light, X, y, Z, .39, tint, .61*f)
      }
    }
  }
}

export class Effects {
  constructor(scene) {
    this.root = new THREE.Group()
    this.root.name = 'Effects'
    scene.add(this.root)
    this.body = new Layer(this.root, 'Projectiles and coins', 12288, 0)
    this.ink = new Layer(this.root, 'Ribbons and particles', 24576, 1, THREE.NormalBlending)
    this.light = new Layer(this.root, 'Glints', 12288, 2, THREE.AdditiveBlending)
    this.layers = [this.body, this.ink, this.light]
    this.events = []
  }

  trigger(event, state) {
    const { kind, source, target, value = 0 } = event
    if (!Object.hasOwn(duration, kind)) return
    let { x, z } = event
    const p = state.players?.[source]
    const cart = target === -1 || source === -1 || kind === 'repair' ||
      (kind === 'craft' && !value) || (kind === 'shield' && p?.role === 'warden') ||
      (kind === 'dash' && state.cart?.boost > 0 && Math.hypot(x-state.cart.x, z-state.cart.z) < 1)
    const actor = cart ? state.cart : p
    const impulse = kind === 'dash' && !cart && Math.hypot(p?.kx, p?.kz) > 1
    const angle = impulse ? Math.atan2(p.kz, p.kx) : Math.atan2(actor?.az || 0, actor?.ax ?? 1)
    if (kind === 'hit') {
      // Place the flash at the near surface of the victim, outside its opaque mesh.
      const from = p ? Math.atan2(p.z-z, p.x-x) : angle+PI
      const reach = target === -1 ? 2.32 : .42
      x += cos(from)*reach
      z += sin(from)*reach + .27
    }
    if (this.events.length >= 80) this.events.shift()
    this.events.push({
      kind, x, z, target, value, cart, angle, age: 0, role: p?.role,
      seed: ((event.id || 0) * 2.39996) % TAU,
      range: ROLES[source]?.projectile ? 3 : ROLES[source]?.range ?? 3,
      color: teamColor(kind === 'win' ? state.winner : p?.team),
    })
  }

  update(dtSeconds, state, timeSeconds) {
    for (const layer of this.layers) layer.reset()
    const { players = [], shots = [], traps = [] } = state
    const time = timeSeconds ?? state.elapsed ?? 0
    for (const m of traps) mine(this, m, time)
    for (const shot of shots) projectile(this, shot, players[shot.owner], time)
    if (state.cart) status(this, state.cart, true, time)
    for (const p of players) status(this, p, false, time)
    let live = 0
    for (const e of this.events) {
      e.age += dtSeconds
      if (e.age >= duration[e.kind]) continue
      animate(this, e, state)
      this.events[live++] = e
    }
    this.events.length = live
    for (const layer of this.layers) layer.flush()
  }

  clear() {
    this.events.length = 0
    for (const layer of this.layers) {
      layer.reset()
      layer.flush()
    }
  }

  dispose() {
    this.clear()
    this.root.removeFromParent()
    for (const layer of this.layers) layer.dispose()
  }
}
