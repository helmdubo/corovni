import { roadZ, CAMPS, OBSTACLES, XMAX, ZMAX } from '../shared/map.js'
import { TAU, mix, dice } from './world-geometry.js'
import { pathEdge, water, elevation } from './world-terrain.js'

const pineColors = [0x207054,0x34884f,0x33795a,0x27815c,0x297055,0x206151]
const oakColors = [0x75ae3d,0x92be45,0x459c52,0x68ad40,0x579f40,0x479650]
const yellowColors = [0xf9b529,0xf6a624,0xe7bd28,0xe89328]
const stoneColors = [0x849197,0x889298,0x94a1a5,0xa7a999,0x899694]
const insideCamp = (x,z,pad=0) => CAMPS.some(p=>(x-p.x)**2+(z-p.z)**2 < (2.7+pad)**2)
const byMine = (x,z) => z < -20 && CAMPS.some(p=>p.z<0 && Math.abs(x-p.x-1.94)<3.7)
const byTent = (x,z) => CAMPS.some(p=>
  Math.abs(x-p.x-(p.z<0?-.68:3.6))<2.24 && Math.abs(z-p.z-Math.sign(p.z)*4.3)<2.12)

function pine(b,x,y,z,h,far=false) {
  const r=b.rand, radius=h*r(.188,.245)
  const color=b.pick(pineColors)
  const rings=far ? 3 : 4
  const sides=far ? 6 : 9
  const a=r(0,TAU)
  const phase=r(0,TAU)
  if(!far) b.shade(x,z,radius*1.52,radius*1.55,.62)
  b.cone(x,y-.18,z,h*.045,h*.024,h*.63,0x67432f,far?4:6)
  for(let layer=0;layer<rings;layer++){
    const t=layer/(rings-1)
    const lo=h*(.21+t*.48)+y
    const radiusAt=radius*(1-.55*t)
    const peak=[x+Math.sin(a)*h*.037*t,lo+h*(.414-.104*t),z+Math.cos(a)*h*.028*t,h*.009]
    const c=mix(color,0x9ac439,t*r(.3,.74))
    const rim=[]
    for(let i=0;i<sides;i++){
      const u=phase+TAU*i/sides+t*.79
      const w=r(.87,1.11)*radiusAt
      rim.push([x+Math.cos(u)*w, lo+r(-.048,.048)*h, z+Math.sin(u)*w,h*.006])
    }
    for(let i=0;i<sides;i++){
      const p=rim[i], q=rim[(i+1)%sides]
      const f=r(.84,1.13)
      if(!far && t<1){
        const point=[x+(p[0]+q[0]-2*x)*.407,lo+r(.018,.078)*h,z+(p[2]+q[2]-2*z)*.407,h*.007]
        b.tri(p,peak,point,c,.87*f,1.04*f,1.09*f)
        b.tri(point,peak,q,c,f,1.13*f,.97*f)
        b.tri([x,lo+.15*h,z],p,point,c,.39,.59,.66)
        b.tri([x,lo+.15*h,z],point,q,c,.39,.59,.66)
      } else b.tri(p,peak,q,c,.78*f,1.31*f,.78*f)
    }
  }
}

