import { ROLES } from '../shared/sim-roles.js';
import { C, geometryFor, group, hitFlash, part } from './models-mesh.js';
import { weapon } from './models-gear.js';
import { createChest } from './models-wagon.js';

export { createWagon, createChest } from './models-wagon.js';

const signs = [-1, 1];
const { sin, cos, PI } = Math;
const roles = {
  driver:  { skin: 0xffba87, hair: 0x763521, cloth: 0x16845c, edge: 0x07573f },
  warden:  { skin: 0xf1a878, hair: 0xf6ab45, cloth: 0x08736c, edge: 0x154449, armor: true },
  smith:   { skin: 0xffb37f, hair: 0xd54b25, cloth: 0x1b9a80, edge: 0x214b43 },
  ranger:  { skin: 0xffc593, hair: 0xffbb43, cloth: 0x0e8157, edge: 0x073e39 },
  healer:  { skin: 0xffcca2, hair: 0xf2f7da, cloth: 0x15a997, edge: 0x116061 },
  breaker: { skin: 0xffab71, hair: 0xe4541d, cloth: 0xd63c34, edge: 0x7d1d26, dwarf: true },
  thief:   { skin: 0xe99369, hair: 0xb54021, cloth: 0xb91f37, edge: 0x56152b, dwarf: true },
  sapper:  { skin: 0xe99568, hair: 0x342526, cloth: 0xe84324, edge: 0x80231f, dwarf: true },
  hunter:  { skin: 0xffac76, hair: 0x8a3823, cloth: 0xa32033, edge: 0x511624, dwarf: true },
  brute:   { skin: 0xe3956f, hair: 0xffedd4, cloth: 0xb52c2f, edge: 0x802033, dwarf: true, armor: true },
};

function glasses(b, y, x, amber = false) {
  b.rod([x, y, -.22], [x, y, .22], .028, C.dark, 6);
  for (const s of signs) {
    const z = s * .151;
    b.rod([x - .07, y, z], [x + .031, y, z], .137, C.brass, 9);
    b.rod([x + .031, y, z], [x + .054, y, z], .119, C.gold, 9);
    b.rod([x + .046, y, z], [x + .067, y, z], .092, amber ? C.orange : C.ink, 9);
    b.oval(x + .068, y + .026, z - .028, .018, .033, .029, amber ? C.white : C.gem);
  }
}

function hood(b, palette) {
  const { cloth, edge, dwarf } = palette;
  b.loft([
    [-.238, -.322, 0, .219, .368],
    [-.181, .022, 0, .344, .479],
    [-.088, .277, 0, .423, .45],
    [-.122, .4, 0, .376, .346],
    [-.291, .471, 0, .266, .221],
    [-.512, .508, 0, .087, .069],
  ], cloth, 9);
  b.rod([-.393, .423, 0], [-.76, .352, 0], .157, cloth, 7, .01);
  for (const s of signs) {
    b.rod([.204, -.297, s * .349], [.24, .209, s * .311], .095, edge, 6, .073);
    b.rod([.253, .195, s * .301], [.349, .347, 0], .064, edge, 6);
    b.rod([.309, .187, s * .291], [.393, .311, 0], .023, dwarf ? C.scarlet : C.gold, 6);
  }
}

