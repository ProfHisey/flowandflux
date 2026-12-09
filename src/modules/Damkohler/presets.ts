import type { ReactionSite } from '../../lib/damkohler';

/**
 * Invented setups, one per regime and per site. CGS throughout: D in cm^2/s,
 * k1 in 1/s (bulk), k in cm/s (surface), L in cm. Every number in a `check`
 * line is recomputed in verify.ts.
 */

export interface DaParams {
  /** Diffusivity, cm^2/s */
  D: number;
  /** Rate constant: k1 (1/s) for bulk, k (cm/s) for surface */
  k: number;
  /** Slab or film thickness, cm */
  L: number;
}

export interface DaPreset {
  id: string;
  site: ReactionSite;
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

export const DEFAULT_BULK = DA_PRESETS[1].params;
export const DEFAULT_SURFACE = DA_PRESETS[4].params;
