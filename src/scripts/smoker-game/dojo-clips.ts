// Les techniques du dojo, en images-clés : gardes, coups du joueur, réactions du partenaire.
// Repère de chaque combattant : il regarde vers +z. Angles en radians.
//   bras/cuisses : x négatif = levé vers l'avant ; z : écarté (positif côté gauche, négatif côté droit)
//   avant-bras : x négatif = plié vers le haut ; tibias : x positif = plié vers l'arrière
//   colonne/poitrine : x positif = penché en avant, y = rotation du buste
//   racine : y = hauteur du bassin (négatif = plus bas), z = avance, rx = bascule du corps entier
import type { Clip as ClipId } from './dojo-lessons';
import { NEUTRAL, resolve, type Clip, type Key, type Pose, type PoseSpec } from './dojo-rig';

/* ---------- Gardes ---------- */

export const STANCES: Record<'muay' | 'bjj' | 'mma' | 'relax', Pose> = {
  muay: resolve(NEUTRAL, { root: { y: -0.03 }, b: {
    hips: [0, -0.4, 0], spine: [0.04, 0.12, 0], chest: [0.06, 0.18, 0], neck: [0.1, 0, 0], head: [0.05, 0, 0],
    lArm: [-0.95, 0.2, 0.32], lFore: [-1.95, 0, 0], rArm: [-0.8, -0.2, -0.38], rFore: [-2.15, 0, 0],
    lThigh: [-0.3, 0, 0.14], lShin: [0.32, 0, 0], lFoot: [-0.05, 0, 0], rThigh: [0.32, 0, -0.12], rShin: [0.42, 0, 0], rFoot: [0.15, 0, 0],
  } }),
  bjj: resolve(NEUTRAL, { root: { y: -0.14 }, b: {
    hips: [0.25, -0.15, 0], spine: [0.15, 0.05, 0], chest: [0.15, 0.1, 0], neck: [-0.15, 0, 0], head: [-0.1, 0, 0],
    lArm: [-1.0, 0, 0.3], lFore: [-0.7, 0, 0], lHand: [-0.2, 0, 0], rArm: [-0.9, 0, -0.3], rFore: [-0.8, 0, 0],
    lThigh: [-0.75, 0, 0.25], lShin: [0.95, 0, 0], lFoot: [-0.3, 0, 0], rThigh: [-0.35, 0, -0.25], rShin: [0.85, 0, 0], rFoot: [-0.1, 0, 0],
  } }),
  mma: resolve(NEUTRAL, { root: { y: -0.07 }, b: {
    hips: [0.08, -0.3, 0], spine: [0.08, 0.1, 0], chest: [0.12, 0.14, 0], neck: [0.05, 0, 0],
    lArm: [-0.85, 0.15, 0.38], lFore: [-1.75, 0, 0], rArm: [-0.7, -0.15, -0.42], rFore: [-2.0, 0, 0],
    lThigh: [-0.42, 0, 0.16], lShin: [0.55, 0, 0], lFoot: [-0.12, 0, 0], rThigh: [0.2, 0, -0.16], rShin: [0.55, 0, 0], rFoot: [0.1, 0, 0],
  } }),
  relax: resolve(NEUTRAL, { b: { lArm: [0.05, 0, 0.1], rArm: [0.05, 0, -0.1], lFore: [-0.15, 0, 0], rFore: [-0.15, 0, 0], chest: [-0.02, 0, 0] } }),
};

const k = (t: number, p: PoseSpec = {}, e: Key['e'] = 'io', ev?: string): Key => ({ t, p, e, ev });
/** Garde sans les bras (pour le salut, depuis n'importe quelle garde). */
const RELAXED_BODY: PoseSpec = { root: { y: 0, z: 0 }, b: {
  hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [0, 0, 0], head: [0, 0, 0],
  lArm: [0.05, 0, 0.1], rArm: [0.05, 0, -0.1], lFore: [-0.15, 0, 0], rFore: [-0.15, 0, 0], lHand: [0, 0, 0], rHand: [0, 0, 0],
  lThigh: [0, 0, 0.03], rThigh: [0, 0, -0.03], lShin: [0, 0, 0], rShin: [0, 0, 0], lFoot: [0, 0, 0], rFoot: [0, 0, 0],
} };
const merge = (a: PoseSpec, c: PoseSpec): PoseSpec => ({ root: { ...a.root, ...c.root }, b: { ...a.b, ...c.b } });

/** Le salut (rei), du repos à la garde. */
export const BOW: Clip = { keys: [
  k(0, RELAXED_BODY),
  k(0.5, merge(RELAXED_BODY, { b: { spine: [0.35, 0, 0], chest: [0.4, 0, 0], neck: [0.25, 0, 0], head: [0.1, 0, 0] } }), 'io'),
  k(1.0, merge(RELAXED_BODY, { b: { spine: [0.35, 0, 0], chest: [0.4, 0, 0], neck: [0.25, 0, 0], head: [0.1, 0, 0] } })),
  k(1.4, RELAXED_BODY),
  k(2.0, {}, 'io'),
] };
export const NOD: Clip = { keys: [k(0), k(0.25, { b: { neck: [0.35, 0, 0], head: [0.15, 0, 0] } }), k(0.55)] };

/* ---------- Coups du joueur ---------- */

