import * as THREE from 'three'

// The scenery is authored in world coordinates. Hundreds of individual trees,
// stones and flowers collapse to a few spatially culled, flat-shaded meshes.
export const TAU = Math.PI * 2
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n))
export const mix = (a, b, t) => {
  const blend = s => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (blend(16) << 16) | (blend(8) << 8) | blend(0)
}

export function dice(seed) {
  return (lo = 0, hi = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return lo + (hi - lo) * (seed / 4294967296)
  }
}

const lut = Array.from({length:256}, (_, i) => new THREE.Color(i << 16).r * 255)

// One 576 KiB baked occlusion map. This keeps grass, rock clusters, fences
// and trees grounded, even on devices with dynamic shadows switched off.
function groundShade() {
  const w=1152, h=512, scale=8
  const data=new Uint8ClampedArray(w*h)
  function paint(x,z,rx,rz,amount) {
    const u=x*scale+w*.5, v=z*scale+h*.5
    const a=rx*scale, b=rz*scale
    const minX=Math.max(0, Math.floor(u-a)), maxX=Math.min(w, Math.ceil(u+a))
    const minY=Math.max(0, Math.floor(v-b)), maxY=Math.min(h, Math.ceil(v+b))
    for(let j=minY; j<maxY; j++){
      const dy=(j+.5-v)/b, yy=1-dy*dy
      for(let i=minX; i<maxX; i++){
        const dx=(i+.5-u)/a, f=yy-dx*dx
        if(f<=0) continue
        const p=i+j*w
        data[p]+=(255-data[p])*amount*f*f
      }
    }
  }
  const map=new THREE.DataTexture(new Uint8Array(data.buffer),w,h,THREE.RedFormat)
  map.magFilter=map.minFilter=THREE.LinearFilter
  map.needsUpdate=true
  return {paint, map}
}

class Batch {
  constructor(rng, paint) {
    this.rand = rng
    this.shade = paint
    this.count = 0
    this.pos = new Float32Array(3 * 4096)
    this.col = new Uint8ClampedArray(3 * 4096)
    this.wind = new Float32Array(4096)
  }
  pick(values) { return values[Math.floor(this.rand(0, values.length))] }

  vertex(point, color, tint) {
    const n = this.count++
    if (n === this.wind.length) {
      for (const key of ['pos','col','wind']) {
        const old = this[key]
        this[key] = new old.constructor(old.length * 2)
        this[key].set(old)
      }
    }
    this.pos[n*3] = point[0]
    this.pos[n*3+1] = point[1]
    this.pos[n*3+2] = point[2]
    this.wind[n] = point[3] || 0
    this.col[n*3] = lut[(color>>16)&255] * tint
    this.col[n*3+1] = lut[(color>>8)&255] * tint
    this.col[n*3+2] = lut[color&255] * tint
  }
  tri(a,b,c, color, ta = 1, tb = ta, tc = ta) {
    this.vertex(a,color,ta)
    this.vertex(b,color,tb)
    this.vertex(c,color,tc)
  }
  quad(a,b,c,d,color, ta = 1, tb = ta, tc = ta, td = ta) {
    this.tri(a,b,c,color,ta,tb,tc)
    this.tri(a,c,d,color,ta,tc,td)
  }

  // Low-poly cylinder or taper, optionally leaning and swaying toward its tip.
  cone(x,y,z, r, R, h, color, sides = 7, phase = 0, dx = 0, dz = 0, wind = 0) {
    if(y<.135 && h>.1 && r>.07) this.shade(x,z,r*2.34,r*2.19,.65)
    const cap = [x+dx,y+h,z+dz,wind]
    const step = TAU / sides
    let p = [x+r*Math.cos(phase),y,z+r*Math.sin(phase)]
    let q = [cap[0]+R*Math.cos(phase),cap[1],cap[2]+R*Math.sin(phase),wind]
    for (let i=1; i<=sides; i++) {
      const ca = Math.cos(phase+i*step), sa = Math.sin(phase+i*step)
      const a = [x+r*ca,y,z+r*sa], b = [cap[0]+R*ca,cap[1],cap[2]+R*sa,wind]
      const f = this.rand(.9,1.06)
      if (R) {
        this.quad(p,q,b,a,color,.85*f, f, f, .85*f)
        this.tri(cap,b,q,color,1.05)
      } else {
        this.tri(p,cap,a,color,.85*f,1.1*f,.85*f)
      }
      p = a
      q = b
    }
  }

