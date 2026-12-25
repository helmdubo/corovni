import { C, geometryFor, group, hitFlash, part } from './models-mesh.js';

const { cos, sin, PI } = Math;
const signs = [-1, 1];

function treasure(b) {
  b.box(0, .225, 0, .57, .4, .84, C.leather);
  b.box(0, .24, 0, .59, .27, .83, C.plank);
  b.loft([
    [0, .42, -.423, .225, .303], [0, .42, .423, .225, .303],
  ], C.wood, 10, 'z', 0);
  b.box(0, .415, 0, .625, .058, .87, C.bright);
  for (const s of signs) {
    const z = s * .32;
    b.loft([
      [0, .42, z - .045, .24, .314], [0, .42, z + .045, .24, .314],
    ], C.gold, 10, 'z', 0);
    b.box(0, .25, z, .604, .4, .09, C.gold);
    b.box(.315 * s, .363, 0, .046, .19, .18, C.bright);
    b.box(.342 * s, .38, 0, .025, .076, .057, C.dark);
  }
  b.box(0, .055, 0, .618, .09, .865, C.brass);
}

export function createChest() {
  const chest = group(null, 'treasure');
  part(chest, 'lockbox', treasure);
  return chest;
}

function wheel(b) {
  b.hoop(0, 0, 0, .80, .064, .24, C.iron, 18);
  b.hoop(0, 0, 0, .748, .131, .255, C.leather, 18);
  b.hoop(0, 0, 0, .714, .064, .26, C.plank, 18);
  for (let i = 0; i < 9; i++) {
    const angle = 2 * PI * i / 9;
    const x = cos(angle), y = sin(angle);
    b.box(x * .38, y * .38, 0, .547, .09, .12, i % 2 ? C.plank : 0xba6030, angle);
    b.box(x * .685, y * .685, 0, .112, .067, .287, C.brass, angle);
  }
  b.rod([0, 0, -.21], [0, 0, .21], .22, C.dark, 9);
  b.rod([0, 0, -.23], [0, 0, .23], .17, C.gold, 9);
  b.rod([0, 0, -.27], [0, 0, .27], .104, C.iron, 6);
  b.rod([0, 0, -.29], [0, 0, .29], .065, C.bright, 6);
}

function lantern(b, x, y, z) {
  b.rod([x, y + .16, z], [x, y + .39, z], .032, C.iron, 5);
  b.loft([
    [x, y - .24, z, .06, .06, C.iron],
    [x, y - .174, z, .165, .165, C.brass],
    [x, y - .13, z, .145, .145, 0xffc42f],
    [x, y + .05, z, .173, .173, 0xfff18f],
    [x, y + .16, z, .16, .16, C.iron],
    [x, y + .19, z, .21, .21, C.iron],
    [x, y + .30, z, .065, .065, C.gold],
  ], C.iron, 6);
  for (const s of signs) {
    b.box(x, y + .02, z + s * .134, .027, .33, .03, C.brass);
  }
}

function baggage(b, side) {
  const z = 1.23 * side;
  if (side > 0) {
    // Bulging cask with two forged hoops and a cork on top.
    const staves = [
      [0, .77, z, .27, .27], [0, 1.07, z, .33, .33],
      [0, 1.25, z, .33, .33], [0, 1.53, z, .27, .27],
    ];
    b.loft(staves, C.plank, 10);
    for (const s of signs) {
      const y = 1.15 + s * .235;
      b.rod([0, y - .045, z], [0, y + .045, z], .326, C.iron, 10);
    }
    b.rod([0, 1.54, z], [0, 1.6, z], .086, C.leather);
  } else {
    b.box(0, 1.155, z, .95, .48, .44, C.leather);
    b.box(0, 1.29, z - .03, 1.03, .21, .51, C.wood);
    for (const s of signs) b.box(s * .29, 1.17, z, .091, .52, .49, C.dark);
  }
  // Canvas bedroll, looped ties, end spirals.
  const y = 1.73;
  b.rod([-.53, y, z], [.53, y, z], .19, C.teal, 9);
  for (const s of signs) {
    b.rod([s * .48, y, z], [s * .54, y, z], .145, C.jade, 9);
    b.rod([s * .49, y, z], [s * .55, y, z], .065, C.fir, 9);
    b.rod([s * .22, y, z], [s * .31, y, z], .203, C.rope, 9);
  }
}

