import { START, END, CAMPS, roadZ } from '../shared/map.js'
import { TAU, dice, mix } from './world-geometry.js'
import { elevation } from './world-terrain.js'

const pole=0x795039, oak=0x965635, beam=0x663729, trim=0xe29e3b
const gold=0xffcc59, cream=0xffe5af, red=0xbf3524, teal=0x0a8071
const stone=[0x9c9490,0x948c83,0x8b847b,0xb1a898]
const planks=[0x99572f,0xb9753a,0xac6033,0xbf7340]

function flag(b,x,y,z,scale,color,side=1) {
  const s=scale*side
  b.cone(x,y-3*scale,z,.06*scale,.05*scale,3.12*scale,pole,6)
  b.cone(x,y,z,.105*scale,0,.42*scale,gold,6)
  const a=[x,y,z], f=[x,y-.87*scale,z]
  const p=[x+.34*s,y-.062*scale,z+.081*scale,.053]
  const q=[p[0],y-.82*scale,p[2],.053]
  const u=[x+.85*s,y-.17*scale,z-.079*scale,.11]
  const v=[u[0],y-.75*scale,u[2],.11]
  b.quad(a,p,q,f,trim)
  b.quad(p,u,v,q,color,1.13,1.08,.8,.84)
  b.tri(u,[x+s*1.69,y-.28*scale,z+.12*scale,.22],v,color)
}

function lantern(tile,x,y,z,s=1) {
  const b=tile(x,z)
  b.cone(x,y,z,.13*s,.21*s,.09*s,beam,6)
  b.cone(x,y+.09*s,z,.24*s,.21*s,.076*s,trim,6)
  for(let i=0;i<4;i++){
    const a=i*TAU/4+.52
    b.cone(x+Math.cos(a)*.173*s,y+.14*s,z+Math.sin(a)*.173*s,.022*s,.026*s,.39*s,beam,4)
  }
  tile(x,z,'light').cone(x,y+.151*s,z,.175*s,.175*s,.38*s,0xffed8d,6)
  b.cone(x,y+.51*s,z,.28*s,.067*s,.24*s,0x356062,6)
  b.cone(x,y+.74*s,z,.075*s,.073*s,.14*s,trim,6)
}

function milestone(tile,x,count) {
  const z=roadZ(x), b=tile(x,z)
  // A matching pair of numbered stones for each supply checkpoint.
  for (const sign of [-1,1]) {
    const v=z+sign*4.68
    b.cone(x,-.09,v,.54,.43,.36,0x858882,6)
    b.cone(x,.25,v,.4,.296,1.16,0xe5d0a6,6)
    b.cone(x,1.35,v,.36,.352,.13,trim,6)
    b.cone(x,1.48,v,.33,.26,.18,teal,6)
    b.cone(x,1.66,v,.26,0,.41,gold,6)
    for (let n=0; n<count; n++) {
      const u=x+(n-(count-1)*.5)*.156
      b.box(u,.89,v+.312,.089,.59,.104,teal)
    }
  }
  for (let i=-5;i<=5;i++) {
    const v=z+i*.72, w=i%2===0?.18:.095
    b.quad([x-w,-.005,v],[x,-.005,v+.27],[x+w,-.005,v],[x,-.005,v-.27],0xffdc8c)
  }
}

function lamp(tile,x,z,s,dir) {
  const b=tile(x,z)
  b.cone(x,-.07,z,.213*s,.16*s,.31*s,0x938977,7)
  b.cone(x,.22*s,z,.12*s,.096*s,2.9*s,beam)
  for(const h of [.28,2.73,3.11]) b.cone(x,h*s,z,.142*s,.146*s,.101*s,trim,6)
  b.beam([x-dir*.24*s,2.97*s,z],[x+dir*.98*s,2.97*s,z],.135*s,.15*s,oak)
  b.beam([x,2.4*s,z],[x+dir*.47*s,2.95*s,z],.092*s,.092*s,beam)
  lantern(tile,x+.8*dir*s,2.10*s,z,s)
}

function fence(tile,x0,n,side) {
  const r=dice(8407+Math.round(x0*713))
  let prev
  for(let i=0;i<=n;i++) {
    const x=x0+2.26*i, z=roadZ(x)+side*(5.64+.38*Math.sin(x*.78))
    const b=tile(x,z)
    const h=r(.86,1.28)
    b.box(x,h*.5-.14,z,.21,h+.29,.21,b.pick(planks))
    b.box(x,h,z,.21,.035,.21,0xedbb7c)
    if(prev){
      const [u,v,t]=prev
      for(const o of [.19,.56]) {
        b.beam([x+.123,h-o,z+.09],[u-.123,t-o,v+.09],.122,.176,b.pick(planks))
        b.cone(x,h-o+.09,z+.12,.043,.043,.018,0x49302d,5)
      }
    }
    prev=[x,z,h]
  }
}

