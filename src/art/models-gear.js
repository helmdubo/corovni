import { C } from './models-mesh.js';

const signs = [-1, 1];

function blade(b, dagger, level) {
  const height = dagger ? .57 : 1.035;
  const width = dagger ? .117 : .125;
  b.rod([0, -.214, 0], [0, .195, 0], .041, C.dark, 6);
  b.oval(0, -.209, 0, .069, .079, .066, C.gold);
  b.rod([-.17, .134, 0], [.17, .134, 0], .047, C.gold, 6);
  b.loft([
    [0, .141, 0, width, .054],
    [.084, height * .84, 0, width * .75, .04],
    [.17, height, 0, .009, .005],
  ], level ? C.bright : C.silver, 4, 'y', 0);
  for (const s of signs) {
    b.rod([0, .154, .053 * s], [.071, height * .803, .034 * s],
      .024, level === 2 ? C.gem : 0x7189a5, 4, .011);
    b.oval(0, .144, .055 * s, .069, .081, .042, dagger ? C.red : C.jade);
  }
}

function sunMace(b) {
  b.rod([-.11, -.273, 0], [.178, .55, 0], .048, C.wood, 7);
  b.oval(-.11, -.275, 0, .061, .088, .061, C.gold);
  b.rod([.088, .27, 0], [.146, .478, 0], .073, C.brass, 7);
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * i / 4;
    const x = Math.cos(a), y = Math.sin(a);
    b.rod([.174 + x * .145, .57 + y * .145, 0],
      [.174 + x * .278, .57 + y * .278, 0], .077, C.gold, 4, .008);
  }
  b.rod([.174, .57, -.107], [.174, .57, .107], .19, C.bright, 8);
  b.rod([.174, .57, -.117], [.174, .57, .117], .131, C.fir, 8);
  b.oval(.174, .57, 0, .112, .137, .16, C.gem);
}

function mallet(b, brute, level) {
  const size = brute ? 1.27 : .93;
  const y = brute ? .689 : .509;
  b.rod([0, -.31, 0], [0, y + .213, 0], .054, C.plank, 7);
  b.rod([0, -.339, 0], [0, -.243, 0], .076, C.gold, 7);
  b.rod([0, .229, 0], [0, .34, 0], .069, C.iron, 7);
  b.box(0, y, 0, .574 * size, .34 * size, .35 * size, C.iron);
  b.box(0, y, 0, .285 * size, .381 * size, .386 * size, C.steel);
  for (const s of signs) {
    b.box(.278 * s * size, y, 0, .085 * size, .38 * size, .395 * size, level ? C.bright : C.silver);
    b.box(.223 * s * size, y, 0, .047 * size, .357 * size, .36 * size, C.gold);
    b.box(0, y, s * .199 * size, .171 * size, .171 * size, .06, C.brass, .785);
    b.box(0, y, s * .225 * size, .129 * size, .129 * size, .03, brute ? C.scarlet : C.bright, .785);
    if (level === 2) b.rod([0, y, s * .272], [0, y, s * .413], .113, C.orange, 5, .012);
  }
}

function axe(b, level) {
  b.rod([0, -.296, 0], [0, .853, 0], .061, C.wood, 7);
  b.rod([0, -.323, 0], [0, -.23, 0], .079, C.gold, 7);
  b.rod([0, .413, 0], [0, .751, 0], .098, C.brass, 7);
  for (const s of signs) {
    const metal = level === 2 ? C.orange : C.steel;
    const edge = level ? C.bright : C.silver;
    const blade = [
      [.026, .581, 0, .085, .119, C.iron], [.237, .583, 0, .095, .177, metal],
      [.348, .596, 0, .066, .266, edge], [.421, .61, 0, .017, .299],
    ];
    if (s < 0) {
      blade.reverse();
      for (const item of blade) item[0] *= -1;
      blade[0][5] = edge;
      blade[1][5] = metal;
      blade[2][5] = C.iron;
    }
    b.loft(blade, C.iron, 8, 'x');
    b.box(0, .607, s * .086, .149, .149, .076, C.gold, .785);
    b.box(0, .607, s * .141, .084, .084, .046, C.red, .785);
  }
  b.rod([0, .773, 0], [0, .916, 0], .09, C.silver, 5, .014);
}

