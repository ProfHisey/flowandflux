import type { RateLaw, ReactionSite } from '../../lib/damkohler';

/**
 * Invented setups, one per regime, per site and per rate law. CGS for lengths
 * and D (cm, cm^2/s); concentrations in mM and volumetric rates in mM/s, as
 * the Fick module carries them. Every number in a `check` line is recomputed
 * in verify.ts.
 */

export interface DaParams {
  /** Diffusivity, cm^2/s */
  D: number;
  /** The rate constant: k1 (1/s, first order), k (cm/s, surface),
   *  k0 (mM/s, zero order) or Vmax (mM/s, Michaelis-Menten) */
  k: number;
  /** Slab or film thickness, cm */
  L: number;
  /** Bath value C_s, mM (zero order and MM only: first order scales it out) */
  Cs?: number;
  /** Michaelis constant, mM (MM only) */
  Km?: number;
}

export interface DaPreset {
  id: string;
  site: ReactionSite;
  /** Bulk rate law; first order if absent. */
  law?: RateLaw;
  name: string;
  source: string;
  blurb: string;
  check: string;
  params: DaParams;
}

export const DA_PRESETS: DaPreset[] = [
  {
    id: 'layer',
    site: 'bulk',
    name: 'A drug crossing a thin metabolizing layer',
    source: 'Da ≪ 1',
    blurb:
      'A 100 µm layer of tissue that slowly breaks the drug down as it diffuses in. Does the far side see less than the near side?',
    check: 'Da = k₁L²/D = 0.1, and δ = 316 µm is three times the layer: η = 0.97, so nearly every point reacts at the surface value',
    params: { D: 1e-6, k: 1e-3, L: 0.01 },
  },
  {
    id: 'matched',
    site: 'bulk',
    name: 'Evenly matched',
    source: 'Da = 1',
    blurb:
      'The reaction uses the reactant up in about the time diffusion takes to cross the slab. Neither one can be ignored.',
    check: 'Da = 1, so δ = L = 100 µm. η = 0.76, and the sealed face sits at 65% of the surface value',
    params: { D: 1e-6, k: 1e-2, L: 0.01 },
  },
  {
    id: 'gel',
    site: 'bulk',
    name: 'Enzyme in a thick gel slab',
    source: 'Da ≫ 1',
    blurb:
      'A fast enzyme packed through half a millimeter of gel. The substrate is gone long before it reaches the back.',
    check: 'Da = 250 and δ = 32 µm, against a 0.5 mm slab: η = 0.063, so the gel delivers about 6% of what its enzyme could',
    params: { D: 1e-6, k: 0.1, L: 0.05 },
  },
  {
    id: 'coated',
    site: 'surface',
    name: 'Slow capture at a coated wall',
    source: 'Da ≪ 1',
    blurb:
      'A wall coated with a sluggish binding agent, behind 100 µm of still liquid. Is the film in the way at all?',
    check: 'Da = kL/D = 0.01: the wall sees 99% of the bath, and the rate is kC₀ to within 1%',
    params: { D: 1e-5, k: 1e-5, L: 0.01 },
  },
  {
    id: 'film',
    site: 'surface',
    name: 'An evenly matched film',
    source: 'Da = 1',
    blurb:
      'The film and the wall reaction resist equally. Watch where the drop goes.',
    check: 'Da = 1: half the drop is spent crossing the film and half at the wall, so C(L) = C₀/2',
    params: { D: 1e-5, k: 1e-3, L: 0.01 },
  },
  {
    id: 'sensor',
    site: 'surface',
    name: 'A fast sensor behind a stagnant film',
    source: 'Da ≫ 1',
    blurb:
      'An enzyme electrode that reacts with anything that reaches it. The film decides how much does.',
    check: 'Da = 20: the wall holds under 5% of the bath, and the rate is 95% of the diffusion-limited DC₀/L. A faster enzyme buys almost nothing',
    params: { D: 1e-5, k: 0.02, L: 0.01 },
  },
];