function hardwood(b,x,y,z,h,birch=false,autumn=false,far=false) {
  const r=b.rand
  const bark=birch?0xebdfbd:b.pick([0x805033,0x68422e,0x734327])
  const color=b.pick(autumn?yellowColors:oakColors)
  const crown = h*(birch?.197:.31)
  const nr=birch ? h*.022 : h*.043
  const leanX=r(-.13,.13)*h, leanZ=r(-.072,.072)*h
  const X=x+leanX, Z=z+leanZ
  if(!far) b.shade(x,z,crown*1.56,crown*1.54,.54)
  b.cone(x,y-.13,z,nr*1.14,nr*.55,h*.75,bark,far?5:7,0,leanX,leanZ)
  if(birch && !far) {
    for(let i=0;i<11;i++){
      const t=r(.045,.82)
      const u=x+t*leanX, v=z+t*leanZ
      const size=nr*(1.16-.59*t)
      b.cone(u,y-.13+h*.75*t,v,size,size*.94,r(.035,.116),0x5a4939,6)
    }
  } else if(!far) {
    for(let i=0;i<4;i++){
      const angle=i*1.56+.73
      b.cone(x+nr*2.2*Math.cos(angle),y-.08,z+nr*2.2*Math.sin(angle),
        nr*.57,nr*.24,h*.16,bark,4,0,-nr*2*Math.cos(angle),-nr*2*Math.sin(angle))
    }
  }
  const count=far?3:birch?5:7
  for(let i=0;i<count;i++){
    const angle=i*2.4+h, t=i/count
    const w=crown*r(.56,.91)*(1-t*.41)
    const u=X+w*Math.cos(angle), v=Z+w*Math.sin(angle)
    const top=y+h*((birch?.52:.57)+t*.31+r(-.037,.045))
    const R=crown*r(.5,.81)
    const tint=mix(color,autumn?0xffdd48:0xc3dc43,t*r(.26,.74))
    if(!far && i<4) {
      const f=top-y-h*.25
      const a=x+leanX*.44, c=z+leanZ*.44
      b.cone(a,y+h*.25,c,nr*.52,nr*.24,f,bark,5,0,u-a,v-c)
    }
    b.lump(u,top,v,R,R*(birch?1.1:.82),R*.86,tint,far?5:7,h*.008,!far)
    if(!far && i%2===1) {
      const twig=R*.49
      b.lump(u+.73*R*Math.cos(angle),top-R*.23,v+.77*R*Math.sin(angle),twig,twig,twig,
        mix(color,tint,.56),5,h*.009)
    }
  }
  b.lump(X,y+h*.865,Z,crown*.64,crown*.58,crown*.68,
    mix(color,autumn?0xffcf47:0xc7df49,.42),far?5:7,h*.011,!far)
}

function crag(b,x,y,z,w,h,far=false) {
  const r=b.rand
  b.lump(x,y+.24*h,z,w,.79*h,.86*w,b.pick(stoneColors),far?5:7)
  if(far) return
  for(let i=0;i<5;i++){
    const a=i*2.4, u=x+w*.78*Math.cos(a), v=z+w*.78*Math.sin(a)
    const size=r(.17,.49)*w
    b.lump(u,y+.12*size,v,size,size*r(.6,1.4),size*.91,b.pick(stoneColors),5)
  }
  if(r()<.66){
    for(let i=0;i<3;i++){
      const u=x+r(-.36,.36)*w, v=z+r(-.42,.28)*w
      b.lump(u,y+.86*h,v,w*.42,.15*h,w*.48,b.pick([0x8aac45,0x8db643,0x669145]),6,0,false)
    }
  }
}

function bush(b,x,y,z,w) {
  const r=b.rand, c=b.pick([0x579b3c,0x73a834,0x68a92d,0x398c4e,0x548d37])
  for(let i=0;i<4;i++){
    const a=i*2.4, W=w*r(.43,.75)
    b.lump(x+Math.cos(a)*w*.53,y+w*r(.2,.49),z+Math.sin(a)*w*.46,
      W,W*r(.6,1.07),W*.77,mix(c,0xbfd733,r(.015,.38)),5,.034,i===0)
  }
}

function toadstools(b,x,y,z,scale) {
  const r=b.rand
  for(let i=0;i<3;i++){
    const X=x+r(-.32,.32)*scale, Z=z+r(-.27,.27)*scale
    const h=scale*(.2+i*.079)
    b.cone(X,y,Z,.21*h,.16*h,h,0xffe7b3,5)
    b.cone(X,y+.81*h,Z,.48*h,.48*h,.12*h,0xffd59d,6)
    b.cone(X,y+.91*h,Z,.56*h,.21*h,.4*h,0xe04b20,6)
    b.cone(X,y+1.31*h,Z,.19*h,.19*h,.02*h,0xffdfb2,5)
  }
}

function stump(b,x,z,w) {
  const h=w*1.54, y=-.065
  b.cone(x,y,z,w*1.24,.85*w,h,0x67402c,8)
  b.cone(x,y+h,z,.82*w,.82*w,.038,0xe8b576,8)
  b.cone(x,y+h+.04,z,.45*w,.45*w,.008,0xb78047,8)
  for(let i=0;i<5;i++){
    const a=i*TAU/5
    b.cone(x+Math.cos(a)*w*1.2,y,z+Math.sin(a)*w*1.2,w*.41,.19*w,h*.72,0x774429,5,0,
      -w*.48*Math.cos(a),-w*.48*Math.sin(a))
  }
}

