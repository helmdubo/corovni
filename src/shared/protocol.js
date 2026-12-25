// Only these fields cross the wire. Keep AI plans, RNG and private room data local.
import { ROLES } from './sim-roles.js'

export const VERSION = 1
export const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const validCode = code => typeof code === 'string' && /^[A-HJ-NP-Z2-9]{6}$/.test(code)
export function createCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), b => ALPHABET[b & 31]).join('')
}

export function nickname(name) {
  if (typeof name !== 'string') return 'Странник'
  return name.normalize().replace(/[^\p{L}\p{N}_ .–-]/gu, '').trim().slice(0, 16) || 'Странник'
}

export const validSlot = slot => Number.isInteger(slot) && slot >= 0 && slot < 10
const axis = x => Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0
export function controls(cmd = {}) {
  return {
    x:axis(cmd.x), z:axis(cmd.z), ax:axis(cmd.ax), az:axis(cmd.az),
    fire:cmd.fire === true, use:cmd.use === true, dash:cmd.dash === true,
    q:cmd.q === true, craft:[1,2,3].includes(cmd.craft) ? cmd.craft : 0
  }
}

const pKeys = 'x z vx vz ax az hp maxHp dead carry cd dashCd attack stun shield action progress resource upgrades kills score haste slow deaths'.split(' ')
const eKeys = 'id kind x z source target value text time'.split(' ')
const round = n => typeof n === 'number' ? Math.round(n * 1000) / 1000 : n
const pack = (obj, keys) => keys.map(k => round(obj[k]))
function unpack(values, keys) {
  const o = {}
  for (let i=0; i<keys.length; i++) if(values[i] != null) o[keys[i]] = values[i]
  return o
}
const compact = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, round(v)]))
export function snapshot(s) {
  return {
    t:'frame', elapsed:round(s.elapsed), phase:s.phase, left:round(s.left), winner:s.winner, stolen:s.stolen,
    cart:compact(s.cart), players:s.players.map(p=>pack(p,pKeys)), loot:s.loot.map(compact),
    shots:s.shots.map(compact), traps:s.traps.map(compact), events:s.events.map(e=>pack(e,eKeys))
  }
}
export function expand(packet) {
  return {
    ...packet,
    players:packet.players.map((p,id)=>({id,role:ROLES[id].id,team:id<5?'elf':'dwarf', ...unpack(p,pKeys)})),
    events:packet.events.map(e=>unpack(e,eKeys))
  }
}