function barrel(b,x,z,size=1,y=-.05) {
  b.cone(x,y,z,.33*size,.374*size,.44*size,oak,9)
  b.cone(x,y+.44*size,z,.374*size,.33*size,.44*size,0xb36b36,9)
  b.cone(x,y+.88*size,z,.285*size,.285*size,.017*size,0xdf9b5b,9)
  for(const h of [.11,.68]) b.cone(x,y+h*size,z,.361*size,.361*size,.082*size,0x4c4951,9)
}

function tent(b,x,z,s) {
  const w=1.66, h=2.32
  b.shade(x,z,2.55,2.78,.82)
  for(const d of [-1,1]) {
    const v = x+w*d
    for(let j=0;j<5;j++){
      const a=z+s*(j*.58-1.46), end=a+s*.58
      const c=(j===0||j===4)?0x782723:(j===2?0xd45231:red)
      b.quad([v,.052,a],[x,h,a],[x,h,end],[v,.052,end],c,.65,1.1,1.1,.65)
    }
    const face=z+s*1.46
    b.tri([x,h,face],[v,.018,face],[x+d*1.07,.018,face],0xe57643)
    for(const k of [-1,1]) b.beam([v,0,z+k*1.5],[x-d*.26,h+.39,z+k*1.5],.166,.145,beam)
    b.beam([v,0,z-1.57],[v,0,z+1.57],.235,.32,pole)
    b.beam([v,.03,face],[x+d*.14,h-.16,face],.063,.085,gold)
  }
  b.tri([x-w,0,z-s*1.44],[x,h,z-s*1.44],[x+w,0,z-s*1.44],0x4b2125)
  b.beam([x,h,z-1.74],[x,h,z+1.74],.155,.145,oak)
  b.box(x,.023,z,2.72,.078,2.99,0x72342b)
}

function mine(b,x,z) {
  // Shored tunnel and the last sleepers of its narrow-gauge tramway.
  const y=elevation(x,z)-.9
  b.lump(x,y+1.27,z-1.7,4.86,3.87,2.73,0x6a6562,8)
  b.box(x,y+1.72,z+1.08,3.29,3.36,.21,0x32222b)
  for(const sign of [-1,1]) {
    const u=x+sign*1.73
    b.lump(x+sign*3.17,y+.64,z,1.42,2.25,1.76,0x82786b,6)
    b.box(u,y+1.72,z+1.32,.39,3.99,.38,beam)
    b.beam([u,y+1.97,z+1.58],[u-sign*.99,y+3.42,z+1.58],.21,.28,oak)
    b.box(u,y+1.34,z+1.32,.43,.22,.46,0x38323b)
    b.cone(u,y+1.98,z+1.55,.26,.12,.41,0xff8c1a,5)
    b.box(x+sign*.71,y+1.03,z+2.24,.109,.14,2.58,0xa89175)
  }
  b.box(x,y+3.55,z+1.37,4.55,.42,.43,oak)
  b.box(x,y+3.84,z+1.42,4.7,.16,.38,0xda924a)
  for(let n=0;n<5;n++) b.box(x,y+.95,z+1.15+.54*n,2.1,.129,.196,beam)
}

function campEmblem(b,x,z) {
  // A pair of crossed picks inlaid in the deposit area.
  for(const [i,r,c] of [[0,1.91,0xb65836],[1,1.66,0xe8a557],[2,1.57,0x9f3c2c]]) {
    const y=.003+i*.004
    b.quad([x,y,z-r],[x-r,y,z],[x,y,z+r],[x+r,y,z],c)
  }
  for(const s of [-1,1]) {
    const y=s===-1?.016:.021
    b.quad([x-.64*s,y,z+.56],[x-.51*s,y,z+.69],[x+.56*s,y,z-.49],[x+.46*s,y,z-.58],gold)
    b.quad([x+.15*s,y+.003,z-.79],[x+.24*s,y+.003,z-.54],[x+.63*s,y+.003,z-.15],
      [x+.84*s,y+.003,z-.11],cream)
    b.tri([x+.15*s,y+.003,z-.79],[x+.84*s,y+.003,z-.11],[x+.63*s,y+.003,z-.65],cream)
  }
}

