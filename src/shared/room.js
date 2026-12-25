import { createGame, stepGame } from './sim.js'
import { controls, nickname, validSlot, snapshot } from './protocol.js'

export const TICK = 1/30
export const MAX_PLAYERS = 10
export const idle = () => controls()

// The owner of a room runs this code inside a Web Worker or the dedicated Node process.
// Clients can ask for actions and slots. Only the room can change the simulated world.
export class Room {
  constructor(code, send, solo=false) {
    this.code = code
    this.send = send
    this.solo = solo
    this.members = new Map()
    this.reservations = new Map()
    this.game = null
    this.round = 0
    this.paused = false
    this.ticks = 0
    this.host = null
    this.accumulator = 0
  }

  broadcast(msg) { this.send(null, msg) }
  info() {
    return { t:'roster', code:this.code, host:this.host, round:this.round,
      status:this.game?.phase ?? 'lobby',
      members:[...this.members].map(([id, m]) => ({id,slot:m.slot,name:m.name})) }
  }

  attach(id, input) {
    if (this.members.has(id)) return false
    const reject = message => { this.send(id, {t:'error', message}); return false }
    if (this.members.size >= MAX_PLAYERS) return reject('Все десять мест заняты')
    const token = typeof input.token === 'string' && /^[a-z0-9-]{16,48}$/i.test(input.token) ? input.token : null
    const available = slot => validSlot(slot) && ![...this.members.values()].some(m=>m.slot === slot)
    let slot = this.reservations.get(token)
    if (!available(slot)) slot = input.slot
    if (!available(slot)) {
      const elves = [...this.members.values()].filter(m=>m.slot<5).length
      const best = elves < this.members.size / 2 ? 0 : 5
      slot = Array.from({length:10}, (_,i)=>(best+i)%10).find(available)
    }
    this.members.set(id, {slot, name:nickname(input.name), token, keys:idle(), last:0, lastPing:-100})
    if (this.host == null) this.host = id
    this.send(id,{t:'hello',id})
    this.broadcast(this.info())
    if (this.game) this.send(id, snapshot(this.game))
    return true
  }

  drop(id) {
    const m = this.members.get(id)
    if (!m) return
    this.members.delete(id)
    if (m.token) this.reservations.set(m.token, m.slot)
    if (this.reservations.size>20) this.reservations.delete(this.reservations.keys().next().value)
    if (this.host===id) this.host = this.members.keys().next().value ?? null
    this.broadcast(this.info())
  }

  receive(id, msg) {
    const m = this.members.get(id)
    if (!m || !msg) return
    const host = this.host===id
    switch(msg.t) {
      case 'slot':
        if (this.game || !validSlot(msg.slot) || m.slot===msg.slot) return
        if ([...this.members.values()].some(other=>other.slot===msg.slot))
          return this.send(id,{t:'notice', message:'Этот герой уже занят'})
        m.slot = msg.slot
        this.broadcast(this.info())
        break
      case 'start':
        if (!host || this.game) return
        this.round++
        this.game = createGame(Math.floor(Math.random()*0x7ffffffe)+1)
        this.paused=false
        this.ticks=0
        for (const player of this.members.values()) {
          player.keys=idle()
          player.lastPing=-100
          player.last=0
        }
        this.broadcast(this.info())
        this.broadcast(snapshot(this.game))
        break
      case 'again':
        if (!host || this.game?.phase!=='end') return
        this.game=null
        this.broadcast(this.info())
        break
      case 'pause':
        if (this.solo && host) this.paused = msg.on === true
        break
      case 'input': {
        if (!this.game || this.game.phase==='end') return
        m.last=this.ticks
        const keys=controls(msg)
        // One-shot commands must survive an additional input arriving during the same tick.
        keys.craft ||= m.keys.craft
        keys.q ||= m.keys.q
        keys.dash ||= m.keys.dash
        keys.fire ||= m.fireEdge
        m.fireEdge=keys.fire
        m.keys=keys
        break
      }
      case 'mark': {
        if (!this.game || this.ticks - m.lastPing < 45) return
        const {x,z}=msg
        if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x)>65 || Math.abs(z)>23) return
        m.lastPing=this.ticks
        for (const [peer, other] of this.members) {
          if ((m.slot<5)===(other.slot<5)) this.send(peer,{t:'mark',x,z,slot:m.slot})
        }
        break
      }
      case 'ping':
        if (Number.isFinite(msg.time)) this.send(id, {t:'pong', time:msg.time})
        break
    }
  }

  advance(dt) {
    if (!this.game || this.paused || this.game.phase==='end' || !this.members.size) return
    this.accumulator += Math.min(Math.max(dt,0),0.5)
    while(this.accumulator>=TICK && this.game.phase!=='end') {
      this.accumulator-=TICK
      this.ticks++
      const inputs={}
      for(const m of this.members.values()) {
        if (this.ticks-m.last > 15) m.keys=idle()
        inputs[m.slot]=m.keys
      }
      stepGame(this.game,inputs,TICK)
      for(const m of this.members.values()) {
        m.keys.craft=0
        m.keys.dash=m.keys.q=false
        m.fireEdge=false
      }
      if (this.ticks%2===0 || this.game.phase==='end') this.broadcast(snapshot(this.game))
    }
  }
}