function wall(b, s) {
  for (let i = 0; i < 4; i++) {
    b.box(0, 1.226 + i * .185, 1.058 * s, 4.143, .17, .12, i % 2 ? C.wood : C.plank);
  }
  b.box(0, 1.95, 1.08 * s, 4.34, .083, .17, C.brass);
  b.box(0, 2.03, 1.08 * s, 4.36, .095, .19, C.dark);
  for (const k of signs) {
    for (const xx of [1.99, .711]) {
      b.box(xx * k, 1.555, s * 1.109, .15, 1.025, .113, C.dark);
      for (const yy of [1.17, 1.867]) {
        b.box(xx * k, yy, s * 1.155, .087, .087, .055, C.gold, .785);
      }
    }
  }
  baggage(b, s);
}

function undercarriage(b) {
  b.box(0, .888, 0, 4.22, .245, 1.94, C.dark);
  b.box(0, 1.047, 0, 4.44, .14, 2.27, C.plank);
  b.box(0, 1.112, 0, 4.35, .035, 2.16, C.wood);
  for (const s of signs) {
    b.rod([s * 1.39, .80, -1.31], [s * 1.39, .80, 1.31], .15, C.iron);
    const x = 2.1 * s;
    b.box(x, 1.22, 0, .13, .17, 2.26, C.plank);
    b.box(x, 1.335, 0, .15, .06, 2.31, C.gold);
    for (const k of signs) {
      b.box(x, 1.73, 1.056 * k, .134, 1.24, .131, C.leather);
      b.box(x, 2.324, 1.177 * k, .137, .14, .5, C.dark);
      b.oval(x, 2.427, 1.054 * k, .1, .145, .1, C.gold);
      lantern(b, x, 1.95, 1.366 * k);
      b.rod([x, 2.18, k * 1.13], [x * .755, 2.51, k * 1.23], .037, C.rope);
    }
  }
  wall(b, 1);
  b.box(-2.34, .91, 0, .43, .105, 1.53, C.wood);
  b.box(-2.55, .895, 0, .08, .132, 1.59, C.dark);
  b.box(2.87, 1.1, 0, 2.61, .166, .173, C.leather, .19);
}

// The emblem, armour and damage all follow the same elliptical profile.
const arc = (x, angle, extra = 0) => [
  x, 2.34 + (1.25 + extra) * sin(angle), (1.247 + extra) * cos(angle),
];
const canopyGreen = 0x076e56;