function camp(tile,x,z) {
  const b=tile(x,z)
  const s=z<0?1:-1
  b.disc(x,-.02,z,3.38,3.37,0xaa8051,18,.065)
  b.disc(x,-.011,z,2.7,2.7,0x9d4f36,20,.012)
  b.disc(x,-.004,z,2.5,2.5,0xd39559,20,.012)
  for(let i=0;i<24;i++){
    const a=TAU*i/24
    const w=2.68, c=i%3===0?0xca7047:b.pick(stone)
    b.lump(x+w*Math.cos(a),.008,z+w*Math.sin(a),.443,.15,.32,c,5,0,false)
  }
  campEmblem(b,x,z)
  // Hide the keep behind its marker to keep the action radius open.
  const dz = s>0 ? -4.36 : 4.24
  const tx = s>0 ? x-.68 : x+3.6
  tent(b,tx,z+dz,s)
  flag(b,tx,3.85,z+dz,.92,red)
  barrel(b,tx-2.12,z+dz+.43,1.06)
  barrel(b,tx-2.62,z+dz-.28,.88)
  for(const d of [-1,1]) {
    const u=x+d*2.83, v=z-s*.66
    b.cone(u,-.06,v,.25,.18,.82,beam,7)
    b.cone(u,.74,v,.21,.245,.19,trim,7)
    lantern(tile,u,.93,v,.98)
  }
  const a=x+3.78*s
  b.box(a,.38,z-s*2.07,1.45,.65,.99,pole)
  for(let i=0;i<14;i++){
    const u=a+b.rand(-.49,.49), v=z-s*2+b.rand(-.26,.26)
    b.lump(u,.8,v,.22,b.rand(.14,.39),.22,b.pick([0xf7ad2e,0xffda43,0xd58e2a]),5)
  }
  for(const d of [-1,1]) b.box(a+d*.54,.41,z-s*2.07,.14,.86,1.04,0x53423e)
  if(s>0) mine(b,x+1.94,-26)
}

function tower(tile,x,z,w,h,side=1) {
  const y=elevation(x,z)-.35, b=tile(x,z)
  const n=8, rot=TAU/16
  const wall=b.pick([0xffe3a9,0xf3cd84,0xf9dc9e])
  const roof=b.pick([0x087e75,0x0e8872,0x1c8b72,0x116962])
  b.cone(x,y,z,w*1.05,w*.94,h,wall,n,rot)
  b.cone(x,y,z,w*1.12,w*1.074,h*.17,0xb4a393,n,rot)
  for(const f of [.06,.18,.62,.95]) b.cone(x,y+f*h,z,w*1.065,w*1.065,.166,beam,n,rot)
  for(let i=0;i<n;i++) {
    const a=TAU*i/n
    const u=Math.cos(a), v=Math.sin(a)
    const p=x+Math.cos(a+rot)*w, q=z+Math.sin(a+rot)*w
    b.cone(p,y,q,.103,.086,h,oak,5)
    if(i%2===0) {
      const width=w*.37
      const X=x+u*w*.93, Z=z+v*w*.93
      const W=Math.abs(v)*width+.12, D=Math.abs(u)*width+.12
      b.box(X,y+h*.8,Z,W,h*.245,D,beam)
      b.box(X+u*.126,y+h*.8,Z+v*.126,W*.66,h*.19,D*.66,0xffc156)
      b.box(X+u*.177,y+h*.81,Z+v*.177,W*.85,.076,D*.85,beam)
    } else {
      const A=TAU*(i+1)/n+rot
      b.beam([p,y+h*.17,q],[x+w*Math.cos(A),y+h*.62,z+w*Math.sin(A)],.146,.12,oak)
    }
  }
  const face=z+w*.943, door=h*.435
  b.box(x,y+h*.15+door*.5,face,.88*w,door,.18,beam)
  b.box(x,y+h*.15+door*.46,face+.096,.71*w,door*.91,.16,oak)
  b.box(x,y+h*.15+door*.46,face+.188,.056,door*.9,.04,beam)
  for(const sign of [-1,1]) {
    b.lump(x+sign*.099*w,y+h*.33,face+.2,.089,.086,.077,gold,5,0,false)
    b.box(x+sign*.33*w,y+h*.492,face+.21,w*.22,.11,.06,beam)
  }
  b.box(x,y+h*.141,face+.21,w*.96,.19,.63,0xd6c299)
  b.box(x,y+h*.1,face+.42,w,.2,.81,0xb4a387)
  b.beam([x-w*.47,y+h*.59,face+.39],[x+w*.47,y+h*.59,face+.39],.88,.149,roof)
  b.box(x,y+h*.59,face+.856,w,.098,.074,trim)
  const rise=w*1.7
  for(let i=0;i<3;i++) {
    const R=w*(1.39-i*.39)
    const top=y+h+i*rise*.29
    b.cone(x,top-.11,z,R*.99,R*1.014,.13,trim,n,rot)
    b.cone(x,top,z,R*1.015,i===2?0:R*.56,rise*.46,mix(roof,0x38b390,i*.16),n,rot)
  }
  flag(b,x,y+h+rise+1.49,z,1.12,teal,side)
}