function helm(b, palette) {
  const { dwarf, cloth, armor } = palette;
  const trim = armor ? C.gold : C.steel;
  b.loft([
    [-.024, .134, 0, .436, .496, C.iron],
    [-.037, .232, 0, .439, .492],
    [-.053, .383, 0, .337, .382],
    [-.07, .478, 0, .143, .156],
  ], dwarf ? C.iron : C.steel, 10);
  b.loft([
    [-.021, .116, 0, .457, .513],
    [-.023, .197, 0, .458, .511],
  ], trim, 10);
  b.rod([.381, .176, 0], [.218, .409, 0], .058, trim, 5);
  b.rod([.221, .406, 0], [-.026, .478, 0], .059, trim, 5);
  b.box(.42, .204, 0, .058, .187, .187, C.gold, 0, PI / 4);
  b.box(.452, .206, 0, .043, .104, .104, cloth, 0, PI / 4);
  for (const s of signs) {
    b.box(.084, -.014, s * .397, .269, .37, .088, C.iron, -.246);
    b.box(.117, -.026, s * .445, .063, .306, .029, trim, -.246);
    if (!armor) {
      b.rod([0, .243, s * .394], [0, .274, s * .483], .164, C.brass, 8);
      b.rod([0, .267, s * .475], [.008, .331, s * .652], .136, C.ivory, 7, .094);
      b.rod([.008, .329, s * .645], [.009, .489, s * .684], .096, C.white, 7, .061);
      b.rod([.009, .479, s * .684], [.063, .617, s * .6], .067, C.white, 7, .006);
    } else if (dwarf) {
      b.oval(-.089, .517, s * .046, .369, .194, .077, s > 0 ? C.red : C.scarlet, -.12);
      b.oval(-.381, .427, s * .05, .183, .107, .071, C.red, .441);
      b.rod([0, .248, s * .38], [0, .248, s * .495], .115, C.brass, 7);
      b.rod([0, .248, s * .49], [0, .248, s * .51], .071, C.gold, 7);
    } else {
      // Winged gold temples make the guard recognisable from above.
      for (let i = 0; i < 3; i++) {
        b.rod([.076, .181 + i * .053, s * .424],
          [-.165 - .082 * i, .223 + .122 * i, s * (.526 + .044 * i)], .069, i === 1 ? C.gold : C.bright, 5, .01);
      }
    }
  }
}

function elfHead(b, role, palette) {
  const { skin, hair, cloth, edge } = palette;
  const smiling = role === 'smith' || role === 'driver';
  b.loft([
    [.084, -.326, 0, .19, .184],
    [.061, -.193, 0, .301, .31],
    [.044, .098, 0, .33, .367],
    [.016, .238, 0, .259, .29],
  ], skin, 10);
  b.oval(-.164, .027, 0, .301, role === 'driver' ? .366 : .432, .406, hair);
  for (const s of signs) {
    // Long pointed ears angle back, with a smaller warm inner surface.
    b.rod([.034, -.044, .264 * s], [-.175, .153, .721 * s], .142, skin, 6, .011);
    b.rod([.126, -.032, .329 * s], [-.11, .131, .659 * s], .061, 0xf28d65, 5, .004);
    b.oval(.095, -.117, .399 * s, .043, .071, .043, C.gold);
    b.oval(.332, -.022, .14 * s, .046, .074, .045, C.ink);
    b.oval(.368, .005, .145 * s, .014, .021, .015, C.white);
    b.rod([.362, smiling ? .107 : .052, .083 * s], [.304, .087, .206 * s], .023, C.dark, 5, .015);
    b.oval(.292, -.104, .211 * s, .023, .033, .051, 0xf7836a, 0, 0, -s * .38);
    b.oval(.164, .018, s * .308, .113, .245, .077, hair, -.183);
    if (!smiling) b.rod([.37, -.174, 0], [.341, -.169, s * .077], .012, C.dark, 5);
  }
  if (smiling) {
    b.oval(.337, -.171, 0, .038, .051, .109, C.dark);
    b.oval(.36, -.153, 0, .021, .022, .085, C.white);
  }
  b.oval(.359, -.086, 0, .049, .046, .057, 0xffac7f);
  if (role !== 'warden') {
    b.oval(.139, .203, 0, .205, .117, .329, hair);
    b.oval(.293, .153, -.075, .083, .078, .204, hair, 0, .244);
  }
  switch (role) {
    case 'driver':
      b.loft([
        [-.019, .163, 0, .476, .476, edge], [-.018, .224, 0, .465, .447, C.gold],
        [-.033, .254, 0, .435, .414], [-.116, .403, 0, .369, .324],
        [-.416, .458, 0, .218, .147], [-.685, .482, 0, .036, .037],
      ], cloth, 9);
      b.rod([.088, .196, .315], [-.327, .534, .467], .021, C.plank, 5);
      b.oval(-.093, .393, .404, .103, .276, .058, C.white, .872, .307);
      b.oval(-.33, .523, .471, .201, .069, .052, C.ivory, -.076);
      b.oval(.096, .222, .421, .09, .089, .057, C.gold);
      break;
    case 'warden':
      helm(b, palette);
      break;
    case 'smith':
      b.oval(-.337, .159, 0, .279, .254, .279, 0xa63620);
      b.oval(-.435, .369, 0, .194, .203, .207, hair);
      for (const s of signs) {
        b.oval(-.206, -.08, s * .326, .175, .245, .105, hair, -.657);
        b.oval(.092, .087, s * .318, .163, .167, .119, hair, .342);
      }
      b.loft([[-.012, .146, 0, .415, .403], [-.043, .228, 0, .422, .411]], C.leather, 9);
      glasses(b, .228, .322);
      break;
    case 'ranger':
      hood(b, palette);
      b.oval(-.576, .156, 0, .378, .158, .155, hair, -.138);
      b.oval(-.804, .11, 0, .229, .121, .137, C.gold, .431);
      for (const s of signs) {
        b.oval(.278, -.048, s * .276, .059, .245, .075, hair, .253);
        b.oval(.326, -.186, s * .307, .079, .152, .057, C.gold, .52);
      }
      break;
    case 'healer':
      b.loft([
        [-.066, .13, 0, .455, .459], [-.064, .193, 0, .455, .464],
      ], C.gold, 9);
      for (const s of signs) {
        b.oval(-.113, -.181, .328 * s, .172, .316, .087, hair, -.428);
        b.rod([.334, .188, .228 * s], [.265, .382, .334 * s], .065, C.bright, 4, .008);
      }
      b.oval(.375, .213, 0, .066, .209, .132, C.gold);
      b.oval(.422, .224, 0, .053, .134, .083, C.jade);
      break;
  }
}

