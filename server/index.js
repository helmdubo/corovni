import {createServer} from 'node:http'
import {createReadStream} from 'node:fs'
import {stat} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {extname, relative, resolve, isAbsolute} from 'node:path'
import {randomUUID} from 'node:crypto'
import {WebSocketServer, WebSocket} from 'ws'
import {Room} from '../src/shared/room.js'
import {VERSION, createCode, validCode} from '../src/shared/protocol.js'

const dev = process.argv.includes('--dev')
const root = fileURLToPath(new URL('../dist/',import.meta.url))
const port = Number(process.env.PORT || 4173)
const host = process.env.HOST || (dev ? '127.0.0.1' : '0.0.0.0')
const mime = {
  '.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript',
  '.woff2':'font/woff2','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml',
  '.json':'application/json','.webmanifest':'application/manifest+json'
}
const rooms=new Map()
const sessions=new Map()
let vite
const server=createServer(async (req,res)=>{
  if (req.url === '/api/status') {
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
    res.end(JSON.stringify({service:'corovni',version:VERSION,online:[...sessions.values()].filter(u=>u.room).length}))
    return
  }
  if (dev) return vite.middlewares(req,res)
  try {
    if (!['HEAD','GET'].includes(req.method)) throw Error()
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    const file=resolve(root, path==='/'?'index.html':'.'+path)
    const rel=relative(root,file)
    const type=mime[extname(file)]
    if (rel.startsWith('..') || isAbsolute(rel) || !type) throw Error()
    const info=await stat(file)
    if (!info.isFile()) throw Error()
    res.writeHead(200,{
      'Content-Type':type, 'Content-Length':info.size, 'X-Content-Type-Options':'nosniff',
      'Cache-Control':path.startsWith('/assets/')?'public,max-age=31536000,immutable':'no-cache'
    })
    if (req.method==='HEAD') return res.end()
    createReadStream(file).on('error',()=>res.destroy()).pipe(res)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
})
const wss = new WebSocketServer({noServer:true, maxPayload:2048, perMessageDeflate:false})
server.on('upgrade',(req,socket,head)=>{
  if (req.url!=='/game') {
    if (!dev) socket.destroy()
    return
  }
  try {
    if (req.headers.origin && new URL(req.headers.origin).host!==req.headers.host) throw Error()
    if (sessions.size>=500) throw Error()
  } catch { return socket.destroy() }
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws))
})

function send(id,text,droppable) {
  const ws=sessions.get(id)?.ws
  if (ws && ws.readyState===WebSocket.OPEN && (!droppable || ws.bufferedAmount<65536)) ws.send(text)
}

function createRoom(){
  let code
  do { code=createCode() } while (rooms.has(code))
  const room=new Room(code,(id,message)=>{
    const text=JSON.stringify(message)
    const droppable = message.t==='frame' && message.phase!=='end'
    if (id!=null) send(id,text,droppable)
    else for (const peer of room.members.keys()) send(peer,text,droppable)
  })
  rooms.set(code,room)
  return room
}

wss.on('connection', ws=>{
  const id=randomUUID()
  const client={ ws, alive:true, room:null, messages:0 }
  sessions.set(id,client)
  const reject = message => { send(id,JSON.stringify({t:'error',message}));ws.close(1008) }
  ws.on('error',()=>ws.terminate())
  ws.on('pong',()=>client.alive=true)
  ws.on('message',(data,binary)=>{
    if (binary || ++client.messages>120) return ws.close(1008)
    let msg
    try { msg=JSON.parse(data) } catch { return ws.close(1008) }
    if (!msg || typeof msg.t!=='string') return
    if (client.room) return client.room.receive(id,msg)
    if (msg.t!=='join' || msg.version!==VERSION) return reject('Обнови страницу игры')
    let room
    if (msg.make===true) {
      if (rooms.size>=100) return reject('Сервер занят. Загляни чуть позже')
      room=createRoom()
    } else {
      if (validCode(msg.code)) room=rooms.get(msg.code)
      if (!room) return reject('Комната не найдена. Проверь код')
    }
    if (room.attach(id,msg)) client.room=room
    else ws.close(1008)
  })
  ws.on('close',()=>{
    sessions.delete(id)
    const room=client.room
    if (!room) return
    room.drop(id)
    if (!room.members.size) room.empty=Date.now()
  })
})

let last=performance.now()
setInterval(()=>{
  const now=performance.now()
  for(const room of rooms.values()) room.advance((now-last)/1000)
  last=now
}, 15)
setInterval(()=>{
  for (const client of sessions.values()) client.messages=0
  for (const [code,room] of rooms)
    if(!room.members.size && Date.now()-room.empty>45000) rooms.delete(code)
},1000)
setInterval(()=>{
  for (const client of sessions.values()) {
    if (!client.alive || !client.room) client.ws.terminate()
    else { client.alive=false; client.ws.ping() }
  }
},15000)

if (dev) {
  const {createServer:createVite}=await import('vite')
  vite=await createVite({server:{middlewareMode:true,hmr:{server}}})
}
server.listen(port,host,()=>console.log('КОРОВАНЫ • http://localhost:'+port+' • '+(dev?'dev':'server')))
