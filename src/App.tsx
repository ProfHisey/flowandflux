import { useEffect, useRef, useState } from 'react';

import { ChevronDown, Moon, Sun, Waves } from 'lucide-react';
import { DividerModule } from './modules/Divider/DividerModule';
import { GasLiquidModule } from './modules/GasLiquid/GasLiquidModule';
import { UnsteadyModule } from './modules/UnsteadyDiffusion/UnsteadyModule';
import { FicksLawModule } from './modules/FicksLaw/FicksLawModule';
import { FourierLawModule } from './modules/FourierLaw/FourierLawModule';
import { NewtonModule } from './modules/NewtonViscosity/NewtonModule';
import { StokesModule } from './modules/Stokes/StokesModule';
import { PoiseuilleModule } from './modules/Poiseuille/PoiseuilleModule';
import { PecletModule } from './modules/Peclet/PecletModule';
import { CoolingModule } from './modules/Cooling/CoolingModule';
import { WallModule } from './modules/Wall/WallModule';
import { BoundaryConditionsModule } from './modules/BoundaryConditions/BCModule';
import { DamkohlerModule } from './modules/Damkohler/DamkohlerModule';
import { SemiInfiniteModule } from './modules/SemiInfinite/SemiInfiniteModule';
import { TransientModule } from './modules/Transient/TransientModule';
// Heisler charts are UNPUBLISHED for now (Sept 2026) — module code intact in
// modules/Transient/HeislerModule.tsx; restore by uncommenting this import, the
// nav entry, and the render branch below.
// import { HeislerModule } from './modules/Transient/HeislerModule';
import { CorrelationsModule } from './modules/Correlations/CorrelationsModule';
import { MixingCupModule } from './modules/MixingCup/MixingCupModule';
import { PerfusionModule } from './modules/Perfusion/PerfusionModule';
import { WalkerModule } from './modules/Walker/WalkerModule';
import { RttModule } from './modules/Rtt/RttModule';
import { RttLiteModule } from './modules/Rtt/RttLiteModule';
import { useModuleAnalytics } from './hooks/useModuleAnalytics';
import { FeedbackForm } from './components/FeedbackForm';
import { ANALYTICS_ENABLED, isOptedOut, setOptedOut } from './lib/analytics';

/**
 * Modules are grouped by the PHYSICS, not by any one course's lesson plan —
 * the menu is meant to make sense to a student at any university. Within a
 * group, easier things come first. The URL hash stays a shareable deep link.
 */
interface ModuleEntry {
  id: string;
  name: string;
  tag: string;
}
interface ModuleGroup {
  title: string;
  /** Short label for the header button. */
  short: string;
  items: ModuleEntry[];
}