function gate(tile,x,h,color) {
  const z=roadZ(x), w=4.71, b=tile(x,z)
  for(const s of [-1,1]) {
    const v=z+w*s
    b.cone(x,-.1,v,.68,.5,.92,0xa99c7e,6)
    b.cone(x,.81,v,.32,.267,h-.81,beam,7)
    b.cone(x,h-.21,v,.66,.11,1.13,color,6)
    for(const y of [.86,1.64,h*.83,h-.27]) b.cone(x,y,v,.39,.39,.159,trim,7)
    b.beam([x,h-1.64,v],[x,h-.53,v-s*2.04],.22,.28,oak)
    b.beam([x,h-.42,v],[x,h+.82,z],.39,.42,beam)
    b.beam([x,h-.31,v],[x,h+.95,z],.43,.133,trim)
    flag(b,x,h+2.2,v,1,color)
    lantern(tile,x+.44,1.59,v,1.46)
    b.quad([x+.16,h-.68,v-s*.49],[x+.16,h-.68,v+s*.49],
      [x+.16,h-2.73,v+s*.49,.052],[x+.16,h-2.73,v-s*.49,.052],color)
    b.tri([x+.16,h-2.73,v-s*.49,.052],[x+.16,h-2.73,v+s*.49,.052],[x+.16,h-3.2,v,.049],color)
  }
  b.beam([x,h-.57,z-w-.53],[x,h-.57,z+w+.53],.32,.31,oak)
  for(let i=-5;i<=5;i++) {
    const v=z+i*.71, y=h-.75
    b.tri([x,y,v-.34],[x,y,v+.34],[x+.12,y-.71,v,.092],i%2?color:gold)
  }
}

function smithy(tile,x,z) {
  const b=tile(x,z)
  for(const s of [-1,1]){
    b.box(x+s*1.89,1.21,z,.17,2.54,.18,beam)
    b.box(x+s*1.89,1.41,z-1.83,.17,2.96,.18,beam)
  }
  for(let i=0;i<9;i++){
    const c=i%2?cream:teal, u=x-2.29+i*.51
    b.quad([u,2.4,z+.35],[u,2.95,z-2.11],[u+.51,2.95,z-2.11],[u+.51,2.4,z+.35],c)
    b.tri([u,2.4,z+.35],[u+.51,2.4,z+.35],[u+.255,2.08,z+.36,.048],c)
  }
  b.box(x,.45,z-.43,3.73,.92,.93,oak)
  b.box(x,.94,z-.43,3.84,.12,1.03,0xd59255)
  b.box(x,.22,z+.023,3.81,.13,.091,beam)
  barrel(b,x-2.43,z,.91)
  barrel(b,x-2.66,z-.83,1.1)
  for(let i=0;i<5;i++) b.box(x-.1+.21*i,1.083,z-.33,.18,.18,.38,0xf0b139)
  b.cone(x+1.33,.034,z+1.29,.43,.35,.63,oak,7)
  b.box(x+1.33,.81,z+1.29,.41,.35,.37,0x383840)
  b.box(x+1.33,1.05,z+1.29,1.1,.2,.53,0x647086)
  lamp(tile,x+2.75,z,1.12,-1)
}

export function settlements(tile) {
  for(const {x,z} of CAMPS) camp(tile,x,z)
  for(const dir of [-1,1]) {
    const x=dir<0?START:END
    gate(tile,x+dir*4.6,5.56,teal)
    for(const [dx,z,w,h] of [[0,-26,2.15,5.7],[5,-25,2,4.28],[10,-25,2.65,6.3],
      [13.6,-15,1.43,4],[13.8,-8.5,2.13,5.3],[14,9,2.36,5.7],[5,26,2.7,5.1]]) {
      tower(tile,x+dir*dx,z,w,h,dir)
    }
  }
  smithy(tile,START+.4,roadZ(START)-6.64)
  tower(tile,START-4,-11,1.45,4.36)
  for(const [x,n,d] of [[-56,3,1],[-49,3,-1],[-38,2,-1],[-32,2,1],[-21,2,-1],
    [-16,2,1],[-3,2,-1],[18,2,1],[27,2,-1],[39,3,1],[48,2,-1]]) fence(tile,x,n,d)
  milestone(tile,START+(END-START)/3,1)
  milestone(tile,START+2*(END-START)/3,2)
  for(const [x,s] of [[-48,-1],[-39,-1],[-27,1],[-12,-1],[6,-1],[16.92,-1],[29,1],[43,-1],[52,1]]) {
    const z=roadZ(x)+s*5.26
    lamp(tile,x,z,1,x<0?1:-1)
    if(x===-48 || x===-39 || x===52) {
      flag(tile(x,z),x,4.09,z,.86,teal,-1)
    }
  }
}