const JAB_HIT: PoseSpec = { root: { z: 0.12 }, b: { hips: [0, -0.55, 0], chest: [0.1, -0.05, 0], lArm: [-1.52, 0.1, 0.06], lFore: [-0.08, 0, 0], lHand: [0, 0, 1.3], neck: [0.1, 0.1, 0], lThigh: [-0.42, 0, 0.12] } };
const CROSS_HIT: PoseSpec = { root: { z: 0.16 }, b: {
  hips: [0, 0.25, 0], spine: [0.08, 0.25, 0], chest: [0.12, 0.35, 0], rArm: [-1.52, -0.1, -0.04], rFore: [-0.06, 0, 0], rHand: [0, 0, -1.3],
  rThigh: [0.15, 0.35, -0.1], rShin: [0.2, 0, 0], rFoot: [0.6, 0, 0], lArm: [-1.0, 0.2, 0.35], lFore: [-2.2, 0, 0],
} };
const MID_HIT: PoseSpec = { root: { y: 0.05 }, b: {
  hips: [0, 0.95, 0], spine: [0, -0.3, 0.2], chest: [-0.2, -0.35, 0.25], rThigh: [-1.25, 0, -1.15], rShin: [0.12, 0, 0], rFoot: [0.7, 0, 0],
  lThigh: [-0.05, 0, 0.1], lShin: [0.15, 0, 0], lFoot: [-0.2, 0, 0], rArm: [0.6, 0, -0.6], rFore: [-0.2, 0, 0], lArm: [-1.0, 0.3, 0.4], lFore: [-2.2, 0, 0], head: [0.1, -0.5, 0],
} };
const TEEP_HIT: PoseSpec = { root: { z: 0.1 }, b: { lThigh: [-1.45, 0, 0.05], lShin: [0.05, 0, 0], lFoot: [0.95, 0, 0], chest: [-0.28, 0.15, 0], spine: [-0.1, 0, 0], rShin: [0.2, 0, 0] } };
const ELBOW_HIT: PoseSpec = { root: { z: 0.3 }, b: {
  hips: [0, 0.35, 0], chest: [0.18, 0.55, 0.05], spine: [0.1, 0.2, 0], rArm: [-1.45, 0.4, 0.25], rFore: [-2.6, 0, 0], rHand: [0, 0, -0.4],
  lArm: [-1.0, 0.2, 0.3], lFore: [-2.2, 0, 0], rThigh: [0.1, 0.3, -0.1], rFoot: [0.5, 0, 0],
} };
const CLINCH: PoseSpec = { root: { z: 0.45 }, b: { chest: [0.3, 0, 0], neck: [0.2, 0, 0], lArm: [-2.0, 0, 0.45], lFore: [-1.3, 0, 0], rArm: [-2.0, 0, -0.45], rFore: [-1.3, 0, 0] } };
const KNEE: PoseSpec = merge(CLINCH, { root: { y: 0.06 }, b: { rThigh: [-1.75, 0, -0.05], rShin: [2.2, 0, 0], rFoot: [0.6, 0, 0], hips: [-0.25, 0, 0], chest: [0.45, 0, 0] } });
const HIGH_HIT: PoseSpec = { root: { y: 0.08 }, b: {
  hips: [0, 1.2, 0], spine: [-0.1, -0.25, 0.25], chest: [-0.35, -0.35, 0.35], rThigh: [-1.55, 0, -1.55], rShin: [0.05, 0, 0], rFoot: [0.8, 0, 0],
  lShin: [0.15, 0, 0], lFoot: [-0.2, 0, 0], rArm: [0.8, 0, -0.8], lArm: [-1.1, 0.3, 0.4], lFore: [-2.2, 0, 0], head: [0.15, -0.6, 0],
} };
const GRIP_REACH: PoseSpec = { root: { z: 0.3 }, b: { lArm: [-1.55, 0, 0.1], lFore: [-0.35, 0, 0], lHand: [0.3, 0, 0], rArm: [-1.2, 0, -0.15], rFore: [-0.6, 0, 0], chest: [0.25, 0, 0] } };
const SHOOT_LOW: PoseSpec = { root: { y: -0.32, z: 0.05 }, b: {
  hips: [0.6, 0, 0], spine: [0.35, 0, 0], chest: [0.3, 0, 0], neck: [-0.4, 0, 0], head: [-0.2, 0, 0],
  lThigh: [-1.3, 0, 0.2], lShin: [1.9, 0, 0], rThigh: [0, 0, -0.2], rShin: [1.4, 0, 0],
  lArm: [-1.2, 0, 0.25], lFore: [-0.4, 0, 0], rArm: [-1.2, 0, -0.25], rFore: [-0.4, 0, 0],
} };
const TOP_KNEEL: PoseSpec = { root: { z: 1.35, y: -0.5 }, b: {
  hips: [0.45, 0, 0], spine: [0.3, 0, 0], chest: [0.4, 0, 0], neck: [-0.2, 0, 0],
  lThigh: [-1.45, 0, 0.3], lShin: [2.4, 0, 0], rThigh: [-0.5, 0, -0.3], rShin: [1.6, 0, 0],
  lArm: [-1.3, 0, 0.3], lFore: [-0.8, 0, 0], rArm: [-1.3, 0, -0.3], rFore: [-0.8, 0, 0],
} };
const BEHIND: PoseSpec = { root: { z: 2.1, ry: Math.PI, y: -0.42 }, b: {
  hips: [0, 0, 0], spine: [0.1, 0, 0], chest: [0.25, 0, 0], neck: [0.1, 0, 0], head: [0.1, 0.4, 0],
  lThigh: [-0.1, 0, 0.25], lShin: [1.6, 0, 0], lFoot: [0.6, 0, 0], rThigh: [-0.1, 0, -0.25], rShin: [1.6, 0, 0], rFoot: [0.6, 0, 0],
  rArm: [-1.45, 0, 0.55], rFore: [-1.9, 0, 0], lArm: [-1.45, 0, -0.55], lFore: [-1.9, 0, 0],
} };
const SQUEEZE = merge(BEHIND, { b: { chest: [0.1, 0, 0], rArm: [-1.4, 0, 0.65], rFore: [-2.15, 0, 0], lArm: [-1.4, 0, -0.65], lFore: [-2.15, 0, 0], hips: [-0.1, 0, 0] } });
const ARMBAR: PoseSpec = { root: { z: 2.1, x: -0.3, ry: 1.57, y: -0.8, rx: -1.35 }, b: {
  hips: [0, 0, 0], spine: [0, 0, 0], chest: [0.1, 0, 0], neck: [0.5, 0, 0],
  lThigh: [-0.55, 0, 0.14], lShin: [0.35, 0, 0], rThigh: [-0.6, 0, -0.14], rShin: [0.45, 0, 0], lFoot: [0.4, 0, 0], rFoot: [0.4, 0, 0],
  lArm: [-2.6, 0, 0.25], lFore: [-0.7, 0, 0], rArm: [-2.6, 0, -0.25], rFore: [-0.7, 0, 0],
} };
const ARMBAR_TIGHT = merge(ARMBAR, { root: { rx: -1.55, y: -0.78 }, b: { lThigh: [-0.35, 0, 0.12], rThigh: [-0.4, 0, -0.12], lShin: [0.2, 0, 0], rShin: [0.25, 0, 0], lFore: [-1.25, 0, 0], rFore: [-1.25, 0, 0], lArm: [-2.9, 0, 0.2], rArm: [-2.9, 0, -0.2] } });
const SPRAWL: PoseSpec = { root: { y: -0.62, z: -0.1 }, b: {
  hips: [1.1, 0, 0], spine: [0.1, 0, 0], chest: [0.2, 0, 0], neck: [-0.6, 0, 0],
  lThigh: [0.2, 0, 0.25], lShin: [0.1, 0, 0], lFoot: [0.9, 0, 0], rThigh: [0.2, 0, -0.25], rShin: [0.1, 0, 0], rFoot: [0.9, 0, 0],
  lArm: [-1.3, 0, 0.3], lFore: [-0.2, 0, 0], rArm: [-1.3, 0, -0.3], rFore: [-0.2, 0, 0],
} };
const MOUNT: PoseSpec = { root: { z: 1.5, y: -0.55 }, b: {
  hips: [0.15, 0, 0], spine: [0.1, 0, 0], chest: [0.25, 0, 0], neck: [0.2, 0, 0],
  lThigh: [-1.0, 0, 0.7], lShin: [2.3, 0, 0], rThigh: [-1.0, 0, -0.7], rShin: [2.3, 0, 0],
  rArm: [-2.5, 0, -0.2], rFore: [-0.6, 0, 0], lArm: [-1.4, 0, 0.3], lFore: [-1.4, 0, 0],
} };
const POUND = merge(MOUNT, { b: { rArm: [-1.0, 0, -0.1], rFore: [-0.1, 0, 0], chest: [0.55, 0.2, 0] } });

