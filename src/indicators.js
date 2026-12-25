import { CAMPS,END,START,roadZ,OBSTACLES,XMAX,ZMAX } from './shared/map.js'
import { ROLES } from './shared/sim-roles.js'
import { clamp } from './ui.js'
const GOLD='#ffe16a', ELF='#32f6bd', DWARF='#ff6246', INK='#0c1820'
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const TAU=2*Math.PI

function box(ctx,x,y,w,h,r,fill) {
  ctx.beginPath()
  ctx.roundRect(x,y,w,h,r)
  ctx.fillStyle=fill
  ctx.fill()
}
function dot(ctx,x,y,r,color) {
  ctx.beginPath()
  ctx.arc(x,y,r,0,TAU)
  ctx.fillStyle=color
  ctx.fill()
}
function label(c,text,x,y,size,color='white',stroke=3) {
  c.font='800 '+size+'px "Nunito Sans",sans-serif'
  c.fillStyle=color
  c.textAlign='center'
  c.lineWidth=stroke
  c.strokeStyle='#101217ee'
  if (stroke) c.strokeText(text,x,y)
  c.fillText(text,x,y)
}
function closest(p,list) {
  return list.reduce((best,o)=>distance(p,o)<distance(p,best)?o:best)
}
const col=x=>x<5?ELF:DWARF

// The minimap preserves world aspect and positions so a click is a real team ping.
const mapX=x=>((x+XMAX)/(XMAX*2))*300
const mapZ=z=>((z+ZMAX)/(ZMAX*2))*106
export function mapPoint(canvas,e){
  const r=canvas.getBoundingClientRect()
  return {x:((e.clientX-r.left)/r.width*2-1)*XMAX,z:((e.clientY-r.top)/r.height*2-1)*ZMAX}
}
function terrain(){
  const stamp=document.createElement('canvas')
  stamp.width=600
  stamp.height=212
  const c=stamp.getContext('2d')
  c.scale(2,2)
  c.fillStyle='#12342d'
  c.fillRect(0,0,300,106)
  for(let i=0;i<130;i++){
    const x=(i*47.6)%305
    dot(c,x,(i*87.5)%106,2+i%8,i%2?'#1c4636':'#1a3f32')
  }
  c.fillStyle='#297083'
  c.fillRect(mapX(10),0,10,106)
  c.lineCap='round'
  c.beginPath()
  for(let x=START;x<=END;x++)c.lineTo(mapX(x),mapZ(roadZ(x)))
  c.lineWidth=13
  c.strokeStyle='#957452'
  c.stroke()
  c.lineWidth=8
  c.strokeStyle='#d7b47b'
  c.stroke()
  for(const a of OBSTACLES) dot(c,mapX(a.x),mapZ(a.z),a.r*1.65,'#808569')
  for(const x of [START,-18,18,END]){
    dot(c,mapX(x),mapZ(roadZ(x)),4,'#383321')
    dot(c,mapX(x),mapZ(roadZ(x)),2,'#fff2c8')
  }
  return stamp
}
export class Indicators {
  constructor(front,map,stage,session) {
    this.stage=stage
    this.session=session
    this.slot=session.slot
    this.canvas=front
    this.c=front.getContext('2d')
    this.map=map.getContext('2d')
    this.terrain=terrain()
    this.numbers=[]
    this.pings=[]
    this.resize()
  }
  resize() {
    const d=Math.min(devicePixelRatio,1.5)
    this.w=innerWidth
    this.h=innerHeight
    this.canvas.width=innerWidth*d
    this.canvas.height=innerHeight*d
    this.c.scale(d,d)
    this.c.lineJoin='round'
  }
  mark(data) { this.pings.push({...data,life:4}) }
  event(e) {
    if (e.value && ['hit','heal','repair'].includes(e.kind)) {
      const friendly=e.kind!=='hit'
      const mine=e.source===this.slot || e.target===this.slot
      if (!mine && e.target!==-1 && e.kind!=='repair') return
      this.numbers.push({...e,life:.82,dx:Math.random()*40-20, text:(friendly?'+':'−')+Math.round(e.value),
        color:friendly?'#83ffa6':e.target===this.slot?'#ff905f':'#fff1a2'})
    }
  }
  pointer(point,title,color,force=false) {
    const w=this.w,h=this.h
    const pos=this.stage.project(point,1)
    const d=this.c
    const on=!pos.behind && pos.x>w*.09 && pos.x<w*.91 && pos.y>h*.17 && pos.y<h*.82
    if (on && !force) return
    let dx=pos.x-w/2,dy=pos.y-h/2
    if (pos.behind) {dx*=-1;dy*=-1}
    const fraction=on?1:Math.min((w*.5-60)/(Math.abs(dx)||1),h*.295/(Math.abs(dy)||1))
    const x=Math.round(w*.5+dx*fraction),y=Math.round(h*.5+dy*fraction)
    if(!on){
      d.save()
      d.translate(x,y)
      d.rotate(Math.atan2(dy,dx))
      d.beginPath()
      d.moveTo(20,0);d.lineTo(0,-10);d.lineTo(4,0);d.lineTo(0,10);d.closePath()
      d.lineWidth=3;d.strokeStyle='#44230c';d.stroke()
      d.fillStyle=color;d.fill()
      d.restore()
    }
    label(d,title,x,y+(on?-20:25),14,color)
  }

