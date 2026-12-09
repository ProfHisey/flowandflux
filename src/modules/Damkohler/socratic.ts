import type { SocraticQuestion } from '../../components/ui/SocraticPanel';

/**
 * Qualitative questions for oral exams and live discussion. Authored, per
 * house policy, and not rendered in the UI yet.
 */
export const DAMKOHLER_QUESTIONS: SocraticQuestion[] = [
  {
    q: 'A large Da is a fast reaction. Why is a large Da called diffusion-limited?',
    probe: 'Load the thick gel slab, then raise k₁ by a decade and watch the counted rate.',
    resolution:
      'The limit is named for the slow step. When the reaction is fast, every walker that gets in is used up within δ of the surface, and the rate is set by how fast diffusion can bring in the next one. Making the reaction faster again barely helps (doubling k₁ gains √2); making diffusion easier, or adding surface, does.',
  },
  {
    q: 'In a slab that is mostly dead weight, what happens to the total rate if you double its thickness?',
    probe: 'At Da ≫ 1, double L and compare the rate per unit area, j(0).',
    resolution:
      'Nothing. Only the outer δ reacts, and δ = √(D/k₁) does not know how thick the slab is. η halves, and η times the thickness stays δ. That is why catalysts and enzyme supports are made thin or porous: the inside of a thick one never sees the reactant.',
  },
  {
    q: 'The bulk and surface tabs both call their number Da. Same number, same meaning?',
    probe: 'Set Da = 1 in both and compare the profiles.',
    resolution:
      'Same idea, a ratio of the transport clock to the reaction clock, with different clocks: L²/D against 1/k₁ inside, and L²/D against L/k at a wall. In the bulk the two processes run in parallel at every depth; at a surface they run in series, one after the other, so the resistances add and the drop is shared between them.',
  },
  {
    q: 'At small Da almost nothing seems to happen on screen. Is that the physics or the animation?',
    probe: 'Load the thin metabolizing layer and count the flashes for ten seconds.',
    resolution:
      'The physics. A slow reaction is rare, and the slab stays full because diffusion refills it long before the reaction can empty it. The marks still land evenly across the whole slab: every point is working, just slowly. The animation runs both clocks faster by one shared factor so there is something to see, which leaves Da untouched.',
  },
  {
    q: 'Why does the measured wall value in the surface tab come from counting reactions, not from looking at the walkers next to the wall?',
    resolution:
      'Because the flux is the cleaner measurement. Every walker that reacts had to cross the film first, so the reaction rate is the flux, and the flux through a linear profile fixes the drop across it: j = D(C₀ − C(L))/L. Counting reactions gives C(L) without ever binning the few walkers near the wall.',
  },
];
