import { useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { InlineMath } from 'react-katex';

import { Panel, Stat } from '../../components/ui/Panel';
import { Slider } from '../../components/ui/Slider';
import { Segmented } from '../../components/ui/Segmented';
import { EquationCard } from '../../components/ui/EquationCard';

import {
  damkohlerBulk, damkohlerSurface, effectiveness, filmShare, penetrationDepth, sealedFace,
  slabFluxPerCs, statsTag, surfaceFluxPerC0, thiele, visualDa, wallValue, type ReactionSite,
} from '../../lib/damkohler';
import { lengthCm, sci, timeS } from '../../lib/format';
import { DamkohlerCanvas, type DaStats } from './DamkohlerCanvas';
import { Damkohler3DCanvas } from './Damkohler3DCanvas';
import { DamkohlerChart } from './DamkohlerChart';
import { DA_PRESETS, DEFAULT_BULK, DEFAULT_SURFACE, type DaParams } from './presets';

// The authored discussion questions (socratic.ts) are not rendered yet, by
// house policy: the content is kept, the panel is on hold.

export function DamkohlerModule({ dark }: { dark: boolean }) {
  const [site, setSite] = useState<ReactionSite>('bulk');
  const [bulk, setBulk] = useState<DaParams>(DEFAULT_BULK);
  const [surf, setSurf] = useState<DaParams>(DEFAULT_SURFACE);
  const [presetId, setPresetId] = useState('matched');
  const [running, setRunning] = useState(true);
  const [dim, setDim] = useState<'2d' | '3d'>('2d');
  const [statsRaw, setStats] = useState<DaStats | null>(null);

  const p = site === 'bulk' ? bulk : surf;
  const setP = (key: keyof DaParams, v: number) => {
    (site === 'bulk' ? setBulk : setSurf)((q) => ({ ...q, [key]: v }));
    setPresetId('');
  };

  const d = useMemo(() => {
    if (site === 'bulk') {
      const Da = damkohlerBulk(p.k, p.L, p.D);
      const phi = thiele(Da);
      return {
        Da, phi,
        tDiff: (p.L * p.L) / p.D,
        tRxn: 1 / p.k,
        delta: penetrationDepth(p.D, p.k),
        eta: effectiveness(phi),
        sealed: sealedFace(phi),
        flux: slabFluxPerCs(p.k, p.D, p.L),
      };
    }
    const Da = damkohlerSurface(p.k, p.L, p.D);
    return {
      Da, phi: thiele(Da),
      tDiff: (p.L * p.L) / p.D,
      tRxn: p.L / p.k,
      wall: wallValue(Da),
      share: filmShare(Da),
      flux: surfaceFluxPerC0(p.k, p.L, p.D),
    };
  }, [site, p]);

  // A new setting starts fresh walkers, so counts are tagged with the setting
  // they came from and ignored once it changes.
  const DaV = visualDa(site, d.Da);
  const stats = statsRaw && statsRaw.tag === statsTag(site, DaV, p.L) ? statsRaw : null;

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
  const presets = DA_PRESETS.filter((q) => q.site === site);
  const preset = DA_PRESETS.find((q) => q.id === presetId);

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
            <div className="mb-3 w-full sm:w-80">
              <Segmented<ReactionSite>
                ariaLabel="Where the reaction happens"
                value={site}
                options={[
                  { value: 'bulk', label: 'Reaction inside', title: 'A first-order reaction everywhere in the slab: Da = k₁L²/D' },
                  { value: 'surface', label: 'At the surface', title: 'A first-order reaction at a wall, behind a stagnant film: Da = kL/D' },
                ]}
                onChange={(s) => {
                  // Each tab keeps its own settings; the preset highlight follows them.
                  const q = s === 'bulk' ? bulk : surf;
                  const match = DA_PRESETS.find((pr) => pr.site === s
                    && pr.params.D === q.D && pr.params.k === q.k && pr.params.L === q.L);
                  setSite(s);
                  setPresetId(match ? match.id : '');
                }}
              />
            </div>
            {dim === '2d' ? (
              <DamkohlerCanvas site={site} Da={d.Da} L={p.L} running={running} dark={dark} onStats={setStats} />
            ) : (
              <Damkohler3DCanvas site={site} Da={d.Da} running={running} dark={dark} />
            )}
            <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Each walker takes the same unbiased steps as in the diffusion modules and reacts
              by chance alone, with a fixed probability per step. Nothing tells it the profile.
              Every reaction flashes where it happens and leaves a red mark, so the marks show
              where the body is doing its work. Speeds are cosmetic: the visual rate is chosen so
              the visual Da equals the physical one, pinned between 0.01 and 1000 (300 at a wall)
              so the extremes stay watchable. When reactions are rare, both clocks run faster by
              one shared factor, printed on the canvas, which leaves Da as it is. A new setting
              starts the walkers on its own steady state.
            </p>
          </Panel>
        </div>

        <div className="order-3 space-y-5 lg:col-start-1 lg:row-start-2">
          <Panel title="Readouts" subtitle="Every value carries its units. Check them.">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <Stat
                label={<InlineMath math={site === 'bulk' ? '\\mathrm{Da} = k_1 L^2/D' : '\\mathrm{Da} = kL/D'} />}
                value={sci(d.Da)}
                tone="accent"
                hint={verdict}
              />
              <Stat
                label={<InlineMath math="t_{\mathrm{diff}} = L^2/D" />}
                value={timeS(d.tDiff)}
                hint="diffusion's clock across the body"
              />
              <Stat
                label={<InlineMath math={site === 'bulk' ? 't_{\\mathrm{rxn}} = 1/k_1' : 't_{\\mathrm{rxn}} = L/k'} />}
                value={timeS(d.tRxn)}
                hint="the reaction's clock; Da is the ratio of the two"
              />
              {site === 'bulk' ? (
                <>
                  <Stat
                    label={<InlineMath math="\delta = \sqrt{D/k_1}" />}
                    value={lengthCm(d.delta!)}
                    hint={`how far the reactant gets · φ = L/δ = √Da = ${sci(d.phi)}`}
                  />
                  <Stat
                    label={<InlineMath math="\eta" />}
                    value={d.eta!.toFixed(3)}
                    tone="warm"
                    hint={`the share of the slab at work · counted from the walkers: ${counted((m) => m.toFixed(2))}`}
                  />
                  <Stat
                    label={<InlineMath math="C(L)/C_s" />}
                    value={d.sealed!.toFixed(3)}
                    hint="at the sealed face"
                  />
                  <Stat
                    label={<InlineMath math="j(0)/C_s" />}
                    value={sci(d.flux)}
                    unit="cm/s"
                    hint="what enters per unit area and surface value, ηk₁L"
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
                hint="walkers per second of animation, averaged since the last change: the count converges on the formula"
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
              Da={d.Da}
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
              {site === 'bulk' ? (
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
              ) : (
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
              <Slider
                label={site === 'bulk' ? 'Slab thickness, L' : 'Film thickness, L'}
                value={p.L}
                min={1e-4}
                max={1}
                log
                format={lengthCm}
                onChange={(v) => setP('L', v)}
                hint={site === 'bulk' ? 'Da grows as L²: thickness counts twice.' : 'Da grows as L: the film is a resistance, L/D.'}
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
                      (site === 'bulk' ? setBulk : setSurf)(pr.params);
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
        </div>
        <div className="space-y-4">
          <EquationCard
            title="How much of the slab is working"
            latex={String.raw`\eta = \frac{j(0)}{k_1 C_s L} = \frac{1}{\phi}\,\frac{1 - e^{-2\phi}}{1 + e^{-2\phi}}`}
            note="η → 1 as φ → 0, with every point reacting at the surface value. η → 1/φ = δ/L as φ grows, with only the outer δ at work. In between the change is broad: η = 0.76 at φ = 1, 0.48 at φ = 2 and 0.20 at φ = 5. What enters at x = 0 is exactly what reacts inside."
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
        reactant at all.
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