function canopy(b) {
  wall(b, -1);
  b.box(0, 1.86, 0, .09, 1.49, 2.09, C.dark);
  const strip = (a, z, c, height, inner = false) => {
    for (let i = 0; i < 14; i++) {
      const l = PI * i / 14;
      const r = PI * (i + 1) / 14;
      b.quad(arc(a, l, height), arc(z, l, height), arc(z, r, height), arc(a, r, height), c);
      if (inner) b.quad(arc(a, l, height - .054), arc(a, r, height - .054),
        arc(z, r, height - .054), arc(z, l, height - .054), 0xbe8e58);
    }
  };
  strip(-1.618, 1.618, C.white, 0, true);
  strip(-.573, .573, canopyGreen, .018);
  for (const s of signs) {
    for (const [x, w, color, h] of [
      [.538, .035, C.bright, .029], [.646, .039, canopyGreen, .012],
      [.99, .021, 0xe0b885, .01], [1.36, .163, canopyGreen, .011],
      [1.36, .033, C.gold, .018], [1.57, .142, C.leather, .033],
    ]) {
      strip(x * s - w / 2, x * s + w / 2, color, h);
    }
    for (let i = 0; i < 14; i++) {
      const a = PI * i / 14;
      const z = PI * (i + 1) / 14;
      const x = 1.64 * s;
      b.quad(arc(x, a, .033), arc(x, z, .033), arc(x, z, -.084), arc(x, a, -.084), C.plank, true);
      if (i % 2) b.oval(...arc(x, a, -.025), .051, .049, .049, C.bright);
    }
    // Scalloped side valance trimmed in honey gold.
    const z = s * 1.24;
    b.box(0, 2.228, z, 3.27, .255, .063, canopyGreen);
    b.box(0, 2.362, z, 3.29, .055, .092, C.gold);
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * .462, side = s * 1.28;
      const panel = i % 2 ? canopyGreen : 0x139574;
      b.box(x, 2.216, side, .461, .19, .05, panel);
      b.triangle([x - .231, 2.122, side], [x + .231, 2.122, side], [x, 1.926, s * 1.33], panel, true);
      b.oval(x, 1.94, s * 1.33, .05, .073, .05, C.bright);
    }
    // Timber arches.
    for (const k of signs) {
      b.box(1.564 * s, 2.083, k * 1.158, .144, .64, .13, C.dark);
      b.box(1.565 * s, 2.128, k * 1.17, .18, .092, .21, C.gold);
    }
  }
  for (let i = 0; i < 14; i++) {
    b.triangle([0, 2.34, 0], arc(0, PI * i / 14), arc(0, PI * (i + 1) / 14), C.dark, true);
  }

  // Sun and spear-leaf, three copies for side and overhead views.
  for (const center of [.42, PI / 2, PI - .42]) {
    const seal = (r, angle, h = .057) => arc(r * cos(angle), center + r * sin(angle) / 1.25, h);
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6, w = .12;
      b.triangle(seal(.23, a - w), seal(.23, a + w),
        seal(i % 3 ? .327 : .445, a), C.bright, true);
      b.quad(seal(.196, a), seal(.196, a + PI / 6), seal(.135, a + PI / 6), seal(.135, a), C.gold, true);
    }
    b.quad(seal(.155, PI / 2), seal(.083, 0), seal(.155, -PI / 2), seal(.083, PI), C.white, true);
  }
}

// Blacksmith fittings appear as soon as they are forged. Each second level
// adds a separate set, so a lost/late network update is harmless.
function plating(b, level) {
  for (const s of signs) {
    if (level === 1) {
      const x = s * 2.143;
      b.box(x, 1.18, 0, .19, .363, 2.296, C.iron);
      b.box(x, 1.376, 0, .238, .068, 2.338, C.steel);
      b.box(x, 1.002, 0, .236, .046, 2.343, C.gold);
      for (let i = -2; i <= 2; i++) {
        b.box(x + s * .101, 1.19, i * .45, .045, .107, .107, C.gold, 0, .785);
      }
      for (const k of signs) {
        b.box(1.382 * k, 1.778, s * 1.144, 1.285, .288, .12, C.iron);
        b.box(1.382 * k, 1.887, s * 1.211, 1.285, .05, .024, C.steel);
        for (const i of signs) {
          b.box(1.382 * k + i * .476, 1.764, s * 1.22, .101, .101, .04, C.gold, .785);
        }
      }
    } else {
      // Steel stays strengthen the two outside hoops.
      for (let i = 0; i < 14; i++) {
        const a = i * PI / 14, z = (i + 1) * PI / 14;
        const x = 1.531 * s;
        b.quad(arc(x - .115, a, .072), arc(x + .115, a, .072),
          arc(x + .115, z, .072), arc(x - .115, z, .072), i % 2 ? C.iron : C.steel);
        if (i % 2) b.box(...arc(x, a, .093), .093, .112, .121, C.gold, 0, -a);
        for (const k of signs) {
          const xx = x + k * .115;
          b.quad(arc(xx, a, .073), arc(xx, z, .073), arc(xx, z, .012), arc(xx, a, .012), C.iron, true);
        }
      }
    }
  }
}