function woods(tile) {
  const r=dice(2654)
  // Layered, lower-detail silhouettes at the back add scale in the menu.
  for(let j=0;j<3;j++) {
    const radius=31+11*j
    for(let i=0;i<63;i++){
      const x=r(-100,100), z=-radius+r(-4,4)
      const b=tile(x,z,'far')
      const h=r(5,13)+j*2
      const y=elevation(x,z)-1
      if(r()<.81) pine(b,x,y,z,h,true)
      else hardwood(b,x,y,z,h,false,r()<.2,true)
    }
  }
  for(let i=0;i<67;i++){
    const a=TAU*i/67, x=Math.cos(a)*r(90,140), z=Math.sin(a)*r(62,110)
    const b=tile(x,z,'far')
    const h=r(20,46)
    const w=r(10,30)
    const tint=b.pick([0x587d93,0x6788a0,0x609198,0x7b92a7,0x52878c])
    b.cone(x,-3,z,w,1,h,tint,8,.19,4)
    if(h>31) b.cone(x+3,h*.73-3,z,w*.27+1,0,h*.285,0xf1f8ec,8,.19,1.1)
  }
  for(const side of [-1,1]){
    for(let i=0;i<58;i++){
      const x=-74+i*2.66+r(-.84,.84), z=side*(ZMAX+r(1.95,6.8))
      const front=side===1
      if(water(x,z,1.85) || byMine(x,z)) continue
      const b=tile(x,z)
      const y=elevation(x,z)-.68
      const h=r(4.5,10.95)*(front?.54:1)
      const variety=r()
      if(variety<.57) pine(b,x,y,z,h,front)
      else if(variety<.9) hardwood(b,x,y,z,h,variety<.69,r()<.31,front)
      else crag(b,x,y,z,r(1.5,2.8),r(2.1,4.5),true)
      bush(b,x,y+.41,z-side*1.5,r(.78,1.68))
    }
    for(let i=0;i<35;i++){
      const x=side*(XMAX+r(1.4,11)), z=r(-23,24)
      if(Math.abs(z-roadZ(x))<5.3) continue
      const b=tile(x,z), y=elevation(x,z)-.84
      if(r()<.56) pine(b,x,y,z,r(4.5,10))
      else hardwood(b,x,y,z,r(5.5,9.5),false,r()<.36,true)
    }
  }
  for(const [i,{x,z,r:w}] of OBSTACLES.entries()){
    if(i===0) continue // the watchtower by the smithy
    const b=tile(x,z), base=tile(x,z,'ground')
    base.disc(x,-.04,z,w*1.53,w*1.42,0x679841,10)
    base.disc(x,-.025,z,w*1.18,w*1.06,0x548535,9)
    if(i===2) {
      hardwood(b,x,-.06,z,8.4,false,false)
      hardwood(b,x-.91,-.06,z+.24,5.67,true,true)
    } else if([3,7,11,16,18].includes(i)){
      pine(b,x,-.06,z,r(5.6,8.9))
      pine(b,x+.65,-.06,z+.34,r(3.1,4.25))
    } else if([5,9,13].includes(i)){
      hardwood(b,x,-.06,z,r(5.5,7.8),i===5,i!==9)
    } else crag(b,x,-.05,z,w,r(1.25,2))
    if(i%3===0) toadstools(b,x-w,.009,z+.66,1.15)
    for(let j=0;j<3;j++){
      const a=j*TAU/3
      bush(b,x+w*.68*Math.cos(a),-.055,z+w*.68*Math.sin(a),r(.4,.79))
    }
  }
  // Foreground at the opening vista is deliberately low. The opposite bank
  // has a pair of sunlit birches and a framing group of dark firs.
  for(const [x,z,h,k] of [[-54,-20,11,0],[-51,-21,9.4,1],[-49,-20,10.2,0],
    [-46,-21,7.7,0],[-42,-21,6.2,3],[-39,-21,8.2,1],[-36,-22,9,0],
    [-26,-21,11,2],[-61,-16,8.5,0],[-63,-17,7.6,2]]) {
    const b=tile(x,z)
    if(k===0) pine(b,x,-.05,z,h)
    else hardwood(b,x,-.05,z,h,k===1,k===2)
  }
  for(let i=0;i<150;i++){
    const x=r(-65,65), z=r(-23,23), d=pathEdge(x,z)
    if(d<.85 || water(x,z,.53) || insideCamp(x,z,1.3) || byTent(x,z) || byMine(x,z)) continue
    const b=tile(x,z,'ground')
    const size=r(.32,.8)
    if(i%14===0) stump(b,x,z,size*.76)
    else if(i%8===0) toadstools(b,x,-.025,z,r(.88,1.5))
    else if(i%6===0) crag(b,x,-.076,z,size,size*.58,true)
    else bush(b,x,-.061,z,size)
  }
}