function dwarfHead(b, role, palette) {
  const { hair, skin, cloth } = palette;
  b.oval(-.06, -.051, 0, .412, .397, .451, hair);
  b.loft([
    [.046, -.329, 0, .234, .291], [.061, -.149, 0, .368, .432],
    [.048, .104, 0, .368, .395], [.018, .256, 0, .292, .317],
  ], skin, 9, 'y', 0);
  if (role === 'thief' || role === 'hunter') hood(b, palette);
  else if (role === 'sapper') {
    b.loft([
      [-.044, .121, 0, .453, .483, C.berry],
      [-.068, .229, 0, .46, .473], [-.121, .354, 0, .329, .31],
    ], cloth, 9);
    for (const s of signs) {
      b.rod([.049, .277, s * .061], [-.227, .556, s * .098], .163, hair, 6, .019);
    }
    glasses(b, .034, .394, true);
  } else helm(b, palette);
  for (const s of signs) {
    b.oval(.38, -.019, s * .158, .06, .076, .048, C.black);
    b.oval(.424, .006, s * .156, .018, .023, .017, C.white);
    if (role !== 'sapper') {
      b.rod([.428, .017, .077 * s], [.312, .12, .279 * s], .047, hair, 6, .04);
    }
  }
  if (role === 'thief') {
    b.loft([
      [.16, -.41, 0, .237, .197], [.146, -.214, 0, .315, .362],
      [.092, -.07, 0, .381, .406],
    ], C.ink, 9, 'y', 0);
    b.oval(.448, -.211, 0, .031, .086, .074, C.red);
    for (const s of signs) {
      b.oval(.284, -.316, s * .247, .083, .155, .088, hair);
      b.rod([.279, -.435, s * .248], [.281, -.368, s * .246], .084, C.gold);
      b.oval(.28, -.458, s * .242, .072, .079, .067, hair);
    }
    return;
  }
  // The nose and swept moustache are intentionally oversize for the distant camera.
  b.oval(.474, -.091, 0, .157, .112, .146, 0xf2815a);
  b.loft([
    [.405, -.638, 0, .077, .085],
    [.343, -.479, 0, .151, .261],
    [.229, -.314, 0, .237, .398],
    [.181, -.162, 0, .225, .384],
  ], hair, 8);
  const grinning = role === 'breaker' || role === 'sapper';
  b.oval(.448, -.277, 0, .068, grinning ? .126 : .073, .201, C.dark);
  b.box(.497, -.258, 0, .028, .047, .193, C.white);
  if (grinning) b.oval(.504, -.332, 0, .021, .032, .087, 0xf48073);
  for (const s of signs) {
    b.oval(.452, -.178, .181 * s, .104, .087, .257, hair, 0, .154 * s, .16 * s);
    b.rod([.424, -.18, .309 * s], [.474, -.069, .496 * s], .075, hair, 6, .006);
    b.oval(.342, -.392, .213 * s, .129, .225, .136, hair, .243, .154 * s);
    if (role === 'breaker' || role === 'brute') {
      b.rod([.379, -.542, .209 * s], [.396, -.463, .201 * s], .107, C.gold, 7);
      b.oval(.389, -.584, s * .204, .096, .101, .093, hair);
    }
  }
}