function springs(b, level) {
  for (const s of signs) {
    if (level === 1) {
      // Layered leaf springs under the runners and turquoise brass clasps.
      for (let i = 0; i < 3; i++) {
        for (const k of signs) {
          b.box(k * (.477 - i * .079), .578 + i * .11, s * .936,
            1.018 - i * .16, .081, .172, i === 1 ? C.iron : C.steel, k * .271);
        }
      }
      b.box(0, .622, s * .936, .17, .411, .234, C.brass);
      for (const k of signs) {
        b.oval(2.123 * s, 2.48, k * 1.054, .144, .253, .144, C.gem);
      }
    } else {
      // The large yoke ornament is visible from almost directly overhead.
      b.rod([4.58, 1.66, s * .028], [4.557, 1.898, s * .341], .071, C.gold, 6, .046);
      b.rod([4.557, 1.898, s * .341], [4.529, 2.093, s * .306], .056, C.bright, 6, .007);
      b.box(4.574, 1.751, s * 1.162, .086, .213, .214, C.jade, 0, .785);
    }
  }
  if (level === 2) {
    b.loft([
      [4.58, 1.661, 0, .059, .062], [4.59, 1.945, 0, .179, .213, C.gem],
      [4.59, 2.263, 0, .007, .01],
    ], C.jade, 6);
  }
}

function spikes(b, level) {
  for (const s of signs) {
    if (level === 1) {
      for (const k of signs) {
        for (const x of [1.041, 1.418, 1.795]) {
          b.rod([k * x, 1.763, s * 1.126], [k * x, 1.753, s * 1.344], .127, C.iron, 6);
          b.rod([k * x, 1.755, s * 1.314], [k * x, 1.84, s * 1.776], .128, C.silver, 6, .01);
        }
      }
    } else {
      for (const z of [-.868, -.473, .473, .868]) {
        b.rod([s * 2.168, 1.177, z], [s * 2.294, 1.188, z], .147, C.iron, 7);
        b.rod([s * 2.281, 1.182, z], [s * 2.731, 1.323, z], .143, C.silver, 7, .011);
      }
    }
  }
}

function tears(b, broken) {
  // Torn, jagged seams across the cloth, darker around the exposed interior.
  for (const s of signs) {
    for (const a of [.469, 1.47, 2.57]) {
      const x = s * (broken ? -.84 : .92);
      const color = broken ? C.black : C.dark;
      const length = .815 + .239 * sin(x * 11 + a * 8);
      const turn = cos(a * 3 + x) > 0 ? 1 : -1;
      const cut = (dx, angle) => arc(x + s * dx * turn, a + angle * length + x * .109, .033);
      const seam = [cut(-.237, -.28), cut(.006, -.124), cut(-.045, -.031),
        cut(.232, .237), cut(.039, .024), cut(.083, -.113)];
      b.triangle(seam[0], seam[1], seam[5], color, true);
      b.quad(seam[1], seam[2], seam[4], seam[5], color, true);
      b.triangle(seam[2], seam[3], seam[4], color, true);
      if (broken) b.triangle(seam[2], seam[4], cut(-.196, .175), color, true);
    }
  }
}