  draw(dt,time,s) {
    const d=this.c, stage=this.stage, slot=this.slot,me=s.players[slot]
    const small=this.w<850||this.h<600
    d.clearRect(0,0,this.w,this.h)
    const occupied=[]
    // Move the bars of tightly packed fighters apart while keeping the local one fixed.
    for (const i of [slot,...s.players.map(p=>p.id).filter(id=>id!==slot).sort((a,b)=>s.players[b].z-s.players[a].z)]) {
      const p=s.players[i]
      if (p.dead) continue
      const self=slot===i
      const point=stage.project(stage.heroes[i].position,p.id<5?2.52:2.25)
      let x=Math.round(point.x), y=Math.round(point.y)
      if(point.behind || x<0||x>this.w||y<0||y>this.h) continue
      const human=this.session.roster.members.find(m=>m.slot===i)
      const w=self?74:small?36:52, color=col(i)
      const text=self?'ТЫ':human?.name || (small?'':ROLES[i].name)
      const offset=self?6:0
      for(let j=0;j<5 && occupied.some(b=>Math.abs(x-b.x)<(b.w+w)*.62 && Math.abs(y-b.y)<20);j++) y-=21
      occupied.push({x,y,w})
      box(d,x-w/2-2,y-2,w+4,self?11:9,4,self?'#f7ce65':'#111a20e8')
      box(d,x-w/2,y,w,self?7:5,2,'#211d24')
      if (p.hp>0) box(d,x-w/2,y,w*p.hp/p.maxHp,self?7:5,2,color)
      if(text) label(d,text,x,y-5,small?10:self?14:12,self?GOLD:i<5?'#b6fff1':'#ffdbbd')
      if(self) {
        d.fillStyle=GOLD; d.strokeStyle='#553318'; d.lineWidth=1.5
        d.beginPath();d.moveTo(x-5,y+9+offset);d.lineTo(x+5,y+9+offset);d.lineTo(x,y+15+offset);d.closePath();d.fill();d.stroke()
      }
      if(p.carry) label(d,'СУНДУК',x,y-22,12,GOLD)
      if(p.progress) box(d,x-w/2,y+9,w*p.progress,4,2,GOLD)
    }
    const cart=s.cart
    const dest=me.carry?closest(me,CAMPS):cart
    const meters=Math.round(distance(me,dest))
    if(me.carry) this.pointer(dest,'Лагерь · '+meters+' м',GOLD,true)
    else if(!me.dead) this.pointer(cart,'Груз · '+meters+' м',GOLD)
    for(const pile of s.loot) this.pointer(pile,'Сундук · '+Math.ceil(pile.time),GOLD,true)
    for(let i=this.numbers.length-1;i>=0;i--) {
      const f=this.numbers[i]
      f.life-=dt
      if(f.life<=0){this.numbers.splice(i,1);continue}
      const loc=stage.project(f,(f.target===-1||f.kind==='repair'?3.8:2.7)+(.82-f.life)*2)
      if (loc.behind) continue
      d.globalAlpha=clamp(f.life*4)
      label(d,f.text,loc.x+f.dx,loc.y-12,Math.round(16+6*f.life),f.color)
    }
    d.globalAlpha=1
    for(const flag of this.pings){
      flag.life-=dt
      this.pointer(flag,'◆ Сюда!',col(flag.slot),true)
    }
    this.pings=this.pings.filter(m=>m.life>0)
    this.drawMap(time,s)
  }
  drawMap(time,s){
    const c=this.map
    c.setTransform(2,0,0,2,0,0)
    c.drawImage(this.terrain,0,0,300,106)
    for(const camp of CAMPS){
      const x=mapX(camp.x),z=mapZ(camp.z)
      c.fillStyle='#ff7651';c.strokeStyle='#490f13';c.lineWidth=2
      c.beginPath();c.moveTo(x,z-7);c.lineTo(x+7,z+5);c.lineTo(x-7,z+5);c.closePath();c.fill();c.stroke()
    }
    const {cart,players}=s,me=players[this.slot]
    if(me.carry){
      const dst=closest(me,CAMPS)
      c.setLineDash([4,2]);c.strokeStyle=GOLD;c.lineWidth=2;c.beginPath()
      c.moveTo(mapX(me.x),mapZ(me.z));c.lineTo(mapX(dst.x),mapZ(dst.z));c.stroke();c.setLineDash([])
    }
    box(c,mapX(cart.x)-7,mapZ(cart.z)-5,14,10,2,'#3c200d')
    box(c,mapX(cart.x)-5,mapZ(cart.z)-3,10,6,1,GOLD)
    for (const p of [...players,me]){
      if (p.dead) continue
      const self=p===me
      const x=mapX(p.x),y=mapZ(p.z)
      dot(c,x,y,self?6:4,p.carry?GOLD:INK)
      dot(c,x,y,self?4:2.8,self?'white':col(p.id))
    }
    for(const p of s.loot) dot(c,mapX(p.x),mapZ(p.z),4,GOLD)
    for(const m of this.pings){
      c.strokeStyle=GOLD;c.lineWidth=2;c.beginPath();c.arc(mapX(m.x),mapZ(m.z),5+(time*16)%12,0,TAU);c.stroke()
    }
  }
}