function quiver(b, y) {
  b.rod([-.29, y - .58, -.116], [-.403, y + .139, -.451], .156, C.leather, 7);
  b.rod([-.386, y + .075, -.427], [-.41, y + .164, -.465], .169, C.gold, 7);
  for (let i = 0; i < 3; i++) {
    const x = i * .083 - .522;
    const z = -.625 - i * .057;
    b.rod([x, y + .09, -.451], [x, y + .617, z], .017, C.plank, 5);
    b.rod([x, y + .449, z + .067], [x, y + .652, z], .064, C.bright, 4, .028);
  }
}

function coat(b, role, palette, hip, shoulder, charm = 0, tools = 0) {
  const { dwarf, armor, cloth, edge } = palette;
  const w = dwarf ? .407 : .318;
  const chest = armor ? C.steel : role === 'healer' ? C.white : cloth;
  const r = dwarf ? .295 : .231;
  b.loft([
    [0, hip - .133, 0, r + .071, w + .059, edge],
    [0, hip - .076, 0, r + .066, w + .05],
    [0, hip + .142, 0, r, w - .024],
    [0, shoulder - .074, 0, r + .018, w + .059],
    [0, shoulder + .111, 0, r * .81, w * .715],
  ], chest);
  b.loft([
    [0, hip + .035, 0, r + .049, w + .039],
    [0, hip + .145, 0, r + .034, w + .029],
  ], C.dark);
  b.box(r + .012, hip + .087, 0, .056, .138, .169, C.gold);
  b.box(r + .048, hip + .087, 0, .027, .08, .104, C.leather);
  b.loft([
    [-.484, hip - .156, 0, .105, w * 1.32, dwarf ? C.scarlet : C.gold],
    [-.451, hip - .098, 0, .099, w * 1.29],
    [-.216, shoulder - .016, 0, .141, w * 1.14],
    [-.067, shoulder + .116, 0, .188, w * .981],
  ], cloth);
  // Faceted heraldry reads even when a player is running away from the camera.
  const emblem = (t, z) => [-.588 + t * .415, hip + t - .053, z];
  const mark = dwarf ? C.orange : C.bright;
  b.quad(emblem(.103, 0), emblem(.311, .105), emblem(.469, 0), emblem(.311, -.105), mark, true);
  for (const s of signs) {
    b.triangle(emblem(.117, .061 * s), emblem(.286, .154 * s), emblem(.311, .262 * s), mark, true);
  }
  b.loft([
    [.004, shoulder - .058, 0, r + .052, w + .097],
    [.008, shoulder + .06, 0, r + .033, w + .053],
  ], edge);
  b.box(r + .061, shoulder, 0, .083, .134, .134, C.gold, 0, PI / 4);
  if (charm) {
    const gem = dwarf ? C.orange : C.gem;
    b.oval(-.472, hip + .245, 0, .073, .137, .086, gem, -.313);
    b.oval(r + .113, shoulder, 0, .05, .077, .061, gem);
    if (charm === 2) for (const s of signs) {
      b.oval(-.488, hip + .196, .211 * s, .061, .096, .066, gem, -.312);
    }
  }
  if (tools) {
    b.box(-.196, hip + .146, -.411, .34, .278, .233, C.leather);
    b.box(-.196, hip + .226, -.411, .368, .06, .251, C.gold);
    for (let i = 0; i < tools + 1; i++) {
      const x = -.302 + .097 * i;
      b.rod([x, hip + .261, -.411], [x - .116, hip + .51, -.482], .023, C.steel, 5);
      b.hoop(x - .117, hip + .501, -.481, .061, .021, .033, C.bright, 7);
    }
  }
  if (role === 'smith') {
    b.box(.244, shoulder - .318, 0, .088, .659, .365, C.leather, .136);
    b.box(.316, hip + .023, 0, .048, .202, .248, C.wood, .133);
    for (const s of signs) b.box(.273, shoulder - .073, s * .135, .061, .061, .047, C.gold);
  }
  if (role === 'ranger' || role === 'hunter') quiver(b, shoulder);
  if (role === 'sapper') {
    b.box(-.414, shoulder - .131, 0, .429, .566, .631, C.wood);
    for (const s of signs) {
      b.box(-.41, shoulder - .108, s * .204, .482, .646, .089, C.dark);
      b.rod([-.471, shoulder + .093, s * .134], [-.517, shoulder + .459, s * .156], .107, C.red, 7);
      b.rod([-.517, shoulder + .459, s * .156], [-.558, shoulder + .511, s * .162], .023, C.rope, 5);
    }
  }
}