function ox(b, pale) {
  const hide = pale ? 0xb56135 : 0x81402c;
  const mane = pale ? 0x804128 : 0x522a26;
  b.loft([
    [-1, 1.06, 0, .22, .23], [-.82, 1.04, 0, .435, .46],
    [-.28, 1.02, 0, .488, .473], [.205, 1.082, 0, .486, .51],
    [.48, 1.193, 0, .407, .456], [.77, 1.16, 0, .346, .36],
  ], hide, 10, 'x');
  b.loft([
    [-.489, 1.046, 0, .502, .494], [-.354, 1.046, 0, .512, .496],
  ], C.dark, 10, 'x');
  b.loft([
    [.247, 1.108, 0, .5, .539], [.432, 1.15, 0, .49, .545],
  ], C.leather, 10, 'x');
  for (const s of signs) {
    b.box(-.421, 1.16, s * .49, .134, .16, .054, C.gold);
    b.box(.34, 1.17, s * .47, .18, .167, .085, C.brass);
    b.rod([-.43, 1.09, .485 * s], [.36, 1.145, .46 * s], .042, C.rope, 5);
    b.oval(.31, 1.274, s * .45, .108, .118, .095, C.gold);
  }
  b.rod([-1, 1.2, 0], [-1.138, .65, .048], .046, mane, 6);
  b.oval(-1.14, .603, .055, .091, .189, .122, mane);
  // Collar, team blanket and a little brass bell below the throat.
  b.loft([
    [-.975, 1.305, 0, .249, .129], [-.773, 1.328, 0, .384, .208],
    [-.578, 1.32, 0, .392, .197],
  ], C.teal, 7, 'x');
  b.rod([.667, .667, 0], [.651, .96, 0], .139, C.gold, 7, .052);
}

function oxHead(b, pale) {
  const hide = pale ? 0xbe6b39 : 0x854329;
  const tuft = pale ? 0xffdfa1 : 0x522719;
  b.loft([
    [-.28, .085, 0, .272, .265], [-.033, .061, 0, .411, .421],
    [.215, .00, 0, .37, .381], [.445, -.144, 0, .284, .247],
  ], hide, 9, 'x');
  b.loft([
    [.269, -.143, 0, .348, .236], [.536, -.175, 0, .342, .238], [.638, -.202, 0, .27, .162],
  ], 0xf0b37e, 8, 'x');
  b.loft([
    [.242, -.091, 0, .383, .313], [.326, -.105, 0, .369, .3],
  ], C.dark, 8, 'x');
  for (const s of signs) {
    b.oval(.197, .08, s * .318, .105, .131, .071, C.black);
    b.oval(.246, .123, s * .363, .041, .043, .032, C.white);
    b.oval(.623, -.161, .149 * s, .032, .048, .058, C.dark);
    b.oval(-.093, .097, s * .426, .119, .095, .211, hide, 0, s * .25, -s * .315);
    b.oval(-.038, .101, s * .503, .057, .047, .115, 0xd9815e, 0, s * .25, -s * .315);
    b.rod([-.028, .242, s * .222], [.019, .344, s * .477], .132, C.ivory, 7, .096);
    b.rod([.019, .337, s * .466], [.131, .584, s * .577], .103, C.white, 7, .018);
  }
  b.oval(.085, .393, 0, .283, .146, .234, tuft);
  b.oval(.275, .244, 0, .069, .187, .131, tuft, .49);
  b.rod([.626, -.297, -.091], [.626, -.297, .091], .029, C.gold);
}

function oxLeg(b, shoes = 0) {
  b.rod([0, .08, 0], [.028, -.46, 0], .173, 0x834529, 7, .127);
  b.rod([.028, -.43, 0], [.023, -.721, 0], .129, C.ivory, 7, .093);
  b.loft([
    [.05, -.845, 0, .165, .14, shoes ? C.gold : C.dark],
    [.05, -.793, 0, .167, .141],
    [.051, -.743, 0, .163, .14], [.036, -.652, 0, .127, .117],
  ], C.dark);
  if (shoes === 2) b.rod([.032, -.661, 0], [.023, -.57, 0], .148, C.gold, 7);
}