  // Oriented from p to q. Width is perpendicular to the beam in the XZ plane.
  beam(p,q,w,h,color,cap = true) {
    const dx = q[0]-p[0], dy = q[1]-p[1], dz = q[2]-p[2]
    const l = Math.hypot(dx,dz)
    const nx = l ? -dz/l : 1, nz = l ? dx/l : 0
    const scale = .5*h/(Math.hypot(dx,dy,dz)||1)
    const vx = -dy*nz*scale, vy = l*scale, vz = dy*nx*scale
    const ux = nx*w*.5, uz = nz*w*.5
    function corner(a, i, j) {
      return [a[0]+i*ux+j*vx, a[1]+j*vy, a[2]+i*uz+j*vz]
    }
    const p1=corner(p,1,1), p2=corner(p,1,-1), p3=corner(p,-1,-1), p4=corner(p,-1,1)
    const q1=corner(q,1,1), q2=corner(q,1,-1), q3=corner(q,-1,-1), q4=corner(q,-1,1)
    this.quad(p1,p2,q2,q1,color,.91)
    this.quad(p2,p3,q3,q2,color,.75)
    this.quad(p3,p4,q4,q3,color,.93)
    this.quad(p4,p1,q1,q4,color,1.04)
    if(cap) {
      this.quad(p1,p4,p3,p2,color,.92)
      this.quad(q1,q2,q3,q4,color,1.08)
    }
  }
  box(x,y,z, w,h,d,color) {
    if(y-h*.5<.12 && h>.25) this.shade(x,z,w+.24,d+.24,.56)
    this.beam([x,y-h/2,z],[x,y+h/2,z],w,d,color)
  }

  // A low polygon ellipsoid with an off-centre crown. The irregular rim is
  // shared across faces, so there are no cracks when leaves move.
  lump(x,y,z, w,h,d,color, sides=6, wind = 0, detail = true) {
    const r = this.rand, phase = r(0, TAU)
    if(y-h<.19 && w>.065) this.shade(x,z,w*1.75,d*1.6,.69)
    const tip = [x+r(-.22,.22)*w,y+h,z+r(-.16,.16)*d,wind*1.3]
    const foot = [x,y-h,z,wind*.6]
    const ring = [], cap = []
    for (let i=0; i<sides; i++) {
      const a = phase + i*TAU/sides
      const f = r(.82,1.12)
      ring.push([x+w*Math.cos(a)*f, y+h*r(-.38,.1), z+d*Math.sin(a)*f, wind])
      if(detail) cap.push([x+w*Math.cos(a+.32)*r(.56,.88), y+h*r(.35,.74),
        z+d*Math.sin(a+.32)*r(.56,.88),wind*1.16])
    }
    for (let i=0; i<sides; i++) {
      const j = (i+1) % sides
      this.tri(foot,ring[i],ring[j],color,.5,.78,.78)
      if(detail) {
        this.tri(ring[i],cap[i],ring[j],color,.8,r(.96,1.13),.8)
        this.tri(ring[j],cap[i],cap[j],color,.83,.98,1.05)
        this.tri(cap[i],tip,cap[j],color,1.06,r(1.12,1.24),1.06)
      } else this.tri(ring[i],tip,ring[j],color,.88,1.12,.88)
    }
  }
  disc(x,y,z,w,d,color,sides=8,irregularity=.16,wind=0) {
    const center=[x,y,z,wind]
    const rim=[]
    for(let i=0;i<sides;i++){
      const a=i*TAU/sides, f=this.rand(1-irregularity,1+irregularity)
      rim.push([x+Math.cos(a)*w*f, y, z+Math.sin(a)*d*f,wind])
    }
    for(let i=0;i<sides;i++) this.tri(center,rim[(i+1)%sides],rim[i],color)
  }
  done() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.BufferAttribute(this.pos.slice(0,this.count*3),3))
    geometry.setAttribute('color',new THREE.BufferAttribute(new Uint8Array(this.col.buffer,0,this.count*3).slice(),3,true))
    geometry.setAttribute('breeze',new THREE.BufferAttribute(this.wind.slice(0,this.count),1))
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    geometry.boundingSphere.radius += .5
    return geometry
  }
}

