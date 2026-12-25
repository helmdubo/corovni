import * as T from 'three'
import { createCharacter,createChest,createWagon } from './models.js'
import { createWorld } from './world.js'
import { Effects } from './fx.js'
import { ROLES } from '../shared/sim-roles.js'
import { CAMPS,START,roadZ } from '../shared/map.js'
import { clamp } from '../ui.js'

const TAU=Math.PI*2
const approach=(a,b,k)=>a+(b-a)*k
const angle=(a,b,k)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*k
function circle(radius,width,color,segments=64,arc=TAU) {
  const mesh=new T.Mesh(new T.RingGeometry(radius-width,radius,segments,1,0,arc),
    new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}))
  mesh.rotation.x=-Math.PI/2
  mesh.position.y=.085
  return mesh
}
function contactMap(){
  const pixels=new Uint8Array(64*64*4)
  for(let i=0;i<4096;i++){
    const d=Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32
    pixels[4*i+3]=Math.round(135*Math.pow(clamp(1-d*d),1.7))
  }
  const t=new T.DataTexture(pixels,64,64)
  t.magFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}
function aura(color,radius,thickness=.09) {
  const group=new T.Group()
  const rim=circle(radius,thickness,color)
  const fill=circle(radius-thickness,radius-thickness,color)
  fill.material.opacity=.095
  group.add(rim,fill)
  return group
}

export class Stage {
  constructor(root,slot,quality) {
    this.slot=slot
    this.canvas=document.createElement('canvas')
    this.canvas.className='world'
    root.prepend(this.canvas)
    this.renderer=new T.WebGLRenderer({canvas:this.canvas,antialias:true,powerPreference:'high-performance'})
    const r=this.renderer
    r.shadowMap.type=T.PCFShadowMap
    const scene=this.scene=new T.Scene()
    scene.background=new T.Color(0x94d6f6)
    scene.fog=new T.Fog(0xb9dfec,25,68)
    this.camera=new T.PerspectiveCamera(44,1,.28,160)
    this.ray=new T.Raycaster()
    this.plane=new T.Plane(new T.Vector3(0,1,0))
    this.scratch=new T.Vector3()
    this.focus=new T.Vector3()
    const sun=this.sun=new T.DirectionalLight(0xffedc5,2.42)
    sun.castShadow=true
    Object.assign(sun.shadow.camera,{left:-21,right:21,top:21,bottom:-21,near:1,far:80})
    sun.shadow.bias=-.0002
    sun.shadow.normalBias=.027
    scene.add(sun,sun.target,new T.HemisphereLight(0xf5f8ff,0xb0c6a3,1.85))
    this.world=createWorld()
    this.cart=createWagon()
    this.fx=new Effects(scene)
    scene.add(this.world,this.cart)
    this.contact=contactMap()
    this.blobMaterial=new T.MeshBasicMaterial({map:this.contact,transparent:true,depthWrite:false})
    this.addShadow(this.cart,6.6,4.1,0)
    this.addShadow(this.cart,4.6,3.7,4.25)
    this.heroes=ROLES.map((role,i)=>{
      const body=createCharacter(role.id)
      this.addShadow(body,2.1,1.55)
      const me=slot===i
      const base=circle(me?1.01:.76,me?.108:.05,me?0xffde55:i<5?0x16ffd6:0xff4530)
      if(me) {
        base.renderOrder=2
        const trim=circle(.907,.035,0x462907)
        const spikes=new T.Mesh(new T.ConeGeometry(.21,.38,3),new T.MeshBasicMaterial({color:0xffe74a}))
        spikes.rotation.z=-Math.PI*.5
        spikes.position.set(1.18,.18,0)
        body.add(trim,spikes)
      }else base.material.opacity=.78
      body.add(base)
      scene.add(body)
      return body
    })
    this.gems=Array.from({length:7},()=>{
      const mesh=createChest()
      const halo=aura(0xffd336,1.03,.057)
      this.addShadow(mesh,1.8,1.6)
      scene.add(mesh,halo)
      return {mesh,halo}
    })
    this.harness=circle(7,.075,0x8fffd8)
    this.zone=aura(0xffb11f,3.72,.09)
    scene.add(this.harness,this.zone)
    this.camps=CAMPS.map(({x,z})=>{
      const ring=aura(0xff5032,2.7)
      ring.position.set(x,0,z)
      scene.add(ring)
      return ring
    })
    this.forge=aura(0x41eeb1,7,.058)
    this.forge.position.set(START,0,roadZ(START))
    scene.add(this.forge)
    this.hit=new Float32Array(11)
    this.shake=0
    this.first=true
    this.zoom=1
    this.targetZoom=1
    this.quality(quality)
  }

  quality(level) {
    this.level=level
    this.renderer.shadowMap.enabled=level>0
    const size=level===2?2048:1024
    this.sun.shadow.mapSize.set(size,size)
    this.sun.shadow.map?.dispose()
    this.sun.shadow.map=null
    this.resize()
  }

