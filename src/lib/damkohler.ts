/**
 * Reaction against diffusion: the Damköhler number.
 *
 * BULK REACTION (first order, everywhere inside). A slab 0 < x < L with its
 * face x = 0 held at C_s by a stirred bath and its far face x = L sealed:
 *
 *   D C'' - k1 C = 0,   C(0) = C_s,   C'(L) = 0
 *
 * Measure depth in slab thicknesses (xi = x/L) and concentration in surface
 * values (theta = C/C_s) and one group survives:
 *
 *   theta'' = Da theta,   Da = k1 L^2 / D = phi^2,   phi = L/delta,   delta = sqrt(D/k1)
 *
 *   theta(xi)  = (e^{-phi xi} + e^{-2 phi} e^{phi xi}) / (1 + e^{-2 phi})
 *   theta(1)   = 2 e^{-phi} / (1 + e^{-2 phi})
 *   j(0)       = C_s sqrt(k1 D) (1 - e^{-2 phi}) / (1 + e^{-2 phi})
 *   eta        = j(0) / (k1 C_s L) = (1/phi) (1 - e^{-2 phi}) / (1 + e^{-2 phi})
 *
 * The same algebra as the insulated-tip fin, written with exponentials as the
 * fin is (never hyperbolic functions). Da is also a ratio of clocks:
 * t_diff = L^2/D over t_rxn = 1/k1.
 *
 * SURFACE REACTION (first order, at a wall only). A stagnant film 0 < x < L,
 * x = 0 held at C_0, the wall at x = L consuming at rate k C(L):
 *
 *   C'' = 0,   C(0) = C_0,   -D C'(L) = k C(L)
 *   C(x)/C_0 = 1 - (Da/(1 + Da)) x/L,   Da = k L / D
 *   C(L)/C_0 = 1/(1 + Da),   j = k C_0/(1 + Da) = C_0 / (L/D + 1/k)
 *
 * Two resistances in series, L/D and 1/k. A sphere of radius R taking up a
 * reactant at its surface from an unbounded medium gives the same surface
 * value with Da = kR/D: C(R)/C_0 = 1 - Da/(1 + Da).
 *
 * Large Da: diffusion is the slow step (diffusion-limited). Small Da: the
 * reaction sets the pace (reaction-limited).
 *
 * CGS, matching the mass-transfer modules: D cm^2/s, k1 1/s, k cm/s, L cm.
 * The walker step at the bottom is unit-free (the canvases run it in px).
 */

export type ReactionSite = 'bulk' | 'surface';

/** Da = k1 L^2 / D for a first-order reaction throughout the body. */
export function damkohlerBulk(k1: number, L: number, D: number): number {
  return (k1 * L * L) / D;
}

/** Da = k L / D for a first-order reaction at a surface (L, or R for a sphere). */
export function damkohlerSurface(k: number, L: number, D: number): number {
  return (k * L) / D;
}

/** Penetration depth delta = sqrt(D/k1), cm: how far the reactant gets. */
export function penetrationDepth(D: number, k1: number): number {
  return Math.sqrt(D / k1);
}

/** The Thiele modulus, phi = sqrt(Da) = L/delta. */
export function thiele(Da: number): number {
  return Math.sqrt(Math.max(0, Da));
}

/** (1 - e^{-2 phi}) / (1 + e^{-2 phi}), finite for every phi >= 0. */
function ratio(phi: number): number {
  const e = Math.exp(-2 * phi);
  return (1 - e) / (1 + e);
}

/** theta = C/C_s at xi = x/L in the bulk-reaction slab. Stable at any phi:
 *  e^{-2 phi} e^{phi xi} is written e^{phi (xi - 2)}. */
export function slabProfile(phi: number, xi: number): number {
  if (phi < 1e-9) return 1;
  return (Math.exp(-phi * xi) + Math.exp(phi * (xi - 2))) / (1 + Math.exp(-2 * phi));
}

/** C(L)/C_s at the sealed face. */
export function sealedFace(phi: number): number {
  return (2 * Math.exp(-phi)) / (1 + Math.exp(-2 * phi));
}

/** Effectiveness factor: actual rate over the rate if all of the slab sat at C_s. */
export function effectiveness(phi: number): number {
  if (phi < 1e-6) return 1 - (phi * phi) / 3; // the series, where 0/0 threatens
  return ratio(phi) / phi;
}

/** j(0)/C_s, cm/s: what enters per unit area per unit surface concentration.
 *  Equal to eta k1 L: what enters is what reacts. */