function pennant(b) {
  b.box(-.321, -.243, 0, .66, .476, .036, C.teal);
  for (const s of signs) {
    b.box(-.303, -.236 + s * .221, 0, .687, .044, .053, C.gold);
    b.triangle([-.62, -.477, 0], [-1.21, s > 0 ? .04 : -.454, .14], [-.62, 0, 0], C.teal, true);
  }
  b.box(-.323, -.247, 0, .205, .205, .064, C.bright, .785);
}

// The follow camera looks down the -Z axis at roughly 50 degrees. Trace from
// the player's waist towards it in cart coordinates, accounting for bends in
// the road and the curved roof. Keep the wheels, crates and oxen fully solid.
function coversPlayer(cart, focus) {
  if (!focus) return false;
  const dx = focus.x - cart.position.x, dz = focus.z - cart.position.z;
  if (dz > 1.8 || dz < -4.7 || Math.abs(dx) > 2.7) return false;
  const c = cos(cart.rotation.y), s = sin(cart.rotation.y);
  for (let d = .24; d <= 2.48; d += .12) {
    const x = c * dx - s * (dz + d);
    const z = s * dx + c * (dz + d);
    if (Math.abs(x) > 1.85 || Math.abs(z) > 1.32) continue;
    const y = Math.max(0, 1.02 + 1.16 * d - 2.34);
    if (z * z + y * y < 1.32 ** 2) return true;
  }
  return false;
}