export type Effector = 'lHand' | 'rHand' | 'lFoot' | 'rFoot' | 'rKnee' | 'rElbow' | 'chest' | 'head';
export type Shot = 'side' | 'ots' | 'rev' | 'low' | 'hero' | 'top' | 'wide' | 'orbit';
export type Reaction =
  | 'headSnap' | 'bodyFold' | 'bodyPush' | 'pulled' | 'clinched' | 'swept' | 'takedown' | 'thrown'
  | 'chokedKneel' | 'tapGround' | 'shoot' | 'flattened' | 'mounted' | 'ko'
  | 'block' | 'evade' | 'stuffed' | 'escape';

export interface Move3D {
  player: Clip;
  contact: number;        // instant du premier impact dans le clip (s)
  effector: Effector;     // où placer les effets d'impact
  hit: Reaction;          // réaction du partenaire si réussi
  miss: Reaction;         // … si raté
  pre?: Reaction;         // le partenaire bouge dès le début (prises au sol, sprawl)
  fx: 'strike' | 'heavy' | 'slam' | 'sub';
  shots: Shot[];
  cut?: boolean;          // changement de plan sec (téléportation au sol, dans le dos…)
}

const strike = (load: PoseSpec, hit: PoseSpec, contact: number, recover: number): Clip => ({ keys: [
  k(0), k(contact * 0.5, load, 'in'), k(contact, hit, 'snap', 'hit'), k(contact + 0.08, hit), k(contact + recover, {}, 'io'),
] });

