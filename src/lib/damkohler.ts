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
 * Other rate laws in the same slab (C(0) = C_s, sealed at x = L)
 * ------------------------------------------------------------------ */

/**
 * The bulk reaction's rate law. First order is the case above. The other two
 * keep C_s in the answer, because the rate no longer scales with C:
 *
 * ZERO ORDER, eps_dot = -k0 wherever C > 0 (a saturated enzyme; tissue using
 * oxygen). theta'' = Da0, Da0 = k0 L^2 / (D C_s) = t_diff/t_rxn with
 * t_rxn = C_s/k0, the time to use up the surface value. While Da0 <= 2 the
 * reactant reaches the sealed face:
 *     theta = 1 - Da0 xi + Da0 xi^2/2,      theta(1) = 1 - Da0/2
 * Past Da0 = 2 it runs out at xi* = sqrt(2/Da0), and the rest is a DEAD
 * ZONE with C = 0 (theta and its slope both reach zero there, smoothly):
 *     theta = (Da0/2)(xi* - xi)^2  for xi < xi*,   0 beyond
 * eta = xi* (the reacting fraction, since the rate is full wherever C > 0).
 *
 * MICHAELIS-MENTEN, eps_dot = -Vmax C/(Km + C). No closed form:
 *     theta'' = Da1 theta/(1 + beta theta),
 *     Da1 = Vmax L^2/(D Km)  (the first-order Da at low C),  beta = C_s/Km
 * C_s << Km: first order with k1 = Vmax/Km. C_s >> Km: zero order with
 * k0 = Vmax. One headline number covers all three laws, Da = t_diff/t_rxn,
 * with t_rxn = (Km + C_s)/Vmax here, so Da = Da1/(1 + beta), which tends to
 * Da1 at small beta and to Da0 = Vmax L^2/(D C_s) at large beta.
 * eta = (1 + beta) * integral of theta/(1 + beta theta) over the slab.
 */
export type RateLaw = 'first' | 'zero' | 'mm';

/** Da0 = k0 L^2/(D C_s); k0 and C_s in any consistent units (mM/s and mM). */
export function damkohlerZero(k0: number, L: number, D: number, Cs: number): number {
  return (k0 * L * L) / (D * Cs);
}

/** Where the reactant runs out, as a fraction of L (x_star / L): 1, meaning
 *  it reaches the sealed face, up to Da0 = 2. */
export function zeroFront(Da0: number): number {
  return Da0 <= 2 ? 1 : Math.sqrt(2 / Da0);
}

/** theta = C/C_s for the zero-order slab. */
export function zeroProfile(Da0: number, xi: number): number {
  if (Da0 <= 2) return 1 - Da0 * xi + (Da0 * xi * xi) / 2;
  const xs = Math.sqrt(2 / Da0);
  return xi < xs ? (Da0 / 2) * (xs - xi) ** 2 : 0;
}

/** C(L)/C_s at the sealed face: zero once a dead zone has formed. */
export function zeroSealedFace(Da0: number): number {
  return Math.max(0, 1 - Da0 / 2);
}

/** eta for zero order: the fraction of the slab that reacts at all. */
export function zeroEffectiveness(Da0: number): number {
  return zeroFront(Da0);
}

/** The MM groups from dimensional inputs (Vmax mM/s, Km mM, C_s mM, L cm, D cm^2/s). */
export function damkohlerMM(Vmax: number, Km: number, Cs: number, L: number, D: number) {
  const Da1 = (Vmax * L * L) / (D * Km);
  const beta = Cs / Km;
  return { Da1, beta, Da: Da1 / (1 + beta) };
}

export interface MMSolution {
  /** theta at N + 1 evenly spaced nodes, xi = i/N. */
  theta: Float64Array;
  /** -dtheta/dxi at the face, from the balance: Da1 * integral of g. */
  slope0: number;
  eta: number;
  sealed: number;
  /** True when the thin-layer asymptote was used in place of the grid. */
  asymptotic: boolean;
}

/** integral_0^1 theta/(1 + beta theta) dtheta, the reaction's "capacity". */
function mmCapacity(beta: number): number {
  if (beta < 1e-4) return 0.5 - beta / 3;
  return 1 / beta - Math.log1p(beta) / (beta * beta);
}

/**
 * Michaelis-Menten in the slab, by Newton's method on a uniform grid (second
 * order; the Jacobian is tridiagonal). Starts from the nearer limit at the
 * headline Da: the first-order profile while C_s < Km, the zero-order one
 * above (from the first-order start, C_s/Km = 1e6 needs 140 iterations; from
 * the zero-order start, about 5 at every beta). Past a headline Da of 2000 the reaction zone is thinner
 * than the grid can resolve, and the exact thin-layer result takes over:
 * -theta'(0) = sqrt(2 Da1 * integral_0^1 g dtheta) (the reactant is gone long
 * before the sealed face, so only the face's neighborhood matters).
 */