// Single draw lists per tile and shadow class. Positive breeze displaces
// foliage and cloth, negative breeze marks ripples that flow down the river.
export function scenery(seed) {
  const rng = dice(seed), batches = new Map()
  const {paint,map}=groundShade()
  function tile(x, z, type='props') {
    const size=type==='far' ? 45 : type==='light' ? 54 : 22
    const key = type+' '+Math.floor(x/size+.5)+' '+Math.floor(z/size+.5)
    if (!batches.has(key)) batches.set(key, new Batch(rng,paint))
    return batches.get(key)
  }
  function finish() {
    const group = new THREE.Group()
    group.name = 'Лесное взгорье'
    const time = {value:0}, cut = {value:0}, point = {value:new THREE.Vector2()}
    const mat = new THREE.MeshLambertMaterial({vertexColors:true, side:THREE.DoubleSide})
    mat.addEventListener('dispose',()=>map.dispose())
    mat.onBeforeCompile = shader => {
      shader.uniforms.contactMap = {value:map}
      shader.uniforms.gardenTime = time
      shader.uniforms.cutaway = cut
      shader.uniforms.hero = point
      shader.vertexShader = `
        uniform float gardenTime;
        attribute float breeze;
        varying vec3 grovePos;
      ` + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        if (breeze > 0.0) {
          float wave = sin(gardenTime * 1.56 + position.x*.57 + position.z*.78);
          transformed.x += breeze * (wave + .36 * sin(gardenTime*3.4 + position.y));
          transformed.z += breeze * .42 * wave;
        } else if (breeze < 0.0) {
          transformed.z += sin(gardenTime * 1.15 - floor(position.z) * .54) * .35;
          transformed.y += .009 * sin(gardenTime * 2.0 + position.x);
        }
        grovePos = transformed;
      `)
      shader.fragmentShader = `
        uniform sampler2D contactMap;
        uniform float cutaway;
        uniform vec2 hero;
        varying vec3 grovePos;
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float ao = texture2D(contactMap, grovePos.xz / vec2(144.,64.) + .5).r;
        ao *= 1. - smoothstep(0.,1.15,grovePos.y);
        diffuseColor.rgb *= vec3(1.) - vec3(.72,.62,.44) * ao;
        #ifdef CUTAWAY
        if (cutaway > 0.0 && grovePos.y > 1.1) {
          vec2 v = grovePos.xz - cameraPosition.xz;
          vec2 projected = grovePos.xz + v * ((grovePos.y-1.0) / max(.1, cameraPosition.y-grovePos.y));
          float mask = smoothstep(1.1,1.78,grovePos.y) * (1.0 - smoothstep(.95,2.1,length(projected-hero)));
          float noise = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
          if (noise < mask * cutaway * .86) discard;
        }
        #endif
      `)
    }
    // Only upright scenery needs cutouts. Keep early depth testing available
    // for ground, leaves, grass and the distant hills.
    const props = mat.clone()
    props.defines = { CUTAWAY:1 }
    props.onBeforeCompile = mat.onBeforeCompile
    const glow = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide})
    for(const [key,batch] of batches){
      if (!batch.count) continue
      const mesh = new THREE.Mesh(batch.done(), key.startsWith('light') ? glow : key.startsWith('props') ? props : mat)
      mesh.name = key
      mesh.receiveShadow = mesh.material !== glow
      mesh.castShadow = key.startsWith('props')
      group.add(mesh)
    }
    batches.clear()
    const dir = new THREE.Vector3()
    group.userData.animate = (seconds,camera,focus) => {
      time.value = seconds
      if(!camera) return
      camera.getWorldDirection(dir)
      cut.value = clamp((-dir.y-.44)*4)
      if(focus) point.value.set(focus.x,focus.z)
      else {
        const d = camera.position.y / Math.max(.05,-dir.y)
        point.value.set(camera.position.x + dir.x*d, camera.position.z + dir.z*d)
      }
    }
    return group
  }
  return {tile,finish}
}