  resize(){
    const w=this.w=innerWidth, h=this.h=innerHeight
    this.camera.aspect=w/h
    this.camera.fov=w/h<1?55:44
    this.camera.updateProjectionMatrix()
    const maxPixels=[850000,1600000,3600000][this.level]
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt(maxPixels/(w*h)),2))
    this.renderer.setSize(w,h,false)
  }

  addShadow(parent,w,h,x=0){
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),this.blobMaterial)
    mesh.rotation.x=-Math.PI/2
    mesh.position.set(x,.074,0)
    parent.add(mesh)
  }

  trigger(event,s) {
    this.fx.trigger(event,s)
    if(event.kind==='hit') this.hit[event.target===-1?10:event.target]=1
    const me=s.players[this.slot]
    if(event.kind==='hit' && event.target===this.slot) this.shake=.14
    if(event.kind==='boom' && Math.hypot(event.x-me.x,event.z-me.z)<8) this.shake=.25
  }

  // The ground-plane intersection keeps cursor aim independent from screen size and zoom.
  ground(x,y,height=0) {
    this.ray.setFromCamera({x:x/this.w*2-1,y:1-y/this.h*2},this.camera)
    this.plane.constant=-height
    return this.ray.ray.intersectPlane(this.plane,new T.Vector3())
  }

  project(pos,height=0) {
    const v=this.scratch.set(pos.x,height,pos.z).project(this.camera)
    return {x:(1+v.x)*this.w*.5,y:(1-v.y)*this.h*.5,behind:v.z>1}
  }

  render(dt,time,s) {
    const p=s.players[this.slot],c=s.cart,me=this.heroes[this.slot]
    const smooth=this.first?1:1-Math.exp(-dt*21)
    for(let i=0;i<this.hit.length;i++) this.hit[i]=Math.max(0,this.hit[i]-dt*6.2)
    for(const unit of s.players) {
      const i=unit.id,model=this.heroes[i]
      const pos=model.position
      const f=this.first || Math.hypot(pos.x-unit.x,pos.z-unit.z)>4 ? 1 : smooth
      pos.x=approach(pos.x,unit.x,f)
      pos.z=approach(pos.z,unit.z,f)
      model.rotation.y=angle(model.rotation.y,-Math.atan2(unit.az,unit.ax),f)
      const attack=clamp(1-(ROLES[i].period-unit.attack)/.36)
      model.visible=!unit.dead || unit.dead>4.9
      model.userData.animate(time,{speed:clamp(Math.hypot(unit.vx,unit.vz)*.19),
        attack, dead:unit.dead>0, action:unit.progress,carrying:unit.carry,hit:this.hit[i],upgrades:unit.upgrades})
    }
    const cart=this.cart
    cart.position.x=approach(cart.position.x,c.x,smooth)
    cart.position.z=approach(cart.position.z,c.z,smooth)
    cart.rotation.y=angle(cart.rotation.y,-Math.atan2(c.az,c.ax),smooth)
    cart.userData.animate(time,{cargo:c.cargo, speed:c.speed, armor:c.hp/c.maxHp, upgrades:s.players[2].upgrades,shoes:s.players[0].upgrades[0],hit:this.hit[10],focus:me.position})
    this.harness.position.set(c.x,.015,c.z)
    this.harness.material.opacity=.6+.15*Math.sin(time*3)
    this.harness.visible=this.slot<2
    this.forge.visible=this.slot===2
    this.zone.position.copy(cart.position)
    this.zone.visible=!c.hp
    this.zone.children[0].material.opacity=.65+.33*Math.sin(time*9)
    this.camps.forEach(g=>g.children[0].material.opacity=p.carry?.82+.16*Math.cos(time*7):.5)
    this.gems.forEach(({mesh,halo},i)=>{
      const loot=s.loot[i]
      mesh.visible=halo.visible=!!loot
      if (!loot) return
      mesh.position.set(loot.x,.28+.14*Math.sin(time*4),loot.z)
      mesh.rotation.y=time*1.8
      halo.position.set(loot.x,0,loot.z)
    })
    const cam=this.camera, k=this.first?1:1-Math.exp(-dt*8)
    const center=this.focus
    const pos=me.position
    const atCart=clamp(1-Math.hypot(c.x-pos.x,c.z-pos.z)/28,0,.44)
    center.x=approach(center.x,p.dead?c.x:pos.x+clamp((c.x+1-pos.x)*atCart,-4,4),k)
    center.z=approach(center.z,p.dead?c.z:pos.z+clamp((c.z-pos.z)*atCart,-2,2),k)
    this.zoom=approach(this.zoom,this.targetZoom,k)
    const distance=this.zoom*(cam.aspect<1?1.12:1)
    cam.position.set(center.x+this.shake*(Math.random()-.5),16.9*distance,center.z+13.7*distance)
    cam.lookAt(center.x,.55+this.shake*(Math.random()-.5),center.z)
    this.shake*=Math.exp(-dt*13)
    this.sun.position.set(center.x-18,24,center.z+12)
    this.sun.target.position.set(center.x,0,center.z)
    this.world.userData.animate(time,cam,pos)
    this.fx.update(dt,s,time)
    this.renderer.render(this.scene,cam)
    this.first=false
  }

  dispose() {
    this.fx.dispose()
    const assets=new Set()
    this.scene.traverse(node=>{
      if(node.geometry) assets.add(node.geometry)
      if(node.material) assets.add(node.material)
    })
    for(const asset of assets) asset.dispose()
    this.contact.dispose()
    this.sun.shadow.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
