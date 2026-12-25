import { createCode, validCode, validSlot, nickname, VERSION, expand } from './shared/protocol.js'

const prefix='corovni-v'+VERSION+'-'
const token = Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
export const service = location.hostname.endsWith('.github.io') ? Promise.resolve('peer') :
  fetch('/api/status', {signal:AbortSignal.timeout(3000)}).then(r=>r.json())
    .then(r=>r.service==='corovni'?'server':'peer').catch(()=>'peer')

function toPeer(link,data) {
  if (!link?.open) return
  if (data.t==='frame' && data.phase!=='end' && link.dataChannel?.bufferedAmount>65536) return
  link.send(data)
}

export class Session {
  constructor(onPacket,onFail) {
    this.onPacket=onPacket
    this.onFail=onFail
    this.links=new Map()
    this.closed=false
    this.localId='owner'
  }
  receive(msg) {
    if (this.closed || !msg) return
    if (msg.t==='error') return this.fail(msg.message)
    if (msg.t==='hello') {
      clearTimeout(this.deadline)
      this.id=msg.id
      this.cron=setInterval(()=>this.send({t:'ping',time:performance.now()}),3000)
    }
    if (msg.t==='pong') {
      this.ping=Math.max(0,Math.round(performance.now()-msg.time))
      return
    }
    if (msg.t==='roster') {
      if (this.mode!=='solo' && !validCode(msg.code)) return this.fail('Некорректный код комнаты')
      if(!Array.isArray(msg.members) || msg.members.length>10 ||
        !msg.members.every(m=>m && validSlot(m.slot)) || !msg.members.some(m=>m.id===this.id))
        return this.fail('Не удалось получить список игроков')
      for(const member of msg.members) member.name=nickname(member.name)
      this.roster=msg
      this.slot=msg.members.find(m=>m.id===this.id)?.slot
      this.isHost=msg.host===this.id
    }
    this.onPacket(msg.t==='frame'?expand(msg):msg)
  }
  fail(reason) {
    if (this.closed) return
    this.close()
    this.onFail(reason)
  }
  close() {
    this.closed=true
    clearTimeout(this.deadline)
    clearInterval(this.cron)
    clearTimeout(this.reconnect)
    this.worker?.terminate()
    this.socket?.close()
    this.peer?.destroy()
    this.links.clear()
  }
  send(msg) {
    if (this.closed) return
    if (this.worker) this.worker.postMessage({type:'message',id:this.localId,msg})
    else if (this.socket?.readyState===1) this.socket.send(JSON.stringify(msg))
    else toPeer(this.uplink,msg)
  }
  local(join) {
    const worker=this.worker=new Worker(new URL('./room-worker.js',import.meta.url),{type:'module'})
    worker.onmessage=({data:{peer,data}})=>{
      if (peer===null || peer===this.localId) this.receive(data)
      if (peer===null) this.links.forEach(link=>toPeer(link,data))
      else if (peer!==this.localId) toPeer(this.links.get(peer),data)
    }
    worker.onerror=()=>this.fail('Не удалось запустить матч. Обнови страницу')
    worker.postMessage({type:'init',id:this.localId,msg:join})
  }
  async open({name,slot,code,solo,transport}) {
    this.mode=solo?'solo':transport || await service
    if (this.closed) return
    const join={t:'join', name,slot,solo,make:!code,code,version:VERSION,token}
    this.deadline=setTimeout(()=>this.fail('Не удалось связаться с комнатой. Проверь код и сеть'),17000)
    if (solo) return this.local(join)
    if (this.mode==='server') {
      const ws=this.socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/game')
      ws.onopen=()=>ws.send(JSON.stringify(join))
      ws.onmessage=({data})=>this.receive(JSON.parse(data))
      ws.onclose=()=>this.fail('Соединение с сервером потеряно')
      return
    }
    const {Peer}=await import('peerjs')
    if (this.closed) return
    if (!code) join.code=createCode()
    if (!validCode(join.code)) return this.fail('В коде должно быть шесть знаков')
    const options={debug:0}
    const peer=this.peer=code?new Peer(options):new Peer(prefix+join.code,options)
    let connected=false
    peer.on('error', e=>{
      if (e.type==='peer-unavailable') this.fail('Комната не найдена. Проверь код или попроси новую ссылку')
      else if (!connected) this.fail('Сервис соединений недоступен. Проверь сеть или сыграй с ботами')
    })
    peer.on('disconnected',()=>{
      if (!this.closed) this.reconnect=setTimeout(()=>{if(!peer.destroyed && peer.disconnected) peer.reconnect()},1800)
    })
    peer.on('open',()=>{
      if (connected || this.closed) return
      connected=true
      if (code) {
        const link=this.uplink=peer.connect(prefix+code,{serialization:'json',reliable:true})
        link.on('open',()=>toPeer(link,join))
        link.on('data',data=>this.receive(data))
        link.on('close',()=>this.fail('Связь с ведущим прервалась'))
        link.on('error',()=>this.fail('Не удалось подключиться к ведущему'))
      } else this.local(join)
    })
    peer.on('connection', link=>{
      if (code || this.links.size>=12 || this.links.has(link.peer)) return link.close()
      const id=link.peer
      let joined=false,rate=0, stamp=performance.now()
      this.links.set(id,link)
      const timeout=setTimeout(()=>{if(!joined) link.close()},9000)
      link.on('data',msg=>{
        if (performance.now()-stamp>1000) {rate=0; stamp=performance.now()}
        if (!msg || ++rate>120 || JSON.stringify(msg).length>2048) return link.close()
        if (joined) this.worker?.postMessage({type:'message',id,msg})
        else if (msg.t==='join' && msg.version===VERSION && msg.code===join.code) {
          this.worker?.postMessage({type:'join',id,msg})
          joined=true
        }
      })
      link.on('error',()=>link.close())
      link.on('close',()=>{
        clearTimeout(timeout)
        this.links.delete(id)
        this.worker?.postMessage({type:'drop',id})
      })
    })
  }
}