export const MOVES_3D: Record<ClipId, Move3D> = {
  jab: { player: strike({ b: { chest: [0.06, 0.05, 0], lArm: [-0.9, 0.2, 0.25], lFore: [-2.05, 0, 0] } }, JAB_HIT, 0.13, 0.26), contact: 0.13, effector: 'lHand', hit: 'headSnap', miss: 'evade', fx: 'strike', shots: ['side', 'ots', 'rev'] },
  cross: { player: strike({ b: { chest: [0.06, -0.3, 0], rArm: [-0.85, -0.2, -0.3] } }, CROSS_HIT, 0.15, 0.3), contact: 0.15, effector: 'rHand', hit: 'headSnap', miss: 'block', fx: 'strike', shots: ['side', 'rev', 'hero'] },
  middleKick: { player: { keys: [
    k(0), k(0.1, { root: { z: 0.05, y: 0.02 }, b: { hips: [0, -0.2, 0], lFoot: [-0.1, 0.5, 0], rThigh: [-0.4, 0, -0.3], rShin: [1.4, 0, 0], rArm: [0.2, -0.2, -0.5], rFore: [-0.6, 0, 0] } }, 'in'),
    k(0.22, MID_HIT, 'snap', 'hit'), k(0.32, MID_HIT), k(0.62, {}, 'io'),
  ] }, contact: 0.22, effector: 'rFoot', hit: 'bodyFold', miss: 'block', fx: 'heavy', shots: ['low', 'side', 'rev'] },
  teep: { player: { keys: [
    k(0), k(0.1, { root: { y: 0.02 }, b: { lThigh: [-1.45, 0, 0.08], lShin: [1.9, 0, 0], lFoot: [0.2, 0, 0], chest: [-0.1, 0.1, 0] } }, 'in'),
    k(0.19, TEEP_HIT, 'snap', 'hit'), k(0.27, TEEP_HIT), k(0.55, {}, 'io'),
  ] }, contact: 0.19, effector: 'lFoot', hit: 'bodyPush', miss: 'evade', fx: 'heavy', shots: ['side', 'hero'] },
  elbow: { player: strike({ root: { z: 0.1 }, b: { rArm: [-1.1, -0.4, -0.9], rFore: [-2.6, 0, 0], chest: [0.08, -0.25, 0] } }, ELBOW_HIT, 0.17, 0.36), contact: 0.17, effector: 'rElbow', hit: 'headSnap', miss: 'block', fx: 'heavy', shots: ['ots', 'low', 'side'] },
  clinchKnee: { player: { loop: [0.3, 0.75], keys: [
    k(0), k(0.15, CLINCH), k(0.3, CLINCH), k(0.45, KNEE, 'snap', 'hit'), k(0.6, CLINCH, 'io'), k(0.75, CLINCH), k(0.95, {}, 'io'),
  ] }, contact: 0.45, effector: 'rKnee', hit: 'clinched', miss: 'escape', fx: 'heavy', shots: ['low', 'side', 'orbit'] },
  highKick: { player: { keys: [
    k(0), k(0.12, { b: { rThigh: [-0.6, 0, -0.4], rShin: [1.6, 0, 0], rArm: [0.4, -0.2, -0.5], lFoot: [-0.1, 0.4, 0], chest: [0, -0.2, 0] } }, 'in'),
    k(0.27, HIGH_HIT, 'snap', 'hit'), k(0.42, merge(HIGH_HIT, { root: { y: 0.04 }, b: { hips: [0, 1.7, 0], rThigh: [-0.9, 0, -1.0], rShin: [0.8, 0, 0] } }), 'out'), k(0.95, {}, 'io'),
  ] }, contact: 0.27, effector: 'rFoot', hit: 'ko', miss: 'evade', fx: 'heavy', shots: ['low'] },

  grip: { player: { keys: [
    k(0), k(0.1, GRIP_REACH, 'out'), k(0.18, merge(GRIP_REACH, { b: { lHand: [0.9, 0, 0], rHand: [0.9, 0, 0] } }), 'snap', 'hit'),
    k(0.36, { root: { z: 0.1 }, b: { chest: [0.05, 0.2, 0], lArm: [-1.0, 0, 0.2], lFore: [-1.5, 0, 0], rArm: [-0.9, 0, -0.25], rFore: [-1.4, 0, 0] } }, 'io'), k(0.65, {}, 'io'),
  ] }, contact: 0.18, effector: 'lHand', hit: 'pulled', miss: 'evade', fx: 'strike', shots: ['side', 'ots'] },
  sleeve: { player: { keys: [
    k(0), k(0.1, { root: { z: 0.25 }, b: { rArm: [-1.2, 0, -0.05], rFore: [-0.4, 0, 0], chest: [0.25, -0.2, 0] } }, 'out'),
    k(0.18, { root: { z: 0.25 }, b: { rArm: [-1.2, 0, -0.05], rFore: [-0.5, 0, 0], rHand: [0.9, 0, 0], chest: [0.25, -0.2, 0] } }, 'snap', 'hit'),
    k(0.38, { root: { z: 0.05 }, b: { rArm: [-0.5, 0, -0.3], rFore: [-1.2, 0, 0], chest: [0.3, -0.35, 0] } }, 'io'), k(0.65, {}, 'io'),
  ] }, contact: 0.18, effector: 'rHand', hit: 'pulled', miss: 'evade', fx: 'strike', shots: ['side', 'rev'] },
  footSweep: { player: { keys: [
    k(0), k(0.12, { root: { z: 0.38 }, b: { lArm: [-1.4, 0, 0.15], lFore: [-0.6, 0, 0], rArm: [-1.1, 0, -0.1], rFore: [-0.7, 0, 0], chest: [0.15, 0, 0] } }, 'io'),
    k(0.26, { root: { z: 0.38 }, b: { rThigh: [-0.55, 0, 0.45], rShin: [0.05, 0, 0], rFoot: [0.9, 0.6, 0], chest: [0.05, 0.45, 0], hips: [0, 0.35, 0], lArm: [-0.9, 0, 0.4], lFore: [-1.5, 0, 0], rArm: [-1.4, 0, -0.3] } }, 'snap', 'hit'),
    k(0.55, { root: { z: 0.4, y: -0.15 }, b: { chest: [0.55, 0.3, 0], spine: [0.3, 0, 0], rThigh: [-0.2, 0, 0.1], rShin: [0.4, 0, 0], lArm: [-0.6, 0, 0.2], rArm: [-0.7, 0, -0.2] } }, 'io'),
    k(1.1, {}, 'io'),
  ] }, contact: 0.26, effector: 'rFoot', hit: 'swept', miss: 'stuffed', fx: 'slam', shots: ['side', 'wide'] },
  doubleLeg: { player: { stay: true, keys: [
    k(0), k(0.14, SHOOT_LOW, 'in'),
    k(0.32, { root: { z: 0.95, y: -0.38 }, b: { hips: [0.6, 0, 0], spine: [0.35, 0, 0], chest: [0.3, 0, 0], neck: [-0.4, 0, 0], lThigh: [-1.0, 0, 0.2], lShin: [1.75, 0, 0], rThigh: [0.4, 0, -0.2], rShin: [1.0, 0, 0], lArm: [-1.0, 0, -0.35], lFore: [-1.2, 0, 0], rArm: [-1.0, 0, 0.35], rFore: [-1.2, 0, 0] } }, 'snap', 'hit'),
    k(0.55, { root: { z: 1.25, y: -0.22 }, b: { hips: [0.35, 0, 0], chest: [0.2, 0, 0], lThigh: [-0.7, 0, 0.2], lShin: [1.0, 0, 0], rThigh: [0.3, 0, -0.2], rShin: [0.6, 0, 0], lArm: [-1.0, 0, -0.35], lFore: [-1.2, 0, 0], rArm: [-1.0, 0, 0.35], rFore: [-1.2, 0, 0] } }, 'out'),
    k(0.9, TOP_KNEEL, 'io'),
  ] }, contact: 0.32, effector: 'chest', hit: 'takedown', miss: 'stuffed', fx: 'slam', shots: ['side', 'low'] },
  hipThrow: { player: { keys: [
    k(0), k(0.18, { root: { z: 1.15, ry: Math.PI, y: -0.25 }, b: { hips: [0.2, 0, 0], lThigh: [-0.6, 0, 0.25], lShin: [1.0, 0, 0], rThigh: [-0.6, 0, -0.25], rShin: [1.0, 0, 0], rArm: [-1.2, 0, 0.9], lArm: [-1.4, 0, 0.2], lFore: [-0.9, 0, 0] } }, 'io'),
    k(0.3, { root: { z: 1.15, ry: Math.PI, y: -0.32 }, b: { hips: [0.35, 0, 0], lThigh: [-0.6, 0, 0.25], lShin: [1.1, 0, 0], rThigh: [-0.6, 0, -0.25], rShin: [1.1, 0, 0], rArm: [-1.2, 0, 0.9], lArm: [-1.4, 0, 0.2], lFore: [-0.9, 0, 0] } }, 'snap', 'hit'),
    k(0.6, { root: { z: 1.15, ry: Math.PI, y: -0.2 }, b: { chest: [1.0, 0.3, 0], spine: [0.4, 0, 0], lArm: [-0.8, 0, 0.9], rArm: [-1.6, 0, -0.6] } }, 'out'),
    k(0.95, { root: { z: 1.15, ry: Math.PI, y: -0.3 }, b: { chest: [0.6, 0, 0], spine: [0.25, 0, 0], lArm: [-0.6, 0, 0.3], rArm: [-0.6, 0, -0.3] } }, 'io'),
    k(1.4, { root: { z: 1.15, ry: Math.PI } }, 'io'),
  ], stay: true }, contact: 0.3, effector: 'chest', hit: 'thrown', miss: 'stuffed', fx: 'slam', shots: ['side', 'wide'] },
  rearChoke: { player: { loop: [0.3, 0.7], keys: [
    k(0, BEHIND), k(0.12, BEHIND), k(0.3, BEHIND, 'io', 'hit'), k(0.5, SQUEEZE, 'io'), k(0.7, BEHIND, 'io'), k(0.95, SQUEEZE, 'io'), k(1.3, SQUEEZE),
  ], stay: true, down: true }, contact: 0.3, effector: 'head', pre: 'chokedKneel', hit: 'chokedKneel', miss: 'escape', fx: 'sub', shots: ['orbit', 'side'], cut: true },
  armbar: { player: { stay: true, down: true, keys: [
    k(0, ARMBAR), k(0.15, ARMBAR), k(0.45, ARMBAR), k(0.6, ARMBAR_TIGHT, 'snap', 'hit'), k(1.6, ARMBAR_TIGHT),
  ] }, contact: 0.6, effector: 'chest', pre: 'tapGround', hit: 'tapGround', miss: 'escape', fx: 'sub', shots: ['top'], cut: true },
  sprawl: { player: { keys: [
    k(0), k(0.16, { root: { y: -0.05 }, b: { chest: [0.2, 0, 0] } }, 'in'), k(0.28, SPRAWL, 'snap', 'hit'), k(0.6, SPRAWL), k(1.0, {}, 'io'),
  ] }, contact: 0.28, effector: 'chest', pre: 'shoot', hit: 'flattened', miss: 'takedown', fx: 'slam', shots: ['side', 'low'] },
  groundPound: { player: { loop: [0.25, 0.55], stay: true, down: true, keys: [
    k(0, MOUNT), k(0.1, MOUNT), k(0.25, MOUNT), k(0.38, POUND, 'snap', 'hit'), k(0.55, MOUNT, 'io'), k(0.8, MOUNT),
  ] }, contact: 0.38, effector: 'rHand', pre: 'mounted', hit: 'mounted', miss: 'escape', fx: 'heavy', shots: ['top', 'orbit'], cut: true },
  superman: { player: { keys: [
    k(0), k(0.1, { root: { y: 0.02 }, b: { rThigh: [0.5, 0, -0.1], rShin: [1.5, 0, 0], rArm: [-0.4, 0, -0.4], rFore: [-1.6, 0, 0], chest: [-0.1, 0, 0] } }, 'in'),
    k(0.22, { root: { y: 0.3, z: 0.45 }, b: { hips: [0.3, 0, 0], rThigh: [0.7, 0, 0], rShin: [0.6, 0, 0], lThigh: [-0.4, 0, 0], lShin: [0.9, 0, 0], rArm: [-1.0, 0, -0.3] } }, 'out'),
    k(0.3, { root: { y: 0.22, z: 0.65 }, b: { rArm: [-1.58, 0, -0.05], rFore: [-0.05, 0, 0], rHand: [0, 0, -1.3], lArm: [0.6, 0, 0.3], lFore: [-0.4, 0, 0], chest: [0.25, 0.35, 0], rThigh: [0.7, 0, 0], lThigh: [-0.4, 0, 0], lShin: [0.9, 0, 0] } }, 'snap', 'hit'),
    k(0.55, { root: { z: 0.7, y: -0.05 }, b: { rThigh: [0.3, 0, 0], lThigh: [-0.6, 0, 0], lShin: [0.8, 0, 0] } }, 'io'), k(1.0, {}, 'io'),
  ] }, contact: 0.3, effector: 'rHand', hit: 'ko', miss: 'evade', fx: 'heavy', shots: ['hero', 'low'] },
};

