import { Room } from './shared/room.js'
let room, last=performance.now()
onmessage = ({data:{type,id,msg}})=>{
  if (type==='init') {
    room=new Room(msg.code, (peer,data)=>postMessage({peer,data}),msg.solo)
    room.attach(id,msg)
  } else if(type==='join') room.attach(id,msg)
  else if(type==='drop') room.drop(id)
  else if(type==='message') room.receive(id,msg)
}
setInterval(()=>{
  const now=performance.now()
  room?.advance((now-last)/1000)
  last=now
},15)
