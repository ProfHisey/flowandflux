import type { UnsteadyParams } from '../../lib/unsteady';

export interface Preset {
  id: string;
  name: string;
  /** Short context tag shown beside the name. Course-neutral on purpose. */
  source: string;
  blurb: string;
  params: UnsteadyParams;
  /** Release geometry the preset assumes. Default 'plane'. */
  release?: 'plane' | 'line' | 'point';
  /** Cargo: molecules with D, or thermal energy with alpha. Default 'mass'. */
  cargo?: 'mass' | 'heat';
  /** Optional hand-checkable answer, so the simulator can be trusted. */
  check?: string;
}

export const PRESETS: Preset[] = [
  {
    id: 'capsule',
    name: 'Drug released from a capsule',
    source: 'Pharma',
    blurb:
      'A capsule gives up its whole dose at once: 10 nmol of drug, delivered across a 1 cm² tissue plane at t = 0. Watch the cloud at t = 100 s. How far will it usefully reach?',
    check: 'σ(100 s) = 141 µm, and the 100 µm mark takes t = L²/2D = 50 s',
    params: { D: 1e-6, M: 1e-8, A: 1, t: 100, Lint: 0.01, Lline: 1 },
  },
  {
    id: 'synapse',
    name: 'Neurotransmitter in a synapse',
    source: 'Neuro',
    blurb:
      'A vesicle dumps its contents into a 20 nm synaptic cleft. Diffusion has a bad reputation for being slow. Is it, at this distance?',
    check: 't = L²/2D = 0.5 µs. At 20 nm, diffusion is effectively instantaneous',
    params: { D: 4e-6, M: 1e-16, A: 1e-9, t: 5e-7, Lint: 2e-6, Lline: 1 },
  },
  {
    id: 'tea',
    name: 'Sugar in unstirred tea',
    source: 'Kitchen',
    blurb:
      'Sugar dissolves at the bottom of the cup. Wait for diffusion alone to sweeten the top, one centimeter away.',
    check: 't = L²/2D = 10⁵ s ≈ 28 hours. This is why you stir',
    params: { D: 5e-6, M: 1e-4, A: 20, t: 1e5, Lint: 1, Lline: 1 },
  },
  {
    id: 'depot',
    name: 'Drug depot at a point',
    source: 'Pharma',
    blurb:
      'One nanomole injected at a point in tissue: a depot, not a plane. After an hour, how big is the treated region, and how dilute has the dose become?',
    release: 'point',
    check: 'σᵣ = √(6Dt) ≈ 2.1 mm, and C(0) = M/(4πDt)^(3/2) ≈ 3.7 × 10⁻⁸ mol/cm³',
    params: { D: 2e-6, M: 1e-9, A: 1, t: 3600, Lint: 0.2, Lline: 1 },
  },
  {
    id: 'needle',
    name: 'Drug along a needle track',
    source: 'Pharma',
    blurb:
      'The same nanomole as the depot, but left along a 1 cm needle track as the needle is withdrawn. That makes it a line, not a point. After an hour, compare the reach and the dilution with the depot.',
    release: 'line',
    check: 'σᵣ = √(4Dt) ≈ 1.7 mm, C(0) = (M/L)/(4πDt) ≈ 1.1 × 10⁻⁸ mol/cm³, and the 2 mm mark takes L²/4D ≈ 83 min',
    params: { D: 2e-6, M: 1e-9, A: 1, t: 3600, Lint: 0.2, Lline: 1 },
  },
  {
    id: 'weld',
    name: 'Weld spot on a steel plate',
    source: 'Workshop',
    blurb:
      'A tack weld dumps heat into one face of a 1 cm steel plate. Steel has α ≈ 0.12 cm²/s. How long before the back face knows?',
    cargo: 'heat',
    check: 't = L²/2α ≈ 4 s for the back of a 1 cm plate. Same clock as diffusion, thermal cargo',
    params: { D: 0.118, M: 1e-8, A: 1, t: 4.2, Lint: 1, Lline: 1 },
  },
  {
    id: 'copperhandle',
    name: 'Copper pan handle',
    source: 'Kitchen',
    blurb:
      'The flame heats the pan; the 10 cm copper handle carries the news to your hand. Copper is the sprinter of conduction: α ≈ 1.2 cm²/s.',
    cargo: 'heat',
    check: 't = L²/2α ≈ 43 s down 10 cm of copper. A steel handle of the same length takes ~7 minutes, which is why it gets a grip and copper gets a warning',
    params: { D: 1.16, M: 1e-8, A: 1, t: 43, Lint: 10, Lline: 1 },
  },
  {
    id: 'stillwater',
    name: 'A warm patch in still water',
    source: 'Everyday',
    blurb:
      'Heat a spot in unstirred water and wait for pure conduction to carry it one centimeter. Water is a terrible conductor; that is why convection exists.',
    cargo: 'heat',
    release: 'point',
    check: 't = L²/6α ≈ 2 minutes for the rms radius to reach 1 cm (α ≈ 1.4×10⁻³ cm²/s), because a point spends its 2αt on three axes; along any one axis it is L²/2α ≈ 6 minutes. Buoyancy beats both easily (pots stir themselves)',
    params: { D: 1.43e-3, M: 1e-8, A: 1, t: 350, Lint: 1, Lline: 1 },
  },
  {
    id: 'perfume',
    name: 'Perfume in a still room',
    source: 'Everyday',
    blurb:
      'A bottle opens 3 m away, in air with zero drafts. Gases have the biggest D there is, about a tenth of a cm²/s, and it still is not enough.',
    check: 't = L²/2D ≈ 4.5 × 10⁵ s ≈ 5 days. Smelling it in seconds is air currents, not diffusion',
    params: { D: 0.1, M: 1e-6, A: 100, t: 4.5e5, Lint: 300, Lline: 1 },
  },
];

export const DEFAULT_PARAMS: UnsteadyParams = PRESETS[0].params;