export function slabFluxPerCs(k1: number, D: number, L: number): number {
  const phi = thiele(damkohlerBulk(k1, L, D));
  return Math.sqrt(k1 * D) * ratio(phi);
}

/** C/C_0 at xi = x/L across the film, surface reaction. */
export function filmProfile(Da: number, xi: number): number {
  return 1 - (Da / (1 + Da)) * xi;
}

/** C(L)/C_0 at the reactive wall. */
export function wallValue(Da: number): number {
  return 1 / (1 + Da);
}

/** j/C_0, cm/s, through the film and into the wall reaction: k/(1 + Da). */
export function surfaceFluxPerC0(k: number, L: number, D: number): number {
  return k / (1 + damkohlerSurface(k, L, D));
}

/** Share of the whole drop C_0 that is spent crossing the film: Da/(1 + Da).
 *  The rest, 1/(1 + Da), is the reaction step's share. */
export function filmShare(Da: number): number {
  return Da / (1 + Da);
}

/* ------------------------------------------------------------------ *
 * The canvases' walkers. Shipped here so verify.ts tests the same code.
 * ------------------------------------------------------------------ */

/**
 * The window of Da the animation can show. Outside it the picture pins and
 * the canvas says so; every readout stays physical. The bulk top (1000) is
 * where delta shrinks to a few px; the surface top (300) is where the
 * reactive skin's per-step probability would need sub-steps without end.
 */
export const DA_VIS = {
  bulk: { min: 0.01, max: 1000 },
  surface: { min: 0.01, max: 300 },
} as const;

export function visualDa(site: ReactionSite, Da: number): number {
  const w = DA_VIS[site];
  return Math.min(w.max, Math.max(w.min, Number.isFinite(Da) ? Da : w.min));
}

/** Identifies one setting of the 2D canvas. Its counts carry the tag, so a
 *  reader can drop counts from a setting that has since changed. */
export function statsTag(site: ReactionSite, DaV: number, L: number): string {
  return site + '|' + DaV + '|' + L;
}

/** Thickness of the reactive skin at a wall, in walker length units (px).
 *  A bulk rate k/w over a skin of width w is a surface rate k as w -> 0. */
export const SKIN = 6;

export interface Walker { x: number; y: number; z: number }

export interface ReactionBox {
  site: ReactionSite;
  /** Visual diffusivity, length^2/s. */
  D: number;
  /** The Da to animate (already pinned by visualDa). */
  Da: number;
  /** Slab or film: x0 is the bathed face, x1 the sealed or reactive one. */
  x0: number; x1: number;
  y0: number; y1: number;
  /** z extent; pass z0 = z1 for a flat (2D) box. */
  z0: number; z1: number;
  /** Depth of the stirred bath strip behind x0. */
  bath: number;
  /** Walkers per unit area (2D) or volume (3D) at the bath value. */
  density: number;
}

/** Bulk rate constant in walker units, 1/s, that makes the animated Da. */
export function boxK1(b: ReactionBox): number {
  const L = b.x1 - b.x0;
  return (b.Da * b.D) / (L * L);
}

/** Surface rate constant in walker units, length/s. */
export function boxKSurface(b: ReactionBox): number {
  return (b.Da * b.D) / (b.x1 - b.x0);
}

function cross(b: ReactionBox): number {
  return b.z1 > b.z0 ? (b.y1 - b.y0) * (b.z1 - b.z0) : b.y1 - b.y0;
}

/** Walkers the box would hold if every point sat at the bath value. */
export function fullCount(b: ReactionBox): number {
  return b.density * (b.x1 - b.x0) * cross(b);
}

/** Steady reaction rate the box should show, walkers/s. */
export function expectedRate(b: ReactionBox): number {
  if (b.site === 'bulk') return boxK1(b) * fullCount(b) * effectiveness(thiele(b.Da));
  return ((b.D * b.density * cross(b)) / (b.x1 - b.x0)) * filmShare(b.Da);
}

/** Seed straight onto the steady profile (the house cold-start policy), so a
 *  new setting shows its answer at once instead of after t_diff. */
export function seedSteady(b: ReactionBox, rand: () => number): Walker[] {
  const out: Walker[] = [];
  const n = Math.round(fullCount(b));
  const phi = thiele(b.Da);
  const flat = !(b.z1 > b.z0);
  for (let i = 0; i < n; i++) {
    const xi = rand();
    const keep = b.site === 'bulk' ? slabProfile(phi, xi) : filmProfile(b.Da, xi);
    if (rand() < keep) {
      out.push({
        x: b.x0 + xi * (b.x1 - b.x0),
        y: b.y0 + rand() * (b.y1 - b.y0),
        z: flat ? b.z0 : b.z0 + rand() * (b.z1 - b.z0),
      });
    }
  }
  return out;
}

