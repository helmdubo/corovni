import * as THREE from 'three';

// Miniatures use metres, +Y up and +X forward. Bake the paint and all fixed
// details into one geometry per moving part. Copies only need new transforms.
const geometryCache = new Map();
const paint = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.83, metalness: 0.03, flatShading: true,
});
const boxSource = new THREE.BoxGeometry().toNonIndexed().getAttribute('position');
const stoneSource = new THREE.DodecahedronGeometry(1).getAttribute('position');
const transform = new THREE.Matrix4();
const point = new THREE.Vector3();
const rotation = new THREE.Euler();
const tint = new THREE.Color();
const TAU = 2 * Math.PI;

// The same small palette ties the cart, uniforms and weapons together.
export const C = {
  black: 0x221a22, ink: 0x192630, iron: 0x3b4653, steel: 0x718395, silver: 0xc6d4d5,
  gold: 0xf8ad39, bright: 0xffdc73, brass: 0xbd6625, white: 0xfff3d0, ivory: 0xffe3a1,
  rope: 0xd79759, leather: 0x783824, dark: 0x482521, wood: 0x9f4f2f, plank: 0xc27337,
  fir: 0x0b4344, teal: 0x05756c, jade: 0x12a184, mint: 0x60e4b6, gem: 0x67ffef,
  berry: 0x751e34, red: 0xbe3035, scarlet: 0xeb4940, orange: 0xf89032,
};

export function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent?.add(g);
  return g;
}

export function geometryFor(name, build) {
  let geometry = geometryCache.get(name);
  if (!geometry) {
    const batch = new Batch();
    build(batch);
    geometry = batch.geometry();
    geometry.name = name;
    geometryCache.set(name, geometry);
  }
  return geometry;
}

export function part(parent, name, build, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometryFor(name, build), paint);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Quantise flashes so taking a hit never allocates a material per actor.
const flashes = [paint, 0.3, 0.65, 1.15].map((amount, i) => {
  if (!i) return paint;
  const mat = paint.clone();
  mat.emissive.set(0xff9860);
  mat.emissiveIntensity = amount;
  return mat;
});

export function hitFlash(root) {
  const parts = [];
  root.traverse(node => { if (node.isMesh) parts.push(node); });
  let previous = 0;
  return value => {
    const level = Math.min(3, Math.max(0, Math.round(value * 3)));
    if (level !== previous) {
      for (const mesh of parts) mesh.material = flashes[level];
      previous = level;
    }
    return flashes[level];
  };
}

class Batch {
  vertices = [];
  colors = [];

  geometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  color(count, color) {
    tint.setHex(color);
    for (let i = 0; i < count; i++) this.colors.push(tint.r, tint.g, tint.b);
  }

  triangle(a, b, c, color, both = false) {
    this.vertices.push(...a, ...b, ...c);
    if (both) this.vertices.push(...c, ...b, ...a);
    this.color(both ? 6 : 3, color);
  }

  quad(a, b, c, d, color, both = false) {
    this.triangle(a, b, c, color, both);
    this.triangle(c, d, a, color, both);
  }

  shape(source, x, y, z, w, h, d, color, rz = 0, rx = 0, ry = 0) {
    transform.makeRotationFromEuler(rotation.set(rx, ry, rz, 'YXZ'));
    transform.scale(point.set(w, h, d)).setPosition(x, y, z);
    for (let i = 0; i < source.count; i++) {
      point.fromBufferAttribute(source, i).applyMatrix4(transform);
      this.vertices.push(point.x, point.y, point.z);
    }
    this.color(source.count, color);
  }

  box(...args) {
    this.shape(boxSource, ...args);
  }

  // Faceted ellipsoid with radii, in contrast to a box's full dimensions.
  oval(...args) {
    this.shape(stoneSource, ...args);
  }

  // Cross-sections in ascending axis order: [x, y, z, radius1, radius2,
  // optional paint for next span]. Y => X/Z, X => Z/Y, Z => Y/X.
  loft(sections, color, sides = 8, axis = 'y', phase = Math.PI / sides) {
    const rings = sections.map(([x, y, z, r1, r2]) => {
      const ring = [];
      for (let i = 0; i < sides; i++) {
        const angle = phase + i * TAU / sides;
        const a = Math.cos(angle) * r1;
        const b = Math.sin(angle) * r2;
        if (axis === 'y') ring.push([x + a, y, z + b]);
        if (axis === 'x') ring.push([x, y + b, z + a]);
        if (axis === 'z') ring.push([x + b, y + a, z]);
      }
      return ring;
    });
    this.join(rings, color, sections);
  }

  join(rings, color, sections = []) {
    const low = rings[0], high = rings.at(-1);
    for (let i = 1; i < low.length - 1; i++) {
      this.triangle(low[0], low[i], low[i + 1], sections[0]?.[5] ?? color);
      this.triangle(high[0], high[i + 1], high[i], sections.at(-1)?.[5] ?? color);
    }
    for (let k = 1; k < rings.length; k++) {
      const a = rings[k - 1], b = rings[k];
      for (let i = 0; i < a.length; i++) {
        const j = (i + 1) % a.length;
        this.quad(a[i], b[i], b[j], a[j], sections[k - 1]?.[5] ?? color);
      }
    }
  }

  rod(a, b, radius, color, sides = 7, end = radius) {
    const w = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = Math.abs(w.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    u.cross(w).normalize();
    const v = new THREE.Vector3().crossVectors(u, w);
    const rings = [[], []];
    for (let i = 0; i < sides; i++) {
      const angle = i * TAU / sides;
      point.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle));
      rings[0].push([a[0] + point.x * radius, a[1] + point.y * radius, a[2] + point.z * radius]);
      rings[1].push([b[0] + point.x * end, b[1] + point.y * end, b[2] + point.z * end]);
    }
    this.join(rings, color);
  }

  // Chunky hollow wheel, shackle, collar or ring in the XY plane.
  hoop(x, y, z, radius, width, depth, color, sides = 14) {
    const cross = i => {
      const angle = i * TAU / sides;
      return [[radius, -1], [radius - width, -1], [radius - width, 1], [radius, 1]]
        .map(([r, sign]) => [x + r * Math.cos(angle), y + r * Math.sin(angle), z + sign * depth / 2]);
    };
    let last = cross(0);
    for (let i = 1; i <= sides; i++) {
      const next = cross(i);
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4;
        this.quad(last[j], last[k], next[k], next[j], color);
      }
      last = next;
    }
  }
}