export function solveMM(Da1: number, beta: number, N = 2000): MMSolution {
  const Da = Da1 / (1 + beta);
  const theta = new Float64Array(N + 1);
  if (Da > 2000) {
    const slope0 = Math.sqrt(2 * Da1 * mmCapacity(beta));
    // A profile for drawing only: the first-order shape at the headline Da.
    const phi = Math.sqrt(Da);
    for (let i = 0; i <= N; i++) theta[i] = slabProfile(phi, i / N);
    return { theta, slope0, eta: (slope0 * (1 + beta)) / Da1, sealed: 0, asymptotic: true };
  }
  const phi0 = Math.sqrt(Math.max(Da, 1e-12));
  for (let i = 0; i <= N; i++) theta[i] = beta < 1 ? slabProfile(phi0, i / N) : zeroProfile(Da, i / N);
  const d2 = N * N; // 1/dx^2
  const g = (t: number) => t / (1 + beta * t);
  const gp = (t: number) => 1 / (1 + beta * t) ** 2;
  const a = new Float64Array(N + 1), bb = new Float64Array(N + 1), c = new Float64Array(N + 1), r = new Float64Array(N + 1);
  for (let it = 0; it < 100; it++) {
    // Unknowns theta_1..theta_N; theta_0 = 1; ghost theta_{N+1} = theta_{N-1}.
    for (let i = 1; i <= N; i++) {
      const left = theta[i - 1];
      const right = i < N ? theta[i + 1] : theta[N - 1];
      r[i] = -((left - 2 * theta[i] + right) * d2 - Da1 * g(theta[i]));
      bb[i] = -2 * d2 - Da1 * gp(theta[i]);
      a[i] = i > 1 ? d2 : 0;
      c[i] = i < N ? d2 : 0;
      if (i === N) a[i] = 2 * d2;
    }
    // Thomas algorithm for J * delta = r.
    for (let i = 2; i <= N; i++) {
      const m = a[i] / bb[i - 1];
      bb[i] -= m * c[i - 1];
      r[i] -= m * r[i - 1];
    }
    const delta = new Float64Array(N + 1);
    delta[N] = r[N] / bb[N];
    for (let i = N - 1; i >= 1; i--) delta[i] = (r[i] - c[i] * delta[i + 1]) / bb[i];
    let worst = 0;
    for (let i = 1; i <= N; i++) {
      theta[i] = Math.max(0, theta[i] + delta[i]);
      worst = Math.max(worst, Math.abs(delta[i]));
    }
    if (worst < 1e-13) break;
  }
  let integral = 0;
  for (let i = 0; i < N; i++) integral += (g(theta[i]) + g(theta[i + 1])) / (2 * N);
  return { theta, slope0: Da1 * integral, eta: (1 + beta) * integral, sealed: theta[N], asymptotic: false };
}

