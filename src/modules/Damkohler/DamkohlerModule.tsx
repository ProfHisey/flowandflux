import { useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { InlineMath } from 'react-katex';

import { Panel, Stat } from '../../components/ui/Panel';
import { Slider } from '../../components/ui/Slider';
import { Segmented } from '../../components/ui/Segmented';
import { EquationCard } from '../../components/ui/EquationCard';

import {
  damkohlerBulk, damkohlerMM, damkohlerSurface, damkohlerZero, effectiveness, filmShare,
  penetrationDepth, sealedFace, slabFluxPerCs, solveMM, statsTag, surfaceFluxPerC0, thiele,
  visualBeta, visualDa, wallValue, zeroEffectiveness, zeroFront, zeroSealedFace,
  type RateLaw, type ReactionSite,
} from '../../lib/damkohler';
import { lengthCm, sci, timeS } from '../../lib/format';
import { DamkohlerCanvas, type DaStats } from './DamkohlerCanvas';
import { Damkohler3DCanvas } from './Damkohler3DCanvas';
import { DamkohlerChart } from './DamkohlerChart';
import {
  DA_PRESETS, DEFAULT_BULK, DEFAULT_MM, DEFAULT_SURFACE, DEFAULT_ZERO, type DaParams,
} from './presets';

// The authored discussion questions (socratic.ts) are not rendered yet, by
// house policy: the content is kept, the panel is on hold.

/** The preset these settings came from, if they still match one exactly. */
function matchPreset(site: ReactionSite, law: RateLaw, q: DaParams): string {
  const hit = DA_PRESETS.find((pr) => pr.site === site
    && (site === 'surface' || (pr.law ?? 'first') === law)
    && pr.params.D === q.D && pr.params.k === q.k && pr.params.L === q.L
    && pr.params.Cs === q.Cs && pr.params.Km === q.Km);
  return hit ? hit.id : '';
}

export function DamkohlerModule({ dark }: { dark: boolean }) {
  const [site, setSite] = useState<ReactionSite>('bulk');
  const [law, setLaw] = useState<RateLaw>('first');
  const [first, setFirst] = useState<DaParams>(DEFAULT_BULK);
  const [zero, setZero] = useState<DaParams>(DEFAULT_ZERO);
  const [mm, setMM] = useState<DaParams>(DEFAULT_MM);
  const [surf, setSurf] = useState<DaParams>(DEFAULT_SURFACE);
  const [presetId, setPresetId] = useState('matched');
  const [running, setRunning] = useState(true);
  const [dim, setDim] = useState<'2d' | '3d'>('2d');
  const [statsRaw, setStats] = useState<DaStats | null>(null);

  // The surface tab is first order only; the bulk tab carries the rate law.
  const bulkLaw: RateLaw = site === 'bulk' ? law : 'first';
  const p = site === 'surface' ? surf : law === 'zero' ? zero : law === 'mm' ? mm : first;
  const setFor = site === 'surface' ? setSurf : law === 'zero' ? setZero : law === 'mm' ? setMM : setFirst;
  const setP = (key: keyof DaParams, v: number) => {
    setFor((q) => ({ ...q, [key]: v }));
    setPresetId('');
  };

  const d = useMemo(() => {
    const tDiff = (p.L * p.L) / p.D;
    if (site === 'surface') {
      const Da = damkohlerSurface(p.k, p.L, p.D);
      return {
        Da, lawDa: Da, beta: 0, tDiff,
        tRxn: p.L / p.k,
        wall: wallValue(Da),
        share: filmShare(Da),
        flux: surfaceFluxPerC0(p.k, p.L, p.D),
      };
    }
    if (bulkLaw === 'zero') {
      const Cs = p.Cs ?? 1;
      const Da = damkohlerZero(p.k, p.L, p.D, Cs);
      const eta = zeroEffectiveness(Da);
      return {
        Da, lawDa: Da, beta: 0, tDiff,
        tRxn: Cs / p.k,
        // Where the reactant would run out, whether or not the slab is that thick.
        front: Math.sqrt((2 * p.D * Cs) / p.k),
        dead: (1 - zeroFront(Da)) * p.L,
        eta,
        sealed: zeroSealedFace(Da),
        flux: eta * p.k * p.L,
      };
    }
    if (bulkLaw === 'mm') {
      const Cs = p.Cs ?? 1, Km = p.Km ?? 1;
      const g = damkohlerMM(p.k, Km, Cs, p.L, p.D);
      const sol = solveMM(g.Da1, g.beta);
      return {
        Da: g.Da, lawDa: g.Da1, beta: g.beta, tDiff,
        tRxn: (Km + Cs) / p.k,
        eta: sol.eta,
        sealed: sol.sealed,
        flux: (sol.eta * p.k * Cs * p.L) / (Km + Cs),
      };
    }
    const Da = damkohlerBulk(p.k, p.L, p.D);
    const phi = thiele(Da);
    return {
      Da, lawDa: Da, beta: 0, tDiff, phi,
      tRxn: 1 / p.k,
      delta: penetrationDepth(p.D, p.k),
      eta: effectiveness(phi),
      sealed: sealedFace(phi),
      flux: slabFluxPerCs(p.k, p.D, p.L),
    };
  }, [site, bulkLaw, p]);

  // A new setting starts fresh walkers, so counts are tagged with the setting
  // they came from and ignored once it changes.
  const DaV = visualDa(site, d.lawDa);
  const betaV = bulkLaw === 'mm' ? visualBeta(d.beta) : 0;
  const stats = statsRaw && statsRaw.tag === statsTag(site, DaV, p.L, bulkLaw, betaV) ? statsRaw : null;

  const verdict =
    d.Da > 10
      ? 'diffusion-limited: diffusion is the slow step'
      : d.Da < 0.1
        ? 'reaction-limited: the reaction sets the pace'
        : 'both matter: neither can be dropped';

  // Counts are shown only once there are enough of them to mean something.
  const MIN_EVENTS = 100;
  const counted = (show: (m: number) => string): string =>
    !stats ? '…' : stats.events < MIN_EVENTS
      ? `counting (${stats.events} of ${MIN_EVENTS} reactions)`
      : `${show(stats.measured)} (over ${Math.round(stats.elapsed)} s)`;
  const presets = DA_PRESETS.filter((q) => q.site === site && (site === 'surface' || (q.law ?? 'first') === law));
  const preset = DA_PRESETS.find((q) => q.id === presetId);
  const fluxUnit = bulkLaw === 'first' || site === 'surface' ? 'cm/s' : 'µmol/(cm²·s)';

  const daLabel = site === 'surface'
    ? '\\mathrm{Da} = kL/D'
    : bulkLaw === 'zero'
      ? '\\mathrm{Da}_0 = k_0 L^2/(D C_s)'
      : bulkLaw === 'mm'
        ? '\\mathrm{Da} = V_{\\max} L^2/(D(K_m + C_s))'
        : '\\mathrm{Da} = k_1 L^2/D';
  const rxnLabel = site === 'surface'
    ? 't_{\\mathrm{rxn}} = L/k'
    : bulkLaw === 'zero'
      ? 't_{\\mathrm{rxn}} = C_s/k_0'
      : bulkLaw === 'mm'
        ? 't_{\\mathrm{rxn}} = (K_m + C_s)/V_{\\max}'
        : 't_{\\mathrm{rxn}} = 1/k_1';
  const rxnHint = bulkLaw === 'zero'
    ? 'the time to use up the surface value; Da₀ is the ratio of the two'
    : bulkLaw === 'mm'
      ? 'the reaction\'s clock at the surface value; Da is the ratio of the two'
      : 'the reaction\'s clock; Da is the ratio of the two';

  return (
    <div className="space-y-5">
      <ModuleHeader />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="order-1 space-y-5 lg:col-start-1 lg:row-start-1">
          <Panel
            title="Diffuse, then react"
            subtitle={
              site === 'bulk'
                ? 'Walkers from a stirred bath, reacting by chance wherever they are.'
                : 'Walkers cross a stagnant film and react only at the far wall.'
            }
            right={
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <div className="w-28">
                  <Segmented<'2d' | '3d'>
                    ariaLabel="View dimension"
                    value={dim}
                    options={[
                      { value: '2d', label: '2D', title: 'The walkers against the analytic profile: drag to pan, scroll to zoom' },
                      { value: '3d', label: '3D', title: 'The same reaction as a block: drag to orbit' },
                    ]}
                    onChange={setDim}
                  />
                </div>
                <IconButton label={running ? 'Pause' : 'Play'} onClick={() => setRunning((r) => !r)}>
                  {running ? <Pause size={15} /> : <Play size={15} />}
                </IconButton>
              </div>
            }
          >
            <div className="mb-3 flex flex-wrap gap-2">
              <div className="w-full sm:w-80">
                <Segmented<ReactionSite>
                  ariaLabel="Where the reaction happens"
                  value={site}
                  options={[
                    { value: 'bulk', label: 'Reaction inside', title: 'A reaction everywhere in the slab: first order, zero order or Michaelis–Menten' },
                    { value: 'surface', label: 'At the surface', title: 'A first-order reaction at a wall, behind a stagnant film: Da = kL/D' },
                  ]}
                  onChange={(s) => {
                    // Each tab keeps its own settings; the preset highlight follows them.
                    const q = s === 'surface' ? surf : law === 'zero' ? zero : law === 'mm' ? mm : first;
                    setSite(s);
                    setPresetId(matchPreset(s, law, q));
                  }}
                />
              </div>
              {site === 'bulk' && (
                <div className="w-full sm:w-[28rem]">
                  <Segmented<RateLaw>
                    ariaLabel="Rate law"
                    value={law}
                    options={[
                      { value: 'first', label: 'First order', title: 'Rate = k₁C: Da = k₁L²/D' },
                      { value: 'zero', label: 'Zero order', title: 'Rate = k₀ wherever there is any reactant: Da₀ = k₀L²/(DC_s)' },
                      { value: 'mm', label: 'Michaelis–Menten', title: 'Rate = V_maxC/(K_m + C): first order when dilute, zero order when saturated' },
                    ]}
                    onChange={(l) => {
                      const q = l === 'zero' ? zero : l === 'mm' ? mm : first;
                      setLaw(l);
                      setPresetId(matchPreset('bulk', l, q));
                    }}
                  />
                </div>
              )}
            </div>
            {dim === '2d' ? (
              <DamkohlerCanvas
                site={site} law={bulkLaw} Da={d.lawDa} beta={d.beta} L={p.L}
                running={running} dark={dark} onStats={setStats}
              />
            ) : (
              <Damkohler3DCanvas site={site} law={bulkLaw} Da={d.lawDa} beta={d.beta} running={running} dark={dark} />
            )}
            <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Each walker takes the same unbiased steps as in the diffusion modules and reacts
              by chance alone. Nothing tells it the profile.{' '}
              {bulkLaw === 'zero'
                ? 'Under zero order a fixed amount reacts per unit volume, so the chance for each walker rises where walkers are scarce. Each one reads how crowded its neighborhood is from the walkers\' own running density, never from the formula. '
                : bulkLaw === 'mm'
                  ? 'Under Michaelis–Menten the enzyme saturates, so the chance for each walker falls where walkers are crowded. Each one reads how crowded its neighborhood is from the walkers\' own running density, never from the formula. '
                  : 'The chance per step is fixed. '}
              Every reaction flashes where it happens and leaves a red mark, so the marks show
              where the body is doing its work. Speeds are cosmetic: the visual rate is chosen so
              the visual Da equals the physical one, pinned between 0.01 and 1000 (300 at a wall)
              {bulkLaw === 'mm' ? ', with C_s/K_m pinned between 0.01 and 100,' : ''} so the
              extremes stay watchable. When reactions are rare, both clocks run faster by one
              shared factor, printed on the canvas, which leaves Da as it is. A new setting starts
              the walkers on its own steady state.{' '}
              {dim === '2d' &&
                'The slab is drawn in x/L: its width follows L only on a log scale, so every mark sits at its share of L. Double L and the dashed δ or x* line moves toward the bath on screen, while its length in cm, in the readouts, stays put.'}
            </p>
          </Panel>
        </div>

        <div className="order-3 space-y-5 lg:col-start-1 lg:row-start-2">
          <Panel title="Readouts" subtitle="Every value carries its units. Check them.">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <Stat label={<InlineMath math={daLabel} />} value={sci(d.Da)} tone="accent" hint={verdict} />
              <Stat
                label={<InlineMath math="t_{\mathrm{diff}} = L^2/D" />}
                value={timeS(d.tDiff)}
                hint="diffusion's clock across the body"
              />
              <Stat label={<InlineMath math={rxnLabel} />} value={timeS(d.tRxn)} hint={rxnHint} />
              {site === 'bulk' ? (
                <>
                  {bulkLaw === 'first' && (
                    <Stat
                      label={<InlineMath math="\delta = \sqrt{D/k_1}" />}
                      value={lengthCm(d.delta!)}
                      hint={`how far the reactant gets · φ = L/δ = √Da = ${sci(d.phi!)}`}
                    />
                  )}
                  {bulkLaw === 'zero' && (
                    <Stat
                      label={<InlineMath math="x^* = \sqrt{2DC_s/k_0}" />}
                      value={lengthCm(d.front!)}
                      hint={d.Da <= 2
                        ? 'where the reactant would run out: past the sealed face, so the whole slab is fed'
                        : `where the reactant runs out. The last ${lengthCm(d.dead!)} is a dead zone, and x* does not depend on L`}
                    />
                  )}
                  {bulkLaw === 'mm' && (
                    <Stat
                      label={<InlineMath math="\beta = C_s/K_m" />}
                      value={sci(d.beta)}
                      hint={d.beta < 0.1
                        ? 'dilute: close to first order, with k₁ = V_max/K_m'
                        : d.beta > 10
                          ? 'saturated: close to zero order, with k₀ = V_max'
                          : 'between the two limits: the enzyme is partly saturated'}
                    />
                  )}
                  <Stat
                    label={<InlineMath math="\eta" />}
                    value={d.eta!.toFixed(3)}
                    tone="warm"
                    hint={`the share of the slab at work · counted from the walkers: ${counted((m) => m.toFixed(2))}`}
                  />
                  <Stat
                    label={<InlineMath math="C(L)/C_s" />}
                    value={d.sealed! < 1e-3 ? sci(d.sealed!) : d.sealed!.toFixed(3)}
                    hint={bulkLaw === 'zero' && d.Da > 2 ? 'at the sealed face, inside the dead zone' : 'at the sealed face'}
                  />
                  <Stat
                    label={<InlineMath math={bulkLaw === 'first' ? 'j(0)/C_s' : 'j(0)'} />}
                    value={sci(d.flux)}
                    unit={fluxUnit}
                    hint={bulkLaw === 'zero'
                      ? 'what enters per unit area, ηk₀L'
                      : bulkLaw === 'mm'
                        ? 'what enters per unit area, η · V_maxC_s/(K_m + C_s) · L'
                        : 'what enters per unit area and surface value, ηk₁L'}
                  />
                </>
              ) : (
                <>
                  <Stat
                    label={<InlineMath math="C(L)/C_0" />}
                    value={d.wall!.toFixed(3)}
                    tone="warm"
                    hint="= 1/(1 + Da), at the wall"
                  />
                  <Stat
                    label={<InlineMath math="j/C_0" />}
                    value={sci(d.flux)}
                    unit="cm/s"
                    hint="= k/(1 + Da) = 1/(L/D + 1/k): two resistances in series"
                  />
                  <Stat
                    label="Where the drop goes"
                    value={`${Math.round(100 * d.share!)}% · ${Math.round(100 * (1 - d.share!))}%`}
                    hint={`across the film · at the wall. Counted from the reactions: ${counted((m) => `${Math.round(100 * m)}% across the film`)}`}
                  />
                </>
              )}
              <Stat
                label="Reactions, counted · predicted"
                value={stats && stats.events >= MIN_EVENTS ? `${stats.rxRate.toFixed(1)} · ${stats.predicted.toFixed(1)}` : '…'}
                unit="per s"
                hint="walkers per second of animation, averaged since the last change: the count converges on the formula. Animation units: a larger D lowers Da and so the count, while the real rate in the readouts rises"
              />
            </div>
            {preset && (
              <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs leading-relaxed text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                <span className="font-semibold">Hand-check: </span>
                {preset.check}. Try it on paper.
              </p>
            )}
          </Panel>

          <Panel title={site === 'bulk' ? 'The effectiveness factor' : 'The surface value'}>
            <DamkohlerChart
              site={site}
              law={bulkLaw}
              Da={d.Da}
              beta={d.beta}
              etaNow={d.eta}
              measured={stats && stats.events >= MIN_EVENTS ? stats.measured : undefined}
              dark={dark}
            />
          </Panel>
        </div>

        {/* --------------------------------------------------- controls */}
        <div className="order-2 space-y-5 lg:col-start-2 lg:row-start-1 lg:row-span-2">
          <Panel title="Setup">
            <div className="space-y-5">
              <Slider
                label="Diffusivity, D"
                unit="cm²/s"
                value={p.D}
                min={1e-8}
                max={1e-4}
                log
                format={sci}
                onChange={(v) => setP('D', v)}
                hint="Easier diffusion lowers Da: the reactant gets further before it is used up."
              />
              {site === 'surface' && (
                <Slider
                  label="Surface rate constant, k"
                  unit="cm/s"
                  value={p.k}
                  min={1e-7}
                  max={1}
                  log
                  format={sci}
                  onChange={(v) => setP('k', v)}
                  hint="A first-order reaction at the wall only: rate = kC(L) per unit area."
                />
              )}
              {site === 'bulk' && bulkLaw === 'first' && (
                <Slider
                  label="Rate constant, k₁"
                  unit="1/s"
                  value={p.k}
                  min={1e-6}
                  max={10}
                  log
                  format={sci}
                  onChange={(v) => setP('k', v)}
                  hint="A first-order reaction everywhere inside: rate = k₁C per unit volume."
                />
              )}
              {site === 'bulk' && bulkLaw === 'zero' && (
                <Slider
                  label="Uptake rate, k₀"
                  unit="mM/s"
                  value={p.k}
                  min={1e-5}
                  max={10}
                  log
                  format={sci}
                  onChange={(v) => setP('k', v)}
                  hint="A fixed rate per unit volume wherever there is any reactant, and none where there is not."
                />
              )}
              {site === 'bulk' && bulkLaw === 'mm' && (
                <>
                  <Slider
                    label="Maximum rate, V_max"
                    unit="mM/s"
                    value={p.k}
                    min={1e-5}
                    max={10}
                    log
                    format={sci}
                    onChange={(v) => setP('k', v)}
                    hint="The rate per unit volume once the enzyme is saturated."
                  />
                  <Slider
                    label="Michaelis constant, K_m"
                    unit="mM"
                    value={p.Km ?? 1}
                    min={0.01}
                    max={100}
                    log
                    format={sci}
                    onChange={(v) => setP('Km', v)}
                    hint="The concentration at which the enzyme runs at half of V_max."
                  />
                </>
              )}
              {site === 'bulk' && bulkLaw !== 'first' && (
                <Slider
                  label="Bath value, C_s"
                  unit="mM"
                  value={p.Cs ?? 1}
                  min={0.01}
                  max={1000}
                  log
                  format={sci}
                  onChange={(v) => setP('Cs', v)}
                  hint={bulkLaw === 'zero'
                    ? 'The rate no longer scales with C, so C_s stays in Da₀: more in the bath pushes the front deeper.'
                    : 'Against K_m, this sets how saturated the enzyme is at the surface.'}
                />
              )}
              <Slider
                label={site === 'bulk' ? 'Slab thickness, L' : 'Film thickness, L'}
                value={p.L}
                min={1e-4}
                max={1}
                log
                format={lengthCm}
                onChange={(v) => setP('L', v)}
                hint={site === 'surface'
                  ? 'Da grows as L: the film is a resistance, L/D.'
                  : bulkLaw === 'zero'
                    ? 'Da₀ grows as L², but the front x* stays put: a thicker slab adds only dead zone.'
                    : 'Da grows as L²: thickness counts twice.'}
              />
            </div>
          </Panel>

          <Panel title="Example problems" subtitle="Load a setup, then check the numbers by hand.">
            <div className="space-y-2">
              {presets.map((pr) => {
                const active = pr.id === presetId;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setFor(pr.params);
                      setPresetId(pr.id);
                    }}
                    className={
                      'w-full rounded-lg border px-3 py-2.5 text-left transition-colors ' +
                      (active
                        ? 'border-sky-300 bg-sky-50 dark:border-sky-700 dark:bg-sky-950/50'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/60')
                    }
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{pr.name}</span>
                      <span className="shrink-0 text-[11px] font-mono text-slate-500 dark:text-slate-400">{pr.source}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{pr.blurb}</p>
                  </button>
                );
              })}
            </div>
          </Panel>
        </div>
      </div>

      {/* ---------------------------------------------------- equations */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <EquationCard
            title="One group survives"
            latex={String.raw`\frac{d^2\theta}{d\xi^2} = \mathrm{Da}\,\theta, \qquad \mathrm{Da} = \frac{k_1 L^2}{D}, \qquad \xi = \frac{x}{L},\ \ \theta = \frac{C}{C_s}`}
            note="Measure depth in slab thicknesses and concentration in surface values, and the balance D C″ − k₁C = 0 keeps a single parameter. With θ(0) = 1 and a sealed face, dθ/dξ = 0 at ξ = 1, the profile can depend on nothing else."
          />
          <EquationCard
            title="A ratio of two clocks"
            latex={String.raw`\mathrm{Da} = \frac{t_{\mathrm{diff}}}{t_{\mathrm{rxn}}} = \frac{L^2/D}{1/k_1}, \qquad \delta = \sqrt{\frac{D}{k_1}}, \qquad \phi = \sqrt{\mathrm{Da}} = \frac{L}{\delta}`}
            note="Large Da: the reaction is over long before diffusion can cross the body, so diffusion is the slow step (diffusion-limited). Small Da: the reaction sets the pace (reaction-limited). φ is the Thiele modulus, and δ is how far the reactant gets."
          />
          <EquationCard
            title="The slab with a sealed face"
            latex={String.raw`\frac{C(x)}{C_s} = \frac{e^{-\phi x/L} + e^{-2\phi}\, e^{\phi x/L}}{1 + e^{-2\phi}}, \qquad \frac{C(L)}{C_s} = \frac{2\, e^{-\phi}}{1 + e^{-2\phi}}`}
            note="The same algebra as an insulated-tip fin, written with exponentials. A thick slab (φ ≫ 1) gives C ≈ C_s e^{−x/δ}; a thin one (φ ≪ 1) stays nearly flat, with C(L)/C_s ≈ 1 − φ²/2."
          />
          <EquationCard
            key={`zero-${bulkLaw === 'zero'}`}
            title="Zero order: a front and a dead zone"
            latex={String.raw`\frac{d^2\theta}{d\xi^2} = \mathrm{Da}_0, \qquad \mathrm{Da}_0 = \frac{k_0 L^2}{D C_s}, \qquad x^* = \sqrt{\frac{2 D C_s}{k_0}}, \qquad \eta = \min\!\left(1, \frac{x^*}{L}\right)`}
            note="The rate no longer scales with C, so C_s stays in the group. Up to Da₀ = 2 the reactant reaches the sealed face, with θ = 1 − Da₀ξ + Da₀ξ²/2. Past it the reactant runs out at x*, where C and its slope both reach zero, and the rest is a dead zone. x* does not depend on L, so a thicker slab adds only dead tissue, and η = x*/L = √(2/Da₀)."
            defaultOpen={bulkLaw === 'zero'}
          />
        </div>
        <div className="space-y-4">
          <EquationCard
            title="How much of the slab is working"
            latex={String.raw`\eta = \frac{j(0)}{k_1 C_s L} = \frac{1}{\phi}\,\frac{1 - e^{-2\phi}}{1 + e^{-2\phi}}`}
            note="η → 1 as φ → 0, with every point reacting at the surface value. η → 1/φ = δ/L as φ grows, with only the outer δ at work. In between the change is broad: η = 0.76 at φ = 1, 0.48 at φ = 2 and 0.20 at φ = 5. What enters at x = 0 is exactly what reacts inside."
          />
          <EquationCard
            key={`mm-${bulkLaw === 'mm'}`}
            title="Michaelis–Menten: between the two"
            latex={String.raw`\frac{d^2\theta}{d\xi^2} = \frac{\mathrm{Da}_1\,\theta}{1 + \beta\theta}, \qquad \mathrm{Da}_1 = \frac{V_{\max} L^2}{D K_m}, \qquad \beta = \frac{C_s}{K_m}, \qquad \mathrm{Da} = \frac{L^2/D}{(K_m + C_s)/V_{\max}} = \frac{\mathrm{Da}_1}{1 + \beta}`}
            note="Two groups now. Dilute (β ≪ 1), the rate is V_maxC/K_m: first order with k₁ = V_max/K_m. Saturated (β ≫ 1), it is V_max: zero order with k₀ = V_max. No closed form covers the range between, so η here comes from solving the balance numerically, by Newton's method on a 2000-point grid. Writing Da with t_rxn = (K_m + C_s)/V_max puts all three laws on one axis."
            defaultOpen={bulkLaw === 'mm'}
          />
          <EquationCard
            title="At a surface: two resistances in series"
            latex={String.raw`\frac{C(L)}{C_0} = \frac{1}{1 + \mathrm{Da}}, \qquad \mathrm{Da} = \frac{kL}{D}, \qquad j = \frac{k C_0}{1 + \mathrm{Da}} = \frac{C_0}{L/D + 1/k}`}
            note="Diffusion across the film and the reaction at the wall run one after the other, so their resistances add and they share one drop, in proportion to L/D and 1/k. A sphere of radius R taking up a reactant at its surface gives the same surface value with Da = kR/D."
            defaultOpen={false}
          />
        </div>
      </div>

      <Panel title="Things to try">
        <ul className="list-disc space-y-2 pl-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          <li>Load <strong>Evenly matched</strong> and watch where the red marks land. Raise k₁ a decade at a time. Where does the slab stop working?</li>
          <li>On the <strong>Enzyme in a thick gel slab</strong>, double L. The rate per unit area, j(0), barely moves. Why not?</li>
          <li>Load <strong>A drug crossing a thin metabolizing layer</strong> and count the flashes for ten seconds. They are few, and spread across the whole slab. Which step is slow?</li>
          <li>Pick <strong>Zero order</strong> and load the thick slice with a dead core. Raise L: does the front move? Now raise C_s instead.</li>
          <li>Pick <strong>Michaelis–Menten</strong> and step through the three bath values. Watch the C = K_m line on the canvas, and the η curve sliding from one dashed bound to the other.</li>
          <li>Switch to <strong>At the surface</strong> and load the fast sensor. Raise k by a decade: how much does the rate gain? Now halve the film thickness instead.</li>
          <li>Set Da = 1 in both tabs. Same number: what does each profile say about where the drop goes?</li>
        </ul>
      </Panel>
    </div>
  );
}

function ModuleHeader() {
  return (
    <header className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-300">
          Flux laws
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Reaction against diffusion
        </span>
      </div>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
        The Damköhler Number
      </h1>
      <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        Let a reactant diffuse into a body that uses it up, and one number decides how far it
        gets: Da, the time diffusion needs to cross the body over the time the reaction needs to
        use the reactant up. At small Da the whole body works at full strength. At large Da the
        reaction is over within a thin layer at the surface, and the inside never sees the
        reactant at all. The rate law changes the details: a zero-order reaction can leave a dead
        zone where nothing reacts, and Michaelis–Menten moves from first order to zero order as the
        bath value passes K_m.
      </p>
    </header>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
    >
      {children}
    </button>
  );
}