const GROUPS: ModuleGroup[] = [
  {
    title: 'Start here',
    short: 'Start',
    items: [
      { id: 'divider', name: 'The divider', tag: 'no equations — pull the wall, watch' },
      { id: 'box', name: 'The box', tag: 'in, out, and what is left — the first balance' },
      { id: 'gasliquid', name: 'Gases & liquids', tag: 'why D is what it is — flights vs rattling' },
    ],
  },
  {
    title: 'The phenomenological flux laws',
    short: 'Flux laws',
    items: [
      { id: 'fick', name: "Fick's law", tag: 'mass down a gradient' },
      { id: 'fourier', name: "Fourier's law", tag: 'heat down a gradient' },
      { id: 'newton', name: "Newton's law of viscosity", tag: 'momentum down a gradient' },
      { id: 'wall', name: 'Transport resistance', tag: "Ohm's law for heat and mass — layers as resistors" },
      { id: 'bc', name: 'Boundary conditions', tag: 'value, flux, or a film — what closes the equation' },
      { id: 'damkohler', name: 'The Damköhler number', tag: 'reaction against diffusion: which step is slow' },
    ],
  },
  {
    title: 'Unsteady transport',
    short: 'Unsteady',
    items: [
      { id: 'bolus', name: 'Bolus dispersion', tag: 'a release spreading as √t' },
      { id: 'semi', name: 'Semi-infinite media', tag: 'a face held, a front marching in as √t' },
      { id: 'touch', name: 'Sudden contact', tag: 'erf fronts and the 44 °C line' },
      // Unpublished for now (see the HeislerModule import note):
      // { id: 'heisler', name: 'Heisler charts', tag: 'the finite body — Bi and Fo decide' },
    ],
  },
  {
    title: 'Momentum & flow',
    short: 'Momentum',
    items: [
      { id: 'rtt', name: 'Where you draw the box', tag: 'one theorem, four properties — and whose return is it' },
      { id: 'stokes', name: 'Stokes drag', tag: 'settling & centrifuges' },
      { id: 'poiseuille', name: 'Poiseuille & friends', tag: 'tube · parallel plates · falling film' },
    ],
  },
  {
    title: 'Convection',
    short: 'Convection',
    items: [
      { id: 'peclet', name: 'The Péclet number', tag: 'diffusion races the flow' },
      { id: 'cooling', name: 'Law of cooling', tag: 'h, τ = ρVc/hA, Biot — and the fin' },
      { id: 'mixingcup', name: 'The mixing cup', tag: 'what "the" stream temperature means' },
      { id: 'correlations', name: 'Nu & Sh correlations', tag: 'the lookup chart, computed live' },
      // Hidden from the nav for now (module code intact — restore by
      // uncommenting): { id: 'perfusion', name: 'The perfused channel', tag: 'can the flow feed every cell?' },
    ],
  },
  {
    // Detours that reuse the machinery above for something outside the
    // core syllabus. Kept in their own group so the main menu stays general.
    title: 'Special topics',
    short: 'Special topics',
    items: [
      { id: 'walker', name: 'The lone walker', tag: 'one path vs the cloud — and Bachelier\'s stock chart' },
    ],
  },
];

const ALL = GROUPS.flatMap((g) => g.items);
type ModuleId = string;

function initialModule(): ModuleId {
  const h = window.location.hash.replace('#', '');
  // #feedback is a shareable link straight to the form on the About page.
  if (h === 'about' || h === 'feedback') return 'about';
  // 'perfusion' is deliberately out of the nav, and therefore out of ALL —
  // so it needs its own case or #perfusion silently lands on the divider and
  // the render branch for it below is unreachable.
  if (h === 'perfusion') return 'perfusion';
  return ALL.find((m) => m.id === h)?.id ?? 'divider';
}

/**
 * Rendered on the About page only while counting is switched on, so the page
 * never describes something that is not happening. The claims here are the
 * invariants in lib/analytics.ts, in plain words — keep the two in step.
 */
function UsageNotice() {
  const [out, setOut] = useState(isOptedOut());
  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        How usage is measured
      </h2>
      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        This site counts which tools get opened and roughly how long each one is used,
        so the ones people actually reach for can be improved. The counting is anonymous
        in a specific, checkable sense: no cookies, no accounts, no advertising, no
        fingerprinting, and no identifier of any kind is stored in your browser.
        Individual visits are never linked to one another — nothing connects one tool you
        opened to the next, so no path through the site can be reconstructed. How long a
        tool was open is recorded only as a coarse range, never an exact time, and nothing
        you type or set in a tool is ever transmitted. The counts are handled by GoatCounter, which
        does not store IP addresses; the site sends each count itself, so none of
        GoatCounter's own code runs in your browser. If your browser sends a Do Not Track
        or Global Privacy Control signal, nothing is sent at all.
      </p>
      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
        <input
          type="checkbox"
          checked={out}
          onChange={(e) => {
            setOptedOut(e.target.checked);
            setOut(e.target.checked);
          }}
          className="h-3.5 w-3.5 accent-sky-600"
        />
        Don't count my usage on this device
      </label>
    </div>
  );
}