/** Version ratée d'un coup : la frappe part dans le vide et le combattant se rattrape. */
export function missClip(m: Move3D): Clip {
  const keys: Clip['keys'] = m.player.keys.filter((x) => x.t <= m.contact).map((x) => ({ ...x, ev: undefined }));
  const hit = keys.at(-1)!.p;
  keys.push(k(m.contact + 0.14, merge(hit, { root: { ...hit.root, z: (hit.root?.z ?? 0) + 0.15 }, b: { chest: [0.4, 0, 0], neck: [0.2, 0, 0] } }), 'out'));
  keys.push(k(m.contact + 0.55, {}, 'io'));
  return { keys };
}

/* ---------- Réactions du partenaire ---------- */

const LYING: PoseSpec = { root: { y: -0.82, rx: -1.5 }, b: { hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [0.4, 0, 0] } };
const KNEEL: PoseSpec = { root: { y: -0.43 }, b: { hips: [0, 0, 0], spine: [0, 0, 0], lThigh: [0, 0, 0.15], lShin: [1.6, 0, 0], rThigh: [0, 0, -0.15], rShin: [1.6, 0, 0], lFoot: [0.6, 0, 0], rFoot: [0.6, 0, 0] } };
const CHOKED = merge(KNEEL, { b: { chest: [-0.15, 0, 0], neck: [-0.3, 0, 0], lArm: [-2.3, 0, 0.4], lFore: [-1.4, 0, 0], rArm: [-2.3, 0, -0.4], rFore: [-1.4, 0, 0] } });
const TAP_A = merge(CHOKED, { b: { rArm: [-1.4, 0, -0.9], rFore: [-0.6, 0, 0] } });
const TAP_B = merge(CHOKED, { b: { rArm: [-1.4, 0, -0.5], rFore: [-0.6, 0, 0] } });
const ARM_TRAPPED = merge(LYING, { root: { z: 0.05 }, b: { rArm: [-3.0, 0, 0], rFore: [-0.1, 0, 0], lArm: [-1.0, 0, 0.9], lThigh: [-0.4, 0, 0.3], lShin: [0.8, 0, 0], rThigh: [-0.2, 0, -0.2], rShin: [0.3, 0, 0] } });
const GROUND_TAP_A = merge(ARM_TRAPPED, { b: { lArm: [-0.4, 0, 1.3], neck: [0.6, 0, 0] } });
const GROUND_TAP_B = merge(ARM_TRAPPED, { b: { lArm: [-0.4, 0, 1.0], neck: [0.6, 0, 0] } });
const COVER = merge(LYING, { b: { lArm: [-2.4, 0, -0.3], lFore: [-2.3, 0, 0], rArm: [-2.4, 0, 0.3], rFore: [-2.3, 0, 0], lThigh: [-0.3, 0, 0.3], lShin: [0.8, 0, 0], rThigh: [-0.3, 0, -0.3], rShin: [0.8, 0, 0] } });