export interface StepResult {
  walkers: Walker[];
  /** Where each walker that reacted during the step was. */
  reacted: Walker[];
  /** Net walkers that crossed from the bath into the body. */
  netIn: number;
}

/**
 * One step of length h. The bath strip behind x0 is refilled to its density
 * (it is stirred: held at the bath value). Then every walker takes the same
 * unbiased Gaussian step as in the diffusion modules, reflects off the box
 * walls and the far face, and inside the body reacts by chance alone:
 * probability 1 - e^{-k1 h} anywhere (bulk), or k h / SKIN within SKIN of the
 * far face (surface). No walker ever sees the profile; it emerges.
 * h must keep k h / SKIN below 1 for the surface case (sub-step if not).
 */
export function reactStep(
  ws: Walker[], b: ReactionBox, h: number,
  rand: () => number, gauss: () => number,
): StepResult {
  const flat = !(b.z1 > b.z0);
  const kept: Walker[] = [];
  for (const q of ws) if (q.x >= b.x0) kept.push(q);
  const nBath = Math.round(b.density * b.bath * cross(b));
  for (let i = 0; i < nBath; i++) {
    kept.push({
      x: b.x0 - b.bath * rand(),
      y: b.y0 + rand() * (b.y1 - b.y0),
      z: flat ? b.z0 : b.z0 + rand() * (b.z1 - b.z0),
    });
  }
  const s = Math.sqrt(2 * b.D * h);
  const pBulk = 1 - Math.exp(-boxK1(b) * h);
  const pSkin = Math.min(1, (boxKSurface(b) * h) / SKIN);
  const walkers: Walker[] = [];
  const reacted: Walker[] = [];
  let netIn = 0;
  for (const q of kept) {
    const was = q.x >= b.x0;
    q.x += s * gauss();
    q.y += s * gauss();
    if (!flat) q.z += s * gauss();
    if (q.x > b.x1) q.x = 2 * b.x1 - q.x;
    if (q.y < b.y0) q.y = 2 * b.y0 - q.y;
    if (q.y > b.y1) q.y = 2 * b.y1 - q.y;
    if (!flat) {
      if (q.z < b.z0) q.z = 2 * b.z0 - q.z;
      if (q.z > b.z1) q.z = 2 * b.z1 - q.z;
    }
    if (q.x < b.x0 - b.bath) continue; // out the back of the stirred bath
    const now = q.x >= b.x0;
    if (now && !was) netIn++;
    if (!now && was) netIn--;
    if (now) {
      const react = b.site === 'bulk'
        ? rand() < pBulk
        : q.x > b.x1 - SKIN && rand() < pSkin;
      if (react) { reacted.push(q); continue; }
    }
    walkers.push(q);
  }
  return { walkers, reacted, netIn };
}

/**
 * Sub-steps per frame step, so the walk resolves the thinnest length in play:
 * the reactive skin (surface), or the penetration depth delta (bulk). One
 * 1/60 s step per frame is fine until delta shrinks to a few steps; at
 * Da = 1000 it undercounts the reaction rate by 15%, because a walker jumps
 * through most of the reaction zone in one step. The error goes as about
 * 0.58 s/delta for a step s (a discrete walk sees a boundary offset by about
 * 0.58 steps, the Milne extrapolation length), so a step under delta/25 keeps
 * it near 2%. That costs little: at large Da nearly every walker has been
 * used up, so there are few left to step. Capped at 60 sub-steps.
 */
export function substeps(b: ReactionBox, h: number): number {
  if (b.site === 'surface') return Math.max(1, Math.ceil((boxKSurface(b) * h) / SKIN / 0.3));
  const delta = (b.x1 - b.x0) / Math.max(1e-9, thiele(b.Da));
  const hMax = (delta / 25) ** 2 / (2 * b.D);
  return Math.max(1, Math.min(60, Math.ceil(h / hMax)));
}

/**
 * Time-lapse: at small Da a reaction is rare (that is what small Da means),
 * so the animation runs both clocks faster by one shared factor until about
 * five reactions show per second. The ratio of the clocks, Da, is untouched.
 * Capped at 12; the canvas prints the factor whenever it is above 1.
 */
export function timeLapse(rate: number): number {
  return Math.max(1, Math.min(12, Math.ceil(5 / Math.max(rate, 1e-9))));
}