function leg(b, palette, hip, level = 0) {
  const { dwarf, armor } = palette;
  const w = dwarf ? .273 : .217;
  b.rod([0, .033, 0], [0, -.284, 0], w * .525, C.ink, 7);
  b.rod([0, -.212, 0], [0, -hip + .093, 0], w * .547, C.leather, 7, w * .46);
  b.rod([0, -.209, 0], [0, -.276, 0], w * .591, level ? C.gold : armor ? C.steel : C.plank, 7);
  b.loft([
    [.051, -hip, 0, w * .839, w * .517, C.dark],
    [.056, -hip + .066, 0, w * .869, w * .559],
    [.043, -hip + .144, 0, w * .769, w * .551],
    [.012, -hip + .189, 0, w * .493, w * .42],
  ], armor ? C.iron : C.leather);
  if (level === 2) {
    b.oval(w * .651, -hip + .097, 0, .113, .081, w * .584, C.bright);
    b.rod([-.066, -.257, 0], [-.258, -.153, 0], .073, C.gold, 4, .009);
  }
}

function arm(b, role, palette, side, mail = 0, might = 0) {
  const { dwarf, armor, cloth } = palette;
  const radius = dwarf ? .156 : .127;
  const upper = [-.297, .246, -.05 * side], elbow = [-.25, -.023, -.023 * side];
  b.rod(upper, elbow, radius, cloth, 7, radius * .812);
  b.oval(...upper, radius * 1.26, radius, radius * 1.35, armor ? C.iron : cloth);
  if (armor || mail) {
    b.oval(-.287, .296, 0, .183, .141, .181, C.steel);
    b.rod([-.297, .267, .102 * side], [-.297, .289, .198 * side], .071, C.gold, 6);
    if (dwarf) b.oval(-.339, .393, .012 * side, .225, .101, .189, C.white);
    if (mail) {
      b.oval(-.274, .315, .054 * side, .224, .169, .217, mail === 2 ? C.gold : C.silver);
      b.oval(-.281, .342, .079 * side, .207, .143, .219, C.iron);
      if (mail === 2) b.box(-.268, .359, .278 * side, .104, .104, .047, C.bright, .785);
    }
  }
  b.rod(elbow, [0, 0, 0], radius * .746, C.leather, 7);
  b.rod([-.16, -.019, 0], [-.078, -.004, 0], radius * .881, C.gold, 7);
  b.oval(0, 0, 0, .127, .134, .123, C.dark);
  weapon(b, role, side, might);
}