export const REACTIONS: Record<Reaction, Clip> = {
  headSnap: { keys: [k(0), k(0.07, { root: { z: -0.18 }, b: { neck: [-0.35, 0.45, 0.15], head: [-0.3, 0.3, 0.1], chest: [-0.25, 0.25, 0], lArm: [-0.6, 0, 0.6], lFore: [-1.2, 0, 0] } }, 'snap'), k(0.2, { root: { z: -0.25 }, b: { neck: [-0.2, 0.3, 0], chest: [-0.15, 0.15, 0] } }, 'io'), k(0.55, {}, 'io')] },
  bodyFold: { keys: [k(0), k(0.08, { root: { z: -0.22, y: -0.06 }, b: { spine: [0.35, 0, 0], chest: [0.45, 0, 0], neck: [0.3, 0, 0], lArm: [-0.4, 0, 0.2], lFore: [-1.8, 0, 0], rArm: [-0.5, 0, -0.2], rFore: [-1.9, 0, 0], lShin: [0.6, 0, 0] } }, 'snap'), k(0.35, { root: { z: -0.25 }, b: { chest: [0.2, 0, 0] } }, 'io'), k(0.75, {}, 'io')] },
  bodyPush: { keys: [k(0), k(0.08, { root: { z: -0.35 }, b: { chest: [-0.35, 0, 0], spine: [-0.15, 0, 0], lArm: [-0.8, 0, 0.9], rArm: [-0.8, 0, -0.9] } }, 'snap'), k(0.35, { root: { z: -0.75 }, b: { chest: [-0.1, 0, 0] } }, 'out'), k(0.9, {}, 'io')] },
  pulled: { keys: [k(0), k(0.1, { root: { z: 0.15 }, b: { chest: [0.35, 0, 0], neck: [0.25, 0, 0], lArm: [-0.5, 0, 0.2] } }, 'out'), k(0.5, {}, 'io')] },
  clinched: { loop: [0.0, 0.45], keys: [k(0, { root: { z: 0.2 }, b: { chest: [0.5, 0, 0], neck: [0.5, 0, 0], lArm: [-1.3, 0, 0.1], lFore: [-1.0, 0, 0], rArm: [-1.3, 0, -0.1], rFore: [-1.0, 0, 0] } }), k(0.05, { root: { z: 0.2, y: -0.06 }, b: { chest: [0.85, 0, 0], spine: [0.3, 0, 0], neck: [0.6, 0, 0], lShin: [0.6, 0, 0], lArm: [-1.1, 0, 0.1], rArm: [-1.1, 0, -0.1] } }, 'snap'), k(0.3, { root: { z: 0.2 }, b: { chest: [0.5, 0, 0], neck: [0.5, 0, 0], lArm: [-1.3, 0, 0.1], lFore: [-1.0, 0, 0], rArm: [-1.3, 0, -0.1], rFore: [-1.0, 0, 0] } }, 'io'), k(0.45, { root: { z: 0.2 }, b: { chest: [0.5, 0, 0], neck: [0.5, 0, 0], lArm: [-1.3, 0, 0.1], lFore: [-1.0, 0, 0], rArm: [-1.3, 0, -0.1], rFore: [-1.0, 0, 0] } }), k(0.75, {}, 'io')] },
  swept: { stay: true, down: true, keys: [k(0), k(0.08, { root: { y: -0.05 }, b: { lThigh: [-0.9, 0, 0.3], lShin: [0.1, 0, 0], chest: [-0.2, 0, 0], lArm: [-1.2, 0, 1.0], rArm: [-1.2, 0, -1.0] } }, 'snap'), k(0.3, { root: { y: -0.5, rx: -0.8 }, b: { lThigh: [-1.2, 0, 0.3], rThigh: [-0.8, 0, 0], lArm: [-1.6, 0, 1.0], rArm: [-1.6, 0, -1.0] } }, 'in'), k(0.48, merge(LYING, { root: { z: -0.35 }, b: { lThigh: [-0.3, 0, 0.2], rThigh: [-0.5, 0, -0.2], lShin: [0.6, 0, 0], rShin: [0.3, 0, 0], lArm: [-2.5, 0, 0.6], rArm: [-2.0, 0, -0.6] } }), 'in', 'land'), k(0.9, merge(LYING, { root: { z: -0.35 }, b: { lThigh: [-0.5, 0, 0.2], rThigh: [-0.3, 0, -0.2], lShin: [0.9, 0, 0], rShin: [0.5, 0, 0], lArm: [-2.2, 0, 0.6], rArm: [-2.0, 0, -0.6] } }), 'io')] },
  takedown: { stay: true, down: true, keys: [k(0), k(0.12, { root: { z: 0.1 }, b: { chest: [-0.35, 0, 0], neck: [-0.3, 0, 0], lArm: [-1.5, 0, -0.2], lFore: [-1.0, 0, 0], rArm: [-1.5, 0, 0.2], rFore: [-1.0, 0, 0] } }, 'out'), k(0.25, { root: { y: 0.1, rx: -0.5, z: -0.1 }, b: { lThigh: [-0.5, 0, 0], rThigh: [-0.6, 0, 0], lShin: [0.4, 0, 0], lArm: [-1.8, 0, 0.3], rArm: [-1.8, 0, -0.3] } }, 'io'), k(0.52, merge(LYING, { root: { z: -0.5 }, b: { lThigh: [-0.5, 0, 0.35], lShin: [1.0, 0, 0], rThigh: [-0.6, 0, -0.35], rShin: [1.1, 0, 0], lArm: [-2.0, 0, 0.4], lFore: [-1.2, 0, 0], rArm: [-2.0, 0, -0.4], rFore: [-1.2, 0, 0] } }), 'in', 'land')] },
  thrown: { stay: true, down: true, keys: [k(0), k(0.15, { root: { z: 0.3, rx: 0.4 }, b: { chest: [0.6, 0, 0], lArm: [-1.2, 0, 0.3], rArm: [-1.2, 0, -0.3] } }, 'io'), k(0.35, { root: { z: 0.9, y: 0.6, rx: 2.2 }, b: { lThigh: [-0.8, 0, 0.2], rThigh: [-0.6, 0, -0.2], lArm: [-2.2, 0, 0.8], rArm: [-2.2, 0, -0.8] } }, 'out'), k(0.62, { root: { z: 1.6, y: -0.8, rx: 4.68 }, b: { lArm: [-2.5, 0, 0.8], rArm: [-2.5, 0, -0.8], lThigh: [-0.4, 0, 0.2], lShin: [0.5, 0, 0], rThigh: [-0.2, 0, -0.2], neck: [0.4, 0, 0] } }, 'in', 'land'), k(1.0, { root: { z: 1.6, y: -0.82, rx: 4.71 }, b: { lArm: [-2.6, 0, 0.6], rArm: [-2.4, 0, -0.7], lThigh: [-0.5, 0, 0.2], lShin: [0.8, 0, 0], neck: [0.4, 0, 0] } }, 'io')] },
  chokedKneel: { loop: [0.3, 0.7], stay: true, down: true, keys: [k(0, CHOKED), k(0.3, CHOKED), k(0.5, merge(CHOKED, { b: { chest: [-0.25, 0.2, 0] } }), 'io'), k(0.7, CHOKED, 'io'), k(0.82, TAP_A, 'snap', 'tap'), k(0.94, TAP_B), k(1.06, TAP_A, 'snap', 'tap'), k(1.3, TAP_B)] },
  tapGround: { stay: true, down: true, keys: [k(0, ARM_TRAPPED), k(0.6, merge(ARM_TRAPPED, { b: { neck: [0.6, 0, 0], chest: [0.15, 0, 0] } }), 'snap'), k(0.8, GROUND_TAP_A, 'snap', 'tap'), k(0.92, GROUND_TAP_B), k(1.04, GROUND_TAP_A, 'snap', 'tap'), k(1.16, GROUND_TAP_B), k(1.28, GROUND_TAP_A, 'snap', 'tap'), k(1.5, GROUND_TAP_B)] },
  shoot: { keys: [k(0), k(0.24, { root: { y: -0.3, z: 0.25 }, b: { hips: [0.5, 0, 0], chest: [0.4, 0, 0], lThigh: [-1.0, 0, 0.2], lShin: [1.6, 0, 0], lArm: [-1.2, 0, 0.2], rArm: [-1.2, 0, -0.2] } }, 'in'), k(0.6, {}, 'io')] },
  flattened: { stay: true, down: true, keys: [k(0, { root: { y: -0.3, z: 0.25 }, b: { hips: [0.5, 0, 0], chest: [0.4, 0, 0], lThigh: [-1.0, 0, 0.2], lShin: [1.6, 0, 0] } }), k(0.14, { root: { y: -0.8, rx: 1.45, z: 0.45 }, b: { lArm: [-2.8, 0, 0.3], rArm: [-2.8, 0, -0.3], neck: [-0.5, 0, 0] } }, 'in', 'land'), k(0.6, { root: { y: -0.82, rx: 1.5, z: 0.45 }, b: { lArm: [-2.6, 0, 0.4], rArm: [-2.7, 0, -0.3], neck: [-0.6, 0, 0] } }, 'io')] },
  mounted: { loop: [0.25, 0.55], stay: true, down: true, keys: [k(0, COVER), k(0.25, COVER), k(0.42, merge(COVER, { b: { neck: [0.7, 0, 0], chest: [0.15, 0, 0] } }), 'snap'), k(0.55, COVER, 'io'), k(0.8, COVER)] },
  ko: { stay: true, down: true, keys: [k(0), k(0.06, { root: { z: -0.15 }, b: { neck: [-0.6, 0.7, 0.3], head: [-0.4, 0.5, 0.2], chest: [-0.4, 0.5, 0.1] } }, 'snap'), k(0.3, { root: { ry: 0.5, y: -0.15, z: -0.2 }, b: { neck: [-0.3, 0.5, 0.3], lShin: [0.9, 0, 0], rShin: [0.8, 0, 0], lArm: [-0.2, 0, 0.6], rArm: [-0.2, 0, -0.6], lFore: [-0.3, 0, 0], rFore: [-0.3, 0, 0] } }, 'io'), k(0.78, merge(LYING, { root: { z: -0.6, ry: 0.7 }, b: { lThigh: [-0.2, 0, 0.2], rThigh: [-0.4, 0, -0.1], lShin: [0.5, 0, 0], lArm: [-2.6, 0, 0.9], rArm: [-2.0, 0, -1.0], lFore: [-0.2, 0, 0], rFore: [-0.2, 0, 0], neck: [0.2, 0.6, 0] } }), 'in', 'land')] },
  block: { keys: [k(0), k(0.06, { root: { z: -0.08 }, b: { lArm: [-1.45, 0.3, 0.15], lFore: [-2.65, 0, 0], rArm: [-1.45, -0.3, -0.15], rFore: [-2.65, 0, 0], chest: [0.25, 0, 0], neck: [0.35, 0, 0] } }, 'snap'), k(0.3, { root: { z: -0.1 }, b: { lArm: [-1.45, 0.3, 0.15], lFore: [-2.65, 0, 0], rArm: [-1.45, -0.3, -0.15], rFore: [-2.65, 0, 0], chest: [0.25, 0, 0], neck: [0.35, 0, 0] } }), k(0.55, {}, 'io')] },
  evade: { keys: [k(0), k(0.1, { root: { z: -0.3 }, b: { chest: [-0.4, 0.3, 0], spine: [-0.15, 0, 0], neck: [-0.2, 0, 0] } }, 'out'), k(0.5, {}, 'io')] },
  stuffed: { keys: [k(0), k(0.12, { root: { y: -0.25 }, b: { hips: [0.8, 0, 0], lThigh: [0.3, 0, 0.2], rThigh: [0.3, 0, -0.2], chest: [0.2, 0, 0], lArm: [-1.3, 0, 0.2], rArm: [-1.3, 0, -0.2] } }, 'out'), k(0.7, {}, 'io')] },
  escape: { keys: [k(0), k(0.15, { root: { z: -0.35 }, b: { chest: [-0.2, 0, 0], lArm: [-0.9, 0, 0.6], rArm: [-0.9, 0, -0.6] } }, 'out'), k(0.6, {}, 'io')] },
};