function AboutPage({ fromTool }: { fromTool: string }) {
  // Arriving by #feedback (the footer link, or a shared link) lands on the form.
  useEffect(() => {
    if (window.location.hash === '#feedback') document.getElementById('feedback')?.scrollIntoView();
  }, []);
  return (
    <div className="mx-auto max-w-2xl space-y-8 py-10">
      <div className="space-y-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          About
        </h1>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          FlowAndFlux is a collection of interactive simulations for learning
          transport phenomena — diffusion, heat conduction, viscous flow, and
          convection. Each module lets you drive the physics with your own
          numbers and watch what the equations actually describe. It is an
          independent side project, built and maintained by Colin Hisey.
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Disclaimer
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          This site is for <strong>visualization and educational purposes
          only</strong>. The simulations are built to make transport concepts
          visible and intuitive — not to produce authoritative numbers. They
          are not intended for research, engineering design work, solving
          homework problems, or any application where the results matter
          beyond building your own understanding. Some visual choices (such as
          animation speeds) are deliberately not to physical scale; where that
          is the case, the page says so.
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Independence
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          This is a <strong>personal project, developed independently on
          personal time</strong>. It is not affiliated with, endorsed by, or a
          production of any university, department, or employer, and nothing
          here is official course material or represents any institution's
          views. The examples throughout are invented and course-neutral.
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          How it was built
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          FlowAndFlux was developed with <strong>AI assistance</strong>. Every
          physics function is checked against hand-worked solutions by an
          automated test suite that runs before each deploy and blocks it on
          failure, and deliberate visual compromises — animation speeds,
          schematic sizes — are labeled as such on the page where they occur.
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Inspiration
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          The clarity bar for this site was set by{' '}
          <a
            href="https://phet.colorado.edu"
            className="font-medium text-sky-700 underline decoration-sky-300 underline-offset-2 hover:text-sky-900 dark:text-sky-400 dark:decoration-sky-700 dark:hover:text-sky-300"
          >
            PhET Interactive Simulations
          </a>{' '}
          at the University of Colorado Boulder. The Divider — set up two
          sides, remove the divider, watch — is a direct homage to their{' '}
          <a
            href="https://phet.colorado.edu/en/simulations/diffusion"
            className="font-medium text-sky-700 underline decoration-sky-300 underline-offset-2 hover:text-sky-900 dark:text-sky-400 dark:decoration-sky-700 dark:hover:text-sky-300"
          >
            Diffusion
          </a>{' '}
          simulation, and their insistence that a particle picture be legible
          before it is literal shaped every canvas here. FlowAndFlux shares no
          code or assets with PhET and is not affiliated with or endorsed by
          them — the debt is one of inspiration, gratefully acknowledged.
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          How it's licensed
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          The source is public so it can be checked, not so it can be resold.
          The code is under the{' '}
          <a
            href="https://polyformproject.org/licenses/noncommercial/1.0.0"
            className="font-medium text-sky-700 underline decoration-sky-300 underline-offset-2 hover:text-sky-900 dark:text-sky-400 dark:decoration-sky-700 dark:hover:text-sky-300"
          >
            PolyForm Noncommercial
          </a>{' '}
          license and the writing, questions, and figures under{' '}
          <a
            href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
            className="font-medium text-sky-700 underline decoration-sky-300 underline-offset-2 hover:text-sky-900 dark:text-sky-400 dark:decoration-sky-700 dark:hover:text-sky-300"
          >
            CC BY-NC-SA 4.0
          </a>
          , which together mean you may read, fork, adapt, and above all teach
          from any of this, with credit, for free.{' '}
          <strong>Classroom and institutional use is explicitly covered</strong>{' '}
          — if you are a teacher, this license was chosen with you in mind. What
          is not permitted is selling it, running it with advertising, or putting
          it behind a paywall. The name FlowAndFlux and the site's identity are
          not covered by either license: fork it freely, but run it under your
          own name.
        </p>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          The physics itself belongs to nobody. Equations, derivations, and
          standard results are facts, which copyright does not reach — the
          licenses cover this particular expression of them, not the science.
        </p>
      </div>

      {ANALYTICS_ENABLED && <UsageNotice />}

      <div id="feedback" className="scroll-mt-24 space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Feedback
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Spotted a bug, a confusing label, or a number that looks wrong? Want a tool that
          is not here yet? Every note is read.
        </p>
        <FeedbackForm tools={GROUPS} initialTool={fromTool} />
      </div>
    </div>
  );
}

