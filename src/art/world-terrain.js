import { roadZ, XMAX, ZMAX, CAMPS } from '../shared/map.js'
import { TAU, mix, clamp, dice } from './world-geometry.js'

const bank = z => .98 * Math.sin(z*.2) + .009 * z
export const riverX = z => 12 + bank(z)
export const riverWidth = z => 3.3 + Math.sin(z*.39) * .39 + Math.sin(z*.91) * .19
export const water = (x,z,pad=0) => Math.abs(x-riverX(z)) < riverWidth(z)+pad
const roadWidth = x => 4.35 + .25*Math.cos(x*1.05) + .13*Math.sin(x*.47)
export const pathEdge = (x,z) => Math.abs(z-roadZ(x)) - roadWidth(x)
export const elevation = (x,z) => {
  const r = Math.max(Math.abs(x)-XMAX,Math.abs(z)-ZMAX,0)
  return -.085 + r * (.25+.096*Math.sin(x*.46)+.115*Math.cos(z*.64))
}

function meadow(tile) {
  const r = dice(3303)
  // Soft light bands across a tessellated mosaic. Keep the ground slightly
  // below the play plane, so all the wheels and boots meet the surface.
  const lines = []
  for(let j=-35; j<=35; j++){
    const line = []
    for(let i=-61; i<=61; i++) {
      const x=i*1.66+r(-.57,.57), z=j*1.66+r(-.57,.57)
      line.push([x, elevation(x,z)+r(-.016,.016),z])
    }
    if(lines.length) for(let n=1; n<line.length; n++){
      const prev = lines[lines.length-1]
      const [x,,z] = prev[n-1]
      const edge = Math.max(Math.abs(x)-XMAX+8,Math.abs(z)-ZMAX+9,0)
      const wave = .22*Math.sin(.46*x-.24*z)+.18*Math.cos(.27*x+.51*z)+.2*Math.cos(.12*z+.13*x)
      const sun = clamp(.69+wave-.027*edge+r(-.085,.085))
      const tint = mix(0x3a8664,0xaacc51,sun)
      const b = tile(x,z,'ground')
      b.tri(prev[n-1],line[n-1],prev[n],tint,r(.96,1.045))
      b.tri(line[n-1],line[n],prev[n],tint,r(.96,1.045))
    }
    lines.push(line)
  }
  for(let i=0;i<900;i++){
    const x=r(-67,67), z=r(-24,24)
    if(pathEdge(x,z)<-.7 || water(x,z)) continue
    const b=tile(x,z,'ground')
    const c=b.pick([0x77b04c,0x80af45,0xaecc4e,0x77ac46,0x639e57,0x98c449])
    b.disc(x,-.065+r(0,.012),z,r(.16,.91),r(.16,.66),c,5,.3)
  }
}

function trail(tile) {
  const r = dice(98287)
  const roadPalette = [0xa2b74e,0xc3b65a,0xd1a95b,0xdfaf66,0xebc57d,0xe4b972,0xdbab65,
    0xe1b26c,0xeac37b,0xddaf66,0xcda85a,0xbabe56,0x9bb64b]
  const stripes = [-1.14,-1.03,-.94,-.76,-.42,-.28,-.16,.16,.28,.42,.76,.94,1.03,1.14]
  let prev
  for(let i=-94; i<=94; i++) {
    const x = i*.81, az = roadZ(x), width = roadWidth(x)
    const curr = stripes.map((factor,n) => {
      const ext = n<3 || n>=stripes.length-3
      const u = x+r(-.24,.24)
      const z = roadZ(u)+width*factor+(ext ? r(-.18,.18) : r(-.11,.11))
      return [u, Math.max(-.037,elevation(u,z)+.052),z]
    })
    if(prev) {
      const b=tile(x,az,'ground')
      const shadow = 1.01+.036*Math.sin(x*.68)
      for(let n=0;n<stripes.length-1;n++){
        const color = roadPalette[n]
        b.tri(prev[n],prev[n+1],curr[n],color,r(.965,1.032)*shadow)
        b.tri(curr[n],prev[n+1],curr[n+1],color,r(.965,1.032)*shadow)
      }
    }
    prev = curr
  }
  for(let i=0; i<1170; i++) {
    const x=r(-66,66), n=r(-1,1)
    const z=roadZ(x)+n*roadWidth(x)
    if(water(x,z,1.1)) continue
    const b=tile(x,z,'ground')
    const c = Math.abs(n)>.7 ? b.pick([0xc79957,0xe1ae63,0xdfbb70,0xb9aa51])
      : b.pick([0xf1c680,0xd9a362,0xd49c58,0xf4cc88,0xe9b776])
    const w=r(.04,.36)
    b.disc(x,r(-.022,-.016),z,w,w*r(.25,.83),c,5,.34)
    if(i%4===0 && (Math.abs(n)>.73 || Math.abs(n)<.15)) {
      const size = r(.061,.22)
      b.lump(x,.001,z,size,size*.45,size*.7,b.pick([0x9e7955,0xbb9164,0xe5c18e,0x998475]),4,0,false)
    }
  }
  // Narrow strips of broken, compressed earth mark the two wheel tracks.
  for(const side of [-1,1]) {
    for(let i=0;i<53;i++) {
      const x=r(-66,64), off=side*r(1.05,1.34)
      const b=tile(x,roadZ(x),'ground')
      const length=r(.4,2.35)
      const z = u => roadZ(u)+off
      b.quad([x,-.012,z(x)],[x,-.012,z(x)+.09],[x+length,-.012,z(x+length)+.11],
        [x+length,-.012,z(x+length)],0xc38e51)
    }
  }
  for(const {x,z} of CAMPS) {
    const b=tile(x,z,'ground'), d=roadZ(x)-z
    for(let i=0; i<35; i++){
      const t=i*.02, X=x+Math.sin(t*6)*.94+r(-.25,.25), Z=z+t*d
      b.disc(X,r(-.059,-.045),Z,r(.42,1),r(.42,.93),b.pick([0xabbb51,0xbebe63,0xadb747]),7,.35)
    }
  }
}