/** theta at xi from a solution, by linear interpolation. */
export function mmProfile(sol: MMSolution, xi: number): number {
  const N = sol.theta.length - 1;
  const f = Math.min(N, Math.max(0, xi * N));
  const i = Math.min(N - 1, Math.floor(f));
  return sol.theta[i] + (sol.theta[i + 1] - sol.theta[i]) * (f - i);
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
export function statsTag(site: ReactionSite, DaV: number, L: number, law: RateLaw = 'first', betaV = 0): string {
  return site + '|' + law + '|' + DaV + '|' + betaV + '|' + L;
}

/** C_s/Km the animation can show: past 100 it is zero order to the eye, and
 *  below 0.01 first order. Pinned like Da, and said so on the canvas. */
export function visualBeta(beta: number): number {
  return Math.min(100, Math.max(0.01, Number.isFinite(beta) ? beta : 0.01));
}

/** Thickness of the reactive skin at a wall, in walker length units (px).
 *  A bulk rate k/w over a skin of width w is a surface rate k as w -> 0. */
export const SKIN = 6;

export interface Walker { x: number; y: number; z: number }

export interface ReactionBox {
  site: ReactionSite;
  /** Visual diffusivity, length^2/s. */
  D: number;
  /** The Da to animate (already pinned by visualDa). For the bulk rate laws
   *  this is the law's own parameter: Da (first), Da0 (zero), Da1 (MM). */
  Da: number;
  /** Bulk rate law; first order if absent. */
  law?: RateLaw;
  /** C_s/Km, for Michaelis-Menten. */
  beta?: number;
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

/** Per-walker rate multiplier at local theta = C/C_s: the rate law, divided
 *  by C. 1 for first order; 1/theta for zero order (a fixed rate per volume,
 *  shared among whoever is there); 1/(1 + beta theta) for MM (each walker's
 *  chance falls as its neighborhood crowds the enzyme). */
function lawFactor(b: ReactionBox, th: number): number {
  if (b.law === 'zero') return 1 / Math.max(th, 1e-3);
  if (b.law === 'mm') return 1 / (1 + (b.beta ?? 0) * th);
  return 1;
}

/** Reactions per second if every point sat at the bath value (eta = 1). */
export function fullRate(b: ReactionBox): number {
  return boxK1(b) * fullCount(b) * lawFactor(b, 1);
}

/** The bulk steady profile theta(xi) for the box's law (one MM solve). */
export function bulkProfileFn(b: ReactionBox): (xi: number) => number {
  if (b.law === 'zero') return (xi) => zeroProfile(b.Da, xi);
  if (b.law === 'mm') {
    const sol = solveMM(b.Da, b.beta ?? 0, 800);
    return (xi) => mmProfile(sol, xi);
  }
  const phi = thiele(b.Da);
  return (xi) => slabProfile(phi, xi);
}

/** eta for the box's law (the visual copy, pinned parameters). */
export function bulkEta(b: ReactionBox): number {
  if (b.law === 'zero') return zeroEffectiveness(b.Da);
  if (b.law === 'mm') return solveMM(b.Da, b.beta ?? 0, 800).eta;
  return effectiveness(thiele(b.Da));
}

/** Steady reaction rate the box should show, walkers/s. */
export function expectedRate(b: ReactionBox): number {
  if (b.site === 'bulk') return fullRate(b) * bulkEta(b);
  return ((b.D * b.density * cross(b)) / (b.x1 - b.x0)) * filmShare(b.Da);
}

/**
 * The local concentration the reaction responds to, for the zero-order and
 * MM laws: walker density in bins along x, on a running average over TAU_FIELD
 * seconds, as a fraction of the bath density. It starts on the steady profile
 * (as the walkers do) and from then on follows the walkers alone. First order
 * needs none of this: there the per-walker chance does not depend on C.
 */
export interface DensityField { theta: Float64Array }
export const TAU_FIELD = 0.5;

/** Bins fine enough for the reaction zone: about L/sqrt(Da)/3 wide, 40 to 250. */
export function fieldBins(b: ReactionBox): number {
  const L = b.x1 - b.x0;
  const delta = L / Math.sqrt(Math.max(b.Da, 1e-9));
  return Math.max(40, Math.min(250, Math.ceil(L / Math.max(2, delta / 3))));
}

export function makeField(b: ReactionBox, prof: (xi: number) => number): DensityField {
  const n = fieldBins(b);
  return { theta: Float64Array.from({ length: n }, (_, i) => prof((i + 0.5) / n)) };
}

function fieldAt(f: DensityField, b: ReactionBox, x: number): number {
  const n = f.theta.length;
  const i = Math.min(n - 1, Math.max(0, Math.floor(((x - b.x0) / (b.x1 - b.x0)) * n)));
  return f.theta[i];
}

function updateField(f: DensityField, ws: Walker[], b: ReactionBox, h: number): void {
  const n = f.theta.length;
  const counts = new Float64Array(n);
  const L = b.x1 - b.x0;
  for (const q of ws) {
    if (q.x < b.x0) continue;
    counts[Math.min(n - 1, Math.floor(((q.x - b.x0) / L) * n))]++;
  }
  const full = b.density * (L / n) * cross(b);
  const a = 1 - Math.exp(-h / TAU_FIELD);
  for (let i = 0; i < n; i++) f.theta[i] += a * (counts[i] / full - f.theta[i]);
}

/** Seed straight onto the steady profile (the house cold-start policy), so a
 *  new setting shows its answer at once instead of after t_diff. */
export function seedSteady(b: ReactionBox, rand: () => number, prof?: (xi: number) => number): Walker[] {
  const out: Walker[] = [];
  const n = Math.round(fullCount(b));
  const shape = prof ?? (b.site === 'bulk' ? bulkProfileFn(b) : (xi: number) => filmProfile(b.Da, xi));
  const flat = !(b.z1 > b.z0);
  for (let i = 0; i < n; i++) {
    const xi = rand();
    const keep = shape(xi);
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
 * For the zero-order and MM laws the chance also depends on the local
 * concentration, read from `field` (the walkers' own running density), which
 * is updated here every step. h must keep k h / SKIN below 1 for the surface
 * case (sub-step if not).
 */
export function reactStep(
  ws: Walker[], b: ReactionBox, h: number,
  rand: () => number, gauss: () => number,
  field?: DensityField,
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
  const k1h = boxK1(b) * h;
  const local = b.site === 'bulk' && (b.law === 'zero' || b.law === 'mm') && field;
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
        ? rand() < (local ? 1 - Math.exp(-k1h * lawFactor(b, fieldAt(field!, b, q.x))) : pBulk)
        : q.x > b.x1 - SKIN && rand() < pSkin;
      if (react) { reacted.push(q); continue; }
    }
    walkers.push(q);
  }
  if (local) updateField(field!, walkers, b, h);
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