function bow(b, level) {
  for (const s of signs) {
    b.rod([0, 0, 0], [.05, s * .19, 0], .043, C.wood, 7);
    b.rod([.05, s * .182, 0], [-.026, s * .406, 0], .074, level === 2 ? C.gem : C.brass, 6, .051);
    b.rod([-.023, s * .394, 0], [-.217, s * .647, 0], .055, level ? C.bright : C.plank, 6, .021);
    b.rod([-.214, s * .638, 0], [-.116, s * .745, 0], .036, C.bright, 6, .009);
    b.oval(.025, s * .172, 0, .082, .081, .076, C.gold);
  }
  b.rod([-.218, -.65, 0], [-.218, .65, 0], .009, C.white, 4);
  b.rod([-.25, .092, 0], [.463, .092, 0], .019, C.bright, 5);
  b.rod([.411, .092, 0], [.613, .092, 0], .064, C.gem, 4, .001);
}

function crossbow(b, level) {
  b.box(.144, .067, 0, .929, .099, .145, C.wood, .083);
  b.box(.366, .104, 0, .353, .1, .16, C.iron);
  b.box(.24, .14, 0, .105, .131, .174, C.brass);
  b.rod([-.034, .214, 0], [.625, .214, 0], .027, C.ivory, 6);
  b.rod([.625, .214, 0], [.828, .214, 0], .076, level === 2 ? C.orange : C.silver, 4, .002);
  for (const s of signs) {
    b.rod([.459, .159, 0], [.397, .159, .269 * s], .063, C.iron, 5, .052);
    b.rod([.402, .159, .262 * s], [.277, .159, .42 * s], .055, level ? C.bright : C.steel, 5, .026);
    b.rod([.273, .159, .42 * s], [.009, .159, 0], .011, C.rope, 4);
    b.oval(.273, .159, .411 * s, .043, .043, .046, C.gold);
  }
}

function staff(b) {
  b.rod([-.135, -.786, 0], [.127, .78, 0], .045, C.plank, 7);
  b.rod([-.136, -.79, 0], [-.117, -.669, 0], .053, C.gold, 7);
  b.rod([.093, .548, 0], [.13, .765, 0], .073, C.brass, 7, .115);
  for (const s of signs) {
    b.rod([.111, .661, 0], [.127 + s * .217, .866, 0], .072, C.gold, 5, .042);
    b.rod([.127 + s * .217, .858, 0], [.142 + s * .178, 1.043, 0], .048, C.bright, 5, .009);
  }
  b.loft([
    [.137, .777, 0, .02, .02], [.158, .957, 0, .139, .138, C.gem],
    [.186, 1.204, 0, .004, .004],
  ], C.jade, 5);
}

function bomb(b, level) {
  b.oval(.088, .177, 0, .267, .267, .267, C.ink);
  if (level) b.hoop(.088, .177, 0, .273, .041, .083, C.gold, 10);
  b.rod([.092, .372, 0], [.092, .468, 0], .109, C.steel);
  b.rod([.089, .45, 0], [.178, .574, 0], .026, C.rope, 5);
  b.oval(.19, .6, 0, .076, .099, .067, C.orange);
  b.oval(.209, .629, 0, .041, .086, .047, C.bright);
  for (const s of signs) {
    b.box(.087, .168, s * .233, .127, .126, .043, level === 2 ? C.bright : C.scarlet, .785);
  }
}

function shield(b) {
  b.loft([
    [.093, -.48, -.066, .093, .048], [.097, -.227, -.069, .104, .341],
    [.117, .244, -.069, .092, .395], [.129, .391, -.069, .085, .184],
  ], C.gold, 6);
  b.loft([
    [.161, -.396, -.066, .087, .038], [.171, -.217, -.069, .082, .274],
    [.19, .216, -.069, .079, .336], [.198, .348, -.069, .064, .134],
  ], C.fir, 6);
  b.oval(.263, .033, -.069, .069, .241, .11, C.bright);
  b.oval(.31, .041, -.069, .054, .129, .079, C.jade);
}

export function weapon(b, role, side, level) {
  if (side === -1 && role !== 'thief') {
    if (role === 'warden') shield(b);
    return;
  }
  switch (role) {
    case 'driver': sunMace(b); break;
    case 'warden': blade(b, false, level); break;
    case 'smith': mallet(b, false, level); break;
    case 'ranger': bow(b, level); break;
    case 'healer': staff(b); break;
    case 'breaker': axe(b, level); break;
    case 'thief': blade(b, true, level); break;
    case 'sapper': bomb(b, level); break;
    case 'hunter': crossbow(b, level); break;
    case 'brute': mallet(b, true, level); break;
  }
}