function grass(b,x,y,z,h,shade) {
  const r=b.rand
  b.shade(x,z,h+.08,h*.72+.066,.42)
  for(let j=0;j<4;j++){
    const offset=r(-.095,.095), tilt=(j-1.5)*h*.34, w=r(.044,.105)
    const X=x+offset, Z=z+r(-.09,.09), Y=y+h*r(.55,1.15)
    b.tri([X-w,y,Z-.05],[X+tilt,Y,Z+r(-.12,.12),h*.153],[X+w,y,Z+.05],
      shade,.56,r(1.13,1.56),.64)
  }
}

function flower(b,x,z,h,c,spike) {
  const y=-.048, r=b.rand
  b.shade(x,z,.16,.121,.32)
  const X=x+r(-.105,.105)
  const w=h*(spike?.18:.32)
  b.tri([x-.032,y,z],[X,h,z,.043],[x+.032,y,z],0x5e912c,.51,1.3,.51)
  if(spike) {
    b.cone(X,h*.62,z,w*.64,w*.12,h*.68,c,4,0,.03,0,.05)
  } else {
    b.tri([X-w,h,z-.02,.043],[X,h-.094,z,.043],[X+w,h,z-.006,.043],c,1.15,.72,1.15)
    b.quad([X-w,h,z,.043],[X,h+.018,z+w,.043],[X+w,h,z,.043],[X,h+.045,z-w,.043],c)
    if(c===0xfff8d3) b.tri([X-w*.43,h+.034,z,.043],[X,h+.066,z+.056,.043],
      [X+w*.43,h+.04,z,.043],0xffb624)
  }
}

function field(tile) {
  const r=dice(32700)
  for(let i=0;i<3540;i++) {
    const x=r(-65,65), z=r(-23,23)
    if(water(x,z,.47) || insideCamp(x,z,.57) || byTent(x,z)) continue
    const b=tile(x,z,'ground')
    const edge=pathEdge(x,z)
    if(edge<-.15) continue
    const scale=clump(x,z)
    const shade=b.pick([0x79a838,0x93bf35,0xb5c93e,0x9fc642,0x92bc40,0x79a530,0x79a739])
    const count=scale>.61?3:2
    for(let n=0;n<count;n++) {
      grass(b,x+r(-.27,.27),-.052,z+r(-.27,.27),r(.16,.39)*scale,shade)
    }
  }
  for(let i=0;i<780;i++){
    const x=r(-65,65), z=roadZ(x)+(r()<.5?-1:1)*r(4.11,5.26)
    if(water(x,z,1.26)) continue
    const b=tile(x,z,'ground')
    grass(b,x,-.018,z,r(.16,.4),b.pick([0x99bf2f,0xc6c843,0x89b93b,0xadc745]))
  }
  for(let i=0;i<520;i++){
    const x=r(-64,64), z=r(-22,22)
    if(pathEdge(x,z)<.02 || water(x,z,.44) || insideCamp(x,z,.82) || byTent(x,z)) continue
    const b=tile(x,z,'ground')
    const spike=i%6===0
    const color=spike?b.pick([0xae75ec,0x9682f5,0xd165d7]):b.pick([0xfff8d3,0xffda32,0xffbf15,0xfff8d3,0xf77d28])
    for(let j=0;j<7;j++){
      flower(b,x+r(-.58,.58),z+r(-.48,.48),r(.18,.39)*(spike?1.6:1),color,spike)
    }
  }
}
const clump = (x,z) => .69+.29*Math.sin(x*.86+z*.39)+.16*Math.cos(z*.67-x*.46)

export function forest(tile) {
  woods(tile)
  field(tile)
}