export function createWagon() {
  const root = group(null, 'caravan');
  const bed = group(root, 'suspension');
  part(bed, 'caravan-body', b => {
    undercarriage(b);
    b.rod([-1.923, 1.873, -.878], [-1.923, 4.214, -.878], .046, C.leather, 7, .031);
    b.oval(-1.923, 4.214, -.878, .08, .127, .08, C.gold);
  });
  const hood = part(bed, 'caravan-canopy', canopy);
  const flag = part(bed, 'caravan-pennant', pennant, -1.923, 4.125, -.878);
  const fittings = [plating, springs, spikes].map((build, i) => [1, 2].map(level => {
    const mesh = part(bed, 'fitting-' + i + '-' + level, b => build(b, level));
    mesh.visible = false;
    return mesh;
  }));
  const worn = part(bed, 'torn-cloth', b => tears(b, false));
  const broken = part(bed, 'ripped-cloth', b => tears(b, true));
  worn.visible = broken.visible = false;
  const crates = [];
  for (const [x, y, z] of [
    [-1.724, 1.133, -.46], [1.724, 1.133, .46],
    [-1.724, 1.133, .46], [1.724, 1.133, -.46],
    [1.72, 1.78, -.448], [1.72, 1.78, .448], [-1.72, 1.78, .13],
  ]) crates.push(part(bed, 'lockbox', treasure, x, y, z));

  const wheels = [], bodies = [], heads = [], legs = [];
  for (const s of signs) {
    for (const k of signs) {
      wheels.push(part(root, 'cartwheel', wheel, s * 1.39, .8, k * 1.245));
    }
    const animal = group(root, 'ox', 4.3, 0, .674 * s);
    bodies.push(part(animal, 'hide-' + s, b => ox(b, s > 0)));
    heads.push(part(animal, 'ox-head-' + s, b => oxHead(b, s > 0), .813, 1.198, 0));
    for (const x of signs) for (const z of signs) {
      const leg = part(animal, 'ox-leg-0', oxLeg, x * .516 - .135, .84, z * .246);
      legs.push({ leg, phase: (x * z > 0 ? PI : 0) + s * .56 + x * .285 });
    }
  }
  const yoke = part(root, 'yoke', b => {
    b.box(0, 0, 0, .176, .156, 2.603, C.plank);
    b.box(-.292, -.207, 0, .158, .142, .157, C.wood);
    b.box(-.219, -.144, 0, .845, .139, .162, C.wood, .41);
    for (const s of signs) {
      for (const z of [.199, 1.148]) {
        b.box(0, -.173, s * z, .134, .52, .116, C.leather);
        b.box(0, .014, s * z, .207, .201, .149, C.brass);
        b.box(0, .123, s * z, .103, .065, .106, C.gold);
      }
      b.rod([-.06, -.291, s * 1.143], [-2.671, -.651, s * 1.124], .034, C.rope, 6);
    }
  }, 4.589, 1.66, 0);

  // The second spring tier decorates the yoke and follows the oxen, not the bed.
  const ornament = fittings[1][1];
  root.add(ornament);
  const roof = [hood, worn, broken, ...fittings[0], fittings[2][0]];
  const faded = hood.material.clone();
  faded.transparent = true;
  faded.depthWrite = false;
  const flash = hitFlash(root);
  let previous, roll = 0, walk = 0, shod = 0;
  root.userData.animate = (time, {
    speed = 0, cargo = 7, hit = 0, upgrades, armor = 1, shoes = 0, focus,
  } = {}) => {
    const delta = Math.max(0, Math.min(.15, time - (previous ?? time)));
    previous = time;
    const stride = Math.min(.544, .116 + speed * .226);
    const pace = Math.min(1, speed * 2);
    // The wheels and hooves cover the same travelled distance. The legs
    // take two steps per gait cycle, with a 0.84 m pivot-to-hoof radius.
    roll -= delta * speed / .8;
    walk += delta * speed * PI / (2 * .84 * sin(stride));
    for (const wheel of wheels) wheel.rotation.z = roll;
    for (let i = 0; i < crates.length; i++) crates[i].visible = i < cargo;
    for (let i = 0; i < fittings.length; i++) {
      const level = upgrades?.[i] || 0;
      fittings[i][0].visible = level >= 1;
      fittings[i][1].visible = level >= 2;
    }
    if (shod !== shoes) {
      shod = shoes;
      const hoof = geometryFor('ox-leg-' + shoes, b => oxLeg(b, shoes));
      for (const { leg } of legs) leg.geometry = hoof;
    }
    worn.visible = armor < .49;
    broken.visible = armor <= 0;
    flag.position.y = broken.visible ? 3.387 : 4.125;
    flag.rotation.y = .18 * sin(4.4 * time) + .19 * speed * cos(8 * time);
    bed.position.y = broken.visible ? -.127 : .031 * sin(roll * 6) * speed;
    bed.rotation.x = broken.visible ? .066 : .021 * sin(roll * 4) * speed;
    bed.rotation.z = broken.visible ? .027 : .012 * cos(roll * 5) * speed;
    for (let i = 0; i < bodies.length; i++) {
      const cycle = walk + i * 1.12;
      const breathe = .018 * sin(2.4 * time + i);
      bodies[i].position.y = breathe + .048 * sin(2 * cycle) * speed;
      heads[i].position.y = 1.198 + 1.35 * bodies[i].position.y;
      heads[i].rotation.y = .091 * cos(time * 1.6 + i * 3);
      heads[i].rotation.z = -.046 + breathe * 3 + .115 * speed * sin(cycle);
    }
    for (const { leg, phase } of legs) {
      leg.rotation.z = stride * pace * sin(walk + phase);
      leg.position.y = .84 + .059 * pace * Math.max(0, cos(walk + phase));
    }
    yoke.position.y = 1.66 + .5 * (bodies[0].position.y + bodies[1].position.y);
    ornament.position.y = yoke.position.y - 1.66;
    const paint = flash(hit);
    const alpha = coversPlayer(root, focus) ? .095 : 1;
    faded.opacity += (alpha - faded.opacity) * (delta ? 1 - Math.exp(-delta * 21) : 1);
    faded.emissiveIntensity = paint.emissiveIntensity;
    faded.emissive.copy(paint.emissive);
    for (const piece of roof) piece.material = faded.opacity < .995 ? faded : paint;
  };
  return root;
}