export default function App() {
  // Night mode is the site default (white objects vanish on a light page);
  // the header toggle still lets anyone switch.
  const [dark, setDark] = useState(true);
  const [moduleId, setModuleId] = useState<ModuleId>(initialModule);
  /** The tool open before the About page, to preselect in the feedback form. */
  const [fromTool, setFromTool] = useState('');

  // Anonymous usage counting. Off until ANALYTICS_ENABLED is flipped; this is
  // the ONLY call site, so the module lifecycle is measured in one place.
  useModuleAnalytics(moduleId);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    const onHash = () => setModuleId(initialModule());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const select = (id: ModuleId) => {
    if (id === 'about' && moduleId !== 'about') setFromTool(moduleId);
    setModuleId(id);
    window.history.replaceState(null, '', `#${id}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-slate-800 dark:bg-slate-900/85">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => select('divider')}
            aria-label="FlowAndFlux home"
            className="flex min-w-0 shrink-0 items-center gap-3 rounded-lg px-1 py-0.5 text-left transition-opacity hover:opacity-75"
          >
            <Waves size={20} className="shrink-0 text-sky-600 dark:text-sky-400" />
            <span className="min-w-0">
              <span className="block text-sm font-bold tracking-tight">FlowAndFlux</span>
              <span className="hidden text-[11px] leading-tight text-slate-500 dark:text-slate-400 sm:block">
                Transport phenomena, made visible
              </span>
            </span>
          </button>

          <ModulePicker current={moduleId} onSelect={select} />

          <button
            type="button"
            onClick={() => select('about')}
            className={
              'ml-auto shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ' +
              (moduleId === 'about'
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100')
            }
          >
            About
          </button>

          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="shrink-0 rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        {moduleId === 'divider' && <DividerModule dark={dark} />}
        {moduleId === 'gasliquid' && <GasLiquidModule dark={dark} />}
        {moduleId === 'fick' && <FicksLawModule dark={dark} />}
        {moduleId === 'fourier' && <FourierLawModule dark={dark} />}
        {moduleId === 'wall' && <WallModule dark={dark} />}
        {moduleId === 'bc' && <BoundaryConditionsModule dark={dark} />}
        {moduleId === 'damkohler' && <DamkohlerModule dark={dark} />}
        {moduleId === 'bolus' && <UnsteadyModule dark={dark} />}
        {moduleId === 'semi' && <SemiInfiniteModule dark={dark} />}
        {moduleId === 'touch' && <TransientModule dark={dark} />}
        {/* Unpublished for now: {moduleId === 'heisler' && <HeislerModule dark={dark} />} */}
        {moduleId === 'newton' && <NewtonModule dark={dark} />}
        {moduleId === 'stokes' && <StokesModule dark={dark} />}
        {moduleId === 'poiseuille' && <PoiseuilleModule dark={dark} />}
        {moduleId === 'peclet' && <PecletModule dark={dark} />}
        {moduleId === 'cooling' && <CoolingModule dark={dark} />}
        {moduleId === 'mixingcup' && <MixingCupModule dark={dark} />}
        {moduleId === 'correlations' && <CorrelationsModule dark={dark} />}
        {moduleId === 'perfusion' && <PerfusionModule dark={dark} />}
        {moduleId === 'walker' && <WalkerModule dark={dark} />}
        {moduleId === 'rtt' && <RttModule dark={dark} />}
        {moduleId === 'box' && <RttLiteModule dark={dark} />}
        {moduleId === 'about' && <AboutPage fromTool={fromTool} />}
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-10 pt-4">
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          FlowAndFlux · an independent personal project, not affiliated with or
          endorsed by any institution · built for anyone learning transport.
          Physics is real; animation speed is not. ·{' '}
          <button
            type="button"
            onClick={() => {
              window.history.replaceState(null, '', '#feedback');
              if (moduleId === 'about') {
                document.getElementById('feedback')?.scrollIntoView({ behavior: 'smooth' });
              } else {
                setFromTool(moduleId);
                setModuleId('about');
              }
            }}
            className="font-medium text-sky-700 underline decoration-sky-300 underline-offset-2 hover:text-sky-900 dark:text-sky-400 dark:decoration-sky-700 dark:hover:text-sky-300"
          >
            Send feedback
          </button>
        </p>
      </footer>
    </div>
  );
}

/**
 * The module menu: one header button per physics group (five in all), each
 * opening its own small dropdown. Single-module groups act as plain
 * buttons. The active group is highlighted so you always know roughly
 * where you are, and the page's own header says exactly.
 */
function ModulePicker({
  current,
  onSelect,
}: {
  current: string;
  onSelect: (id: string) => void;
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  /** The group button that opened the current menu, so Escape can return focus. */
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (openIdx === null) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenIdx(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenIdx(null);
        // ...and put focus back on the trigger, or the keyboard user is
        // dumped at the top of the document.
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openIdx]);

  return (
    <nav
      ref={rootRef}
      aria-label="Modules"
      // No overflow container here: the dropdown panels are absolutely
      // positioned, and an overflow-x-auto ancestor CLIPS them (they open
      // invisibly and only a stray scrollbar shows). On narrow screens the
      // buttons wrap to a second row instead.
      className="relative order-last flex w-full min-w-0 flex-wrap items-center gap-1 sm:order-none sm:ml-2 sm:w-auto"
    >
      {GROUPS.map((g, i) => {
        const inGroup = g.items.some((m) => m.id === current);
        const single = g.items.length === 1;
        const open = openIdx === i;
        const btnClass =
          'flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ' +
          (inGroup
            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100');
        if (single) {
          return (
            <button
              key={g.title}
              type="button"
              onClick={() => {
                onSelect(g.items[0].id);
                setOpenIdx(null);
              }}
              className={btnClass}
            >
              {g.short}
            </button>
          );
        }
        return (
          <div key={g.title} className="static shrink-0 sm:relative">
            <button
              type="button"
              ref={(el) => {
                if (open) triggerRef.current = el;
              }}
              onClick={() => setOpenIdx(open ? null : i)}
              aria-expanded={open}
              aria-haspopup="menu"
              className={btnClass}
            >
              {g.short}
              <ChevronDown
                size={13}
                className={'transition-transform ' + (open ? 'rotate-180' : '')}
              />
            </button>
            {open && (
              <div
                role="menu"
                className="absolute inset-x-0 top-full z-30 mt-2 rounded-xl border border-slate-200 bg-white p-2 shadow-lg sm:inset-x-auto sm:left-0 sm:w-[290px] dark:border-slate-700 dark:bg-slate-900"
              >
                <p className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {g.title}
                </p>
                {g.items.map((m) => {
                  const isActive = m.id === current;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelect(m.id);
                        setOpenIdx(null);
                      }}
                      className={
                        'block w-full rounded-lg px-2 py-1.5 text-left transition-colors ' +
                        (isActive
                          ? 'bg-sky-50 dark:bg-sky-950/50'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800')
                      }
                    >
                      <span
                        className={
                          'block text-sm font-medium ' +
                          (isActive
                            ? 'text-sky-800 dark:text-sky-300'
                            : 'text-slate-800 dark:text-slate-100')
                        }
                      >
                        {m.name}
                      </span>
                      <span className="block text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {m.tag}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}