export function createCharacter(role) {
  if (!Object.hasOwn(roles, role)) role = 'driver';
  const palette = roles[role];
  const recipes = ROLES.find(r => r.id === role).crafts;
  const { dwarf } = palette;
  const hip = dwarf ? .477 : .596;
  const shoulder = dwarf ? .886 : 1.132;
  const headHeight = dwarf ? 1.286 : 1.548;
  const width = dwarf ? .447 : .355;
  const root = group(null, 'actor-' + role);
  const pose = group(root, 'pose');
  const torso = group(pose, 'coat');
  const tunic = part(torso, role + '-torso-00', b => coat(b, role, palette, hip, shoulder));
  const head = part(torso, role + '-head', b => {
    if (dwarf) dwarfHead(b, role, palette);
    else elfHead(b, role, palette);
  }, 0, headHeight, 0);
  const boots = [], arms = [];
  const shoeKey = 'boot-' + !!dwarf + '-' + !!palette.armor + '-';
  for (const side of signs) {
    boots.push(part(pose, shoeKey + '0', b => leg(b, palette, hip),
      0, hip, (dwarf ? .181 : .149) * side));
    const joint = group(torso, 'shoulder', 0, shoulder, side * width);
    part(joint, role + '-arm-' + side + '-00', b => arm(b, role, palette, side), .297, -.246, side * .05);
    arms.push(joint);
  }
  const chest = createChest();
  chest.visible = false;
  chest.position.set(-.582, shoulder - .364, 0);
  chest.rotation.z = -.182;
  torso.add(chest);
  const flash = hitFlash(root);
  const ranged = role === 'ranger' || role === 'hunter' || role === 'healer';
  const relax = ranged || role === 'sapper' ? -.047 : role === 'driver' ? -.173 : -.368;
  const phase = Object.keys(roles).indexOf(role) * 1.53;
  let previous, cycle = 0, equipment = 0;

  // Swap only parts whose level changed. These cached variants cost no extra
  // draw calls and can be shared by all players in subsequent matches.
  function equip(upgrades) {
    const key = (upgrades?.[0] || 0) + (upgrades?.[1] || 0) * 3 + (upgrades?.[2] || 0) * 9;
    if (equipment === key) return;
    equipment = key;
    const grade = id => upgrades?.[recipes.findIndex(item => item.id === id)] || 0;
    const mail = grade('mail'), might = grade('might'), step = grade('boots');
    const charm = grade('charm'), tools = grade('tools');
    tunic.geometry = geometryFor(role + '-torso-' + charm + tools,
      b => coat(b, role, palette, hip, shoulder, charm, tools));
    for (let i = 0; i < signs.length; i++) {
      const side = signs[i], edge = side > 0 ? might : 0;
      boots[i].geometry = geometryFor(shoeKey + step, b => leg(b, palette, hip, step));
      arms[i].children[0].geometry = geometryFor(role + '-arm-' + side + '-' + mail + edge,
        b => arm(b, role, palette, side, mail, edge));
    }
  }

  root.userData.animate = (time, {
    speed = 0, attack = 0, action = 0, dead = false, carrying = false, hit = 0, upgrades,
  } = {}) => {
    equip(upgrades);
    const dt = Math.min(.15, Math.max(0, time - (previous ?? time)));
    previous = time;
    cycle += dt * (1 + speed * 15);
    const stride = speed * sin(cycle);
    const breath = .018 * sin(time * 2.87 + phase);
    const swing = sin(PI * attack);
    const use = action > 0 ? .5 + .5 * sin(time * 14) : 0;
    const recoil = swing * .25;
    const bob = Math.abs(stride) * .063;

    for (let i = 0; i < 2; i++) {
      const s = signs[i];
      boots[i].rotation.z = .696 * stride * s;
      boots[i].position.y = hip + .103 * speed * Math.max(0, cos(cycle) * s);
      const arm = arms[i];
      arm.rotation.x = .167 * s;
      arm.rotation.z = -.279 * stride * s + breath * 2 + use * .34;
      arm.rotation.y = -.135 * s;
      if (s > 0 || role === 'thief') {
        arm.rotation.z += relax + (ranged ? .17 * swing : .726 * attack - 1.281 * swing);
        arm.rotation.y += ranged ? swing * .275 : s * (.526 * swing - .269 * attack);
      } else {
        arm.rotation.z += .229 * swing;
      }
      if (carrying) arm.rotation.x -= .189 * s;
    }
    torso.position.y = breath + bob - .054 * use;
    torso.rotation.y = .137 * stride + .47 * swing - .221 * attack;
    torso.rotation.z = -.088 * speed - .084 * use + (ranged ? recoil * .38 : -.133 * swing);
    head.rotation.y = -.71 * torso.rotation.y + .061 * sin(time * 1.89 + phase);
    head.rotation.z = -.45 * torso.rotation.z + .032 * sin(time * 2.13 + phase);
    chest.visible = !!carrying && !dead;
    pose.position.y = dead ? .39 : 0;
    pose.rotation.z = dead ? PI * .5 : 0;
    flash(hit);
  };
  return root;
}