/** Zero order: one tissue slice using oxygen, at three thicknesses. */
DA_PRESETS.push(
  {
    id: 'fed',
    site: 'bulk',
    law: 'zero',
    name: 'A thin tissue slice that stays fed',
    source: 'Da₀ < 2',
    blurb:
      'A 100 µm slice consuming oxygen at a fixed rate, bathed in air-saturated medium. Does the far side get any?',
    check: 'Da₀ = k₀L²/(DC_s) = 0.5: the sealed face still sees 75% of the surface value, and the whole slice works, η = 1',
    params: { D: 2e-5, k: 0.02, Cs: 0.2, L: 0.01 },
  },
  {
    id: 'critical',
    site: 'bulk',
    law: 'zero',
    name: 'The critical thickness',
    source: 'Da₀ = 2',
    blurb:
      'The same slice at 200 µm. The oxygen reaches the sealed face, and only just.',
    check: 'Da₀ = 2: C reaches zero exactly at the sealed face, the thickness L = √(2DC_s/k₀) = 200 µm',
    params: { D: 2e-5, k: 0.02, Cs: 0.2, L: 0.02 },
  },
  {
    id: 'anoxic',
    site: 'bulk',
    law: 'zero',
    name: 'A thick slice with a dead core',
    source: 'Da₀ > 2',
    blurb:
      'The same slice at 300 µm. Watch where the reactions stop.',
    check: 'Da₀ = 4.5: the oxygen runs out at x* = √(2DC_s/k₀) = 200 µm, so the last 100 µm is a dead zone and η = 0.67. The front does not move with L: a thicker slice only adds dead tissue',
    params: { D: 2e-5, k: 0.02, Cs: 0.2, L: 0.03 },
  },
);

/** Michaelis-Menten: one enzyme gel, fed at three bath concentrations. */
DA_PRESETS.push(
  {
    id: 'dilute',
    site: 'bulk',
    law: 'mm',
    name: 'An enzyme gel, fed dilute',
    source: 'C_s ≪ K_m',
    blurb:
      'Substrate at a twentieth of K_m. The enzyme never comes close to saturating.',
    check: 'C_s/K_m = 0.05, so the reaction is nearly first order with k₁ = V_max/K_m: Da = 86 and η = 0.11, next to the first-order 0.105',
    params: { D: 1e-6, k: 0.1, Km: 1, Cs: 0.05, L: 0.03 },
  },
  {
    id: 'atkm',
    site: 'bulk',
    law: 'mm',
    name: 'The same gel, fed at K_m',
    source: 'C_s = K_m',
    blurb:
      'Twenty times the substrate. The surface runs the enzyme at half its maximum; deeper in, it is dilute again.',
    check: 'C_s = K_m: Da = V_maxL²/(D(K_m + C_s)) = 45, and η = 0.17',
    params: { D: 1e-6, k: 0.1, Km: 1, Cs: 1, L: 0.03 },
  },
  {
    id: 'saturated',
    site: 'bulk',
    law: 'mm',
    name: 'The same gel, fed far above K_m',
    source: 'C_s ≫ K_m',
    blurb:
      'Twenty times K_m at the surface. The enzyme runs flat out, and the gel behaves zero order.',
    check: 'C_s/K_m = 20: Da = 4.3 and η = 0.64, next to zero order\'s 0.67 at Da₀ = 4.5. The sealed face holds 0.5% of C_s, a near-dead core',
    params: { D: 1e-6, k: 0.1, Km: 1, Cs: 20, L: 0.03 },
  },
);

export const DEFAULT_BULK = DA_PRESETS[1].params;
export const DEFAULT_SURFACE = DA_PRESETS[4].params;
export const DEFAULT_ZERO = DA_PRESETS.find((p) => p.id === 'anoxic')!.params;
export const DEFAULT_MM = DA_PRESETS.find((p) => p.id === 'atkm')!.params;