function stream(tile) {
  const r=dice(2038)
  // An ankle-deep ford beside the bridge. Banks follow the same curve as
  // prop placement, leaving the entire playable river traversable.
  const colors=[0x98b855,0xc8b774,0x9addbc,0x54cabb,0x2ab7b7,0x299eb1,0x30acb5,0x44c6bf,0x98dcbc,0xc8b774,0x98b855]
  const lanes=[-1.24,-1.12,-1,-.86,-.67,-.38,.27,.62,.84,1,1.12,1.24]
  let prev
  for(let j=-70;j<=70;j++){
    const z = j*.65, x = riverX(z), w=riverWidth(z)
    const b=tile(x,z,'ground')
    const row=lanes.map(k => {
      const u=x+w*k+r(-.11,.11), v=z+r(-.18,.18)
      return [u, Math.max(-.025,elevation(u,v)+.081),v]
    })
    if(prev) for(let n=0;n<colors.length;n++) {
      b.tri(prev[n],row[n],prev[n+1],colors[n],r(.94,1.07))
      b.tri(row[n],row[n+1],prev[n+1],colors[n],r(.94,1.07))
    }
    prev = row
    for(let n=0;n<4;n++){
      const dx=r(-.88,.88)*w
      b.disc(x+dx,.022,z+r(-.27,.27),r(.02,.09),r(.08,.56),
        b.pick([0x75dcd0,0xbcecdf,0x63ced0,0xe5fbe4]),5,.32,-1)
    }
    if(Math.abs(z-.9)<4.75 || Math.abs(z)>27) continue
    for(const s of [-1,1]){
      const X=x+(w+r(-.36,.76))*s
      const size=r(.08,.46), c=b.pick([0x8a9c94,0xa4a794,0x658882,0xc4b692])
      b.lump(X,.044,z,size,size*.62,size*.9,c,5,0,false)
      if(r()<.3) b.disc(X-s*size,.021,z,size*.81,size*1.3,0xc9f4e5,7,.18,-1)
    }
  }
}

function bridge(tile) {
  const r=dice(22043)
  const b=tile(12,0)
  const plank=[0xb97942,0xbc8348,0xd59b55,0xc68c4c,0xc89052]
  for(let i=0;i<23;i++) {
    const x=6.7+i*.49, z=roadZ(x)
    const w=4.24+r(-.075,.075)
    b.box(x,-.073,z,.477,.235,w*2,b.pick(plank))
    for(const side of [-1,1]){
      b.cone(x,.045,z+side*3.73,.049,.049,.023,0x6c503d,5)
      const u=x+r(-.19,.19), v=z+r(.5,2.4)*side
      b.tri([u,.048,v],[u+.032,.048,v-.1],[u-.019,.048,v+.98],0x90522e)
    }
  }
  for(const s of [-1,1]){
    let prev
    for(let i=0;i<6;i++){
      const x=6.88+i*2.18, z=roadZ(x)+s*3.98, h=(i===0||i===5)?1.16:.78
      b.cone(x,-.3,z,.18,.156,h+.3,0x825135)
      b.cone(x,h-.26,z,.19,.19,.137,0xe4b776)
      b.cone(x,h,z,.155,.143,.036,0xe7af67)
      if(prev){
        b.beam([x,.21,z],[prev[0],.21,prev[2]],.14,.23,0x84512f)
        const m=[x-1.09,.43,(z+prev[2])*.5]
        b.beam(prev,m,.073,.073,0xecc888)
        b.beam(m,[x,h-.19,z],.073,.073,0xecc888)
      }
      prev=[x,h-.19,z]
    }
  }
}

export function landscape(tile) {
  meadow(tile)
  trail(tile)
  stream(tile)
  bridge(tile)
}
