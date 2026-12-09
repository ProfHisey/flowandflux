import { useRef, useState } from 'react';
import { useCanvas } from '../../hooks/useCanvas';
import {
  bulkProfileFn, expectedRate, filmProfile, fullRate, makeField, reactStep, seedSteady, substeps,
  SKIN, statsTag, thiele, timeLapse, visualBeta, visualDa, zeroFront,
  type DensityField, type RateLaw, type ReactionBox, type ReactionSite, type Walker,
} from '../../lib/damkohler';
import { applyZoom, gauss, rampColor, useWheelZoom } from '../FicksLaw/FickCanvas';

/**
 * Walkers diffuse in from a stirred bath and react by chance alone: anywhere
 * inside (bulk) or only within a thin skin at the far wall (surface). Every
 * reaction flashes where it happens and leaves a mark, so the marks map where
 * the body is doing its work. At small Da they spread across the whole slab;
 * at large Da they crowd into the outer delta and the rest is dead weight.
 *
 * Honest compromises, stated on the canvas or in the caption:
 *  - the walkers run at a visual diffusivity (VIS_D), and the visual rate
 *    constant is chosen so the VISUAL Da equals the physical one, pinned
 *    to the window DA_VIS outside which the picture would freeze or blur;
 *  - at small Da reactions are rare, so both clocks run faster by one shared
 *    factor (timeLapse), which leaves Da untouched and is printed;
 *  - a new setting reseeds the walkers straight onto its steady profile, so
 *    the picture never lags the readouts.
 * The step itself (lib/damkohler reactStep) is what verify.ts checks.
 */

export interface DaStats {
  /** Bulk: eta counted from the reactions. Surface: the counted rate as a
   *  share of the diffusion-limited D C0/L, which is the film's share of the
   *  drop, Da/(1 + Da). (C(L)/C0 = 1 minus that share would amplify the
   *  counting noise badly when C(L) is small, so it is not derived.) */
  measured: number;
  /** Reactions counted since the last reseed. */
  events: number;
  /** The setting these counts belong to (statsTag), so a reader can drop
   *  counts from a setting that has since changed. */
  tag: string;
  /** Reactions per second of animation, counted since the last reseed. */
  rxRate: number;
  /** What the analytic solution says that rate should be. */
  predicted: number;
  /** Seconds of animation behind the count. */
  elapsed: number;
}

// The net inflow from the bath is NOT reported. Hundreds of walkers per second
// jitter back and forth across the bathed face, and the net (a few per second)
// drowns in that noise over any window a reader would wait for. The balance
// it would show (what enters is what reacts) is pinned in verify.ts instead.

/** Visual diffusivity, px^2/s. Cosmetic, like D_VIS. */
const VIS_D = 600;
/** Walkers per px^2 at the bath value. */
const DENSITY = 0.0105;
const BATH = 30;
const MAX_MARKS = 220;
const FLASH_S = 0.7;
const HIST_BINS = 26;

export function DamkohlerCanvas({
  site,
  law = 'first',
  Da,
  beta = 0,
  L,
  running,
  dark,
  onStats,
}: {
  site: ReactionSite;
  /** Bulk rate law (ignored at a surface). */
  law?: RateLaw;
  /** Physical Da: the law's own parameter, Da (first), Da0 (zero) or Da1
   *  (MM). The canvas pins its own copy to DA_VIS. */
  Da: number;
  /** C_s/Km, for Michaelis-Menten (pinned by visualBeta). */
  beta?: number;
  /** Physical thickness, cm: sets the drawn width (log-mapped). */
  L: number;
  running: boolean;
  dark: boolean;
  onStats?: (s: DaStats) => void;
}) {
  const walkersRef = useRef<Walker[]>([]);
  const keyRef = useRef('');
  const marksRef = useRef<{ x: number; y: number }[]>([]);
  const flashesRef = useRef<{ x: number; y: number; age: number }[]>([]);
  const histRef = useRef(new Float64Array(HIST_BINS));
  /** Cumulative since the last reseed: a running mean converges, as the
   *  Fick counter's does. */
  const countRef = useRef({ rx: 0, t: 0 });
  const emitRef = useRef(0);
  /** Set at each reseed: the profile (one MM solve), the local-density field
   *  the zero-order and MM reactions read, and the expected rate. */
  const profRef = useRef<(xi: number) => number>(() => 1);
  const fieldRef = useRef<DensityField | undefined>(undefined);
  const rateRef = useRef(0);
  const zoomRef = useRef(1);
  const [zoomTick, setZoomTick] = useState(0);

  const DaV = visualDa(site, Da);
  const bulkLaw: RateLaw = site === 'bulk' ? law : 'first';
  const betaV = bulkLaw === 'mm' ? visualBeta(beta) : 0;
  const redrawKey = `${site}|${bulkLaw}|${DaV}|${betaV}|${L}|${dark}|${zoomTick}`;

  const canvasRef = useCanvas((ctx, frame) => {
    const { width: W, height: H } = frame;
    applyZoom(ctx, zoomRef.current, W, H);

    // Geometry. The drawn thickness tracks the L slider (log-mapped, 1 um to
    // 1 cm), and the visual rate constant follows it, so Da stays exact.
    const pad = 8;
    const x0 = pad + BATH + 18;
    const tL = Math.min(1, Math.max(0, (Math.log10(L) + 4) / 4));
    const maxW = W - pad - 22 - x0;
    const x1 = x0 + maxW * (0.55 + 0.45 * tL);
    const y0 = pad + 24;
    const y1 = H - pad - 36;
    if (x1 - x0 < 40 || y1 - y0 < 40) return;
    const box: ReactionBox = {
      site, law: bulkLaw, beta: betaV, D: VIS_D, Da: DaV,
      x0, x1, y0, y1, z0: 0, z1: 0, bath: BATH, density: DENSITY,
    };
    const Lpx = x1 - x0;
    const phi = thiele(DaV);

    // A new setting (or a resize) starts on its own steady state at once.
    const key = `${site}|${bulkLaw}|${DaV}|${betaV}|${Math.round(x0)}|${Math.round(x1)}|${Math.round(y0)}|${Math.round(y1)}`;
    if (key !== keyRef.current) {
      keyRef.current = key;
      profRef.current = site === 'bulk' ? bulkProfileFn(box) : (xi: number) => filmProfile(DaV, xi);
      fieldRef.current = bulkLaw === 'zero' || bulkLaw === 'mm' ? makeField(box, profRef.current) : undefined;
      rateRef.current = expectedRate(box);
      walkersRef.current = seedSteady(box, Math.random, profRef.current);
      marksRef.current = [];
      flashesRef.current = [];
      histRef.current = new Float64Array(HIST_BINS).map((_, b) => profRef.current((b + 0.5) / HIST_BINS));
      countRef.current = { rx: 0, t: 0 };
    }

    const prof = profRef.current;

    // ---- simulate
    const rate = rateRef.current;
    const laps = timeLapse(rate);
    if (running && frame.dt > 0) {
      const nBase = Math.max(1, Math.ceil(frame.dt / (1 / 60)));
      const h0 = frame.dt / nBase;
      const sub = substeps(box, h0);
      const c = countRef.current;
      for (let lap = 0; lap < laps; lap++) {
        for (let i = 0; i < nBase * sub; i++) {
          const r = reactStep(walkersRef.current, box, h0 / sub, Math.random, gauss, fieldRef.current);
          walkersRef.current = r.walkers;
          c.rx += r.reacted.length;
          for (const q of r.reacted) {
            flashesRef.current.push({ x: q.x, y: q.y, age: 0 });
            marksRef.current.push({ x: q.x, y: q.y });
          }
        }
      }
      c.t += frame.dt * laps;
      if (marksRef.current.length > MAX_MARKS) marksRef.current.splice(0, marksRef.current.length - MAX_MARKS);
      for (const f of flashesRef.current) f.age += frame.dt;
      flashesRef.current = flashesRef.current.filter((f) => f.age < FLASH_S);
      // Measured walker density, binned, on a slow moving average.
      const hist = histRef.current;
      const raw = new Float64Array(HIST_BINS);
      const bw = Lpx / HIST_BINS;
      for (const q of walkersRef.current) {
        if (q.x < x0) continue;
        raw[Math.min(HIST_BINS - 1, Math.floor((q.x - x0) / bw))]++;
      }
      const full = DENSITY * bw * (y1 - y0);
      for (let b = 0; b < HIST_BINS; b++) hist[b] += 0.02 * (raw[b] / full - hist[b]);
      emitRef.current += frame.dt;
      if (onStats && emitRef.current >= 0.4 && c.t >= 2) {
        emitRef.current = 0;
        const rx = c.rx / c.t;
        const measured = site === 'bulk'
          ? rx / fullRate(box)
          : rx / ((VIS_D * DENSITY * (y1 - y0)) / Lpx);
        onStats({ measured, rxRate: rx, predicted: rate, elapsed: c.t, events: c.rx, tag: statsTag(site, DaV, L, bulkLaw, betaV) });
      }
    }

    // ---- draw
    const ink = dark ? '#cbd5e1' : '#475569';
    const faint = dark ? '#64748b' : '#94a3b8';
    const rose = dark ? '251,113,133' : '225,29,72';

    // Field shading from the analytic profile, and the bath at full strength.
    for (let px = 0; px < Lpx; px++) {
      ctx.fillStyle = rampColor(prof(px / Lpx) * 0.85, dark, 0.55);
      ctx.fillRect(x0 + px, y0, 1.5, y1 - y0);
    }
    ctx.fillStyle = rampColor(0.85, dark, 0.55);
    ctx.fillRect(x0 - BATH, y0, BATH, y1 - y0);
    stripes(ctx, x0 - BATH, y0, BATH, y1 - y0, dark ? 'rgba(226,232,240,0.18)' : 'rgba(255,255,255,0.45)');

    // The far face: sealed (inert) or the reactive skin.
    if (site === 'bulk') {
      ctx.fillStyle = dark ? '#475569' : '#94a3b8';
      ctx.fillRect(x1, y0, 4, y1 - y0);
    } else {
      ctx.fillStyle = `rgba(${rose},0.28)`;
      ctx.fillRect(x1 - SKIN, y0, SKIN + 4, y1 - y0);
      ctx.fillStyle = `rgba(${rose},0.9)`;
      ctx.fillRect(x1, y0, 4, y1 - y0);
    }

    // Where reactions have happened: the most recent ones brightest.
    const marks = marksRef.current;
    for (let i = 0; i < marks.length; i++) {
      ctx.fillStyle = `rgba(${rose},${(0.3 + 0.62 * ((i + 1) / marks.length)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(marks[i].x, marks[i].y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // The walkers.
    ctx.fillStyle = dark ? 'rgba(226,232,240,0.8)' : 'rgba(15,23,42,0.6)';
    for (const q of walkersRef.current) ctx.fillRect(q.x - 0.9, q.y - 0.9, 1.8, 1.8);

    // Reactions as they happen.
    for (const f of flashesRef.current) {
      const u = f.age / FLASH_S;
      ctx.strokeStyle = `rgba(${rose},${(1 - u).toFixed(3)})`;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 2 + 9 * u, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Analytic profile (amber) against the measured walker density (squares).
    const amber = dark ? '#fbbf24' : '#d97706';
    const yOf = (th: number) => y1 - Math.min(1.12, th) * (y1 - y0) * 0.9;
    ctx.strokeStyle = amber;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const xi = i / 140;
      const yy = yOf(prof(xi));
      if (i === 0) ctx.moveTo(x0 + xi * Lpx, yy);
      else ctx.lineTo(x0 + xi * Lpx, yy);
    }
    ctx.stroke();
    ctx.fillStyle = amber;
    const bw = Lpx / HIST_BINS;
    for (let b = 0; b < HIST_BINS; b++) {
      ctx.fillRect(x0 + (b + 0.5) * bw - 2.2, yOf(histRef.current[b]) - 2.2, 4.4, 4.4);
    }

    ctx.font = '500 11px ui-sans-serif, system-ui, sans-serif';
    // Zero order: past Da0 = 2 the reactant runs out at x*, and beyond it is
    // a dead zone where nothing can react because nothing arrives.
    if (site === 'bulk' && bulkLaw === 'zero' && zeroFront(DaV) < 0.995) {
      const xs = x0 + zeroFront(DaV) * Lpx;
      stripes(ctx, xs, y0, x1 - xs, y1 - y0, dark ? 'rgba(148,163,184,0.22)' : 'rgba(100,116,139,0.25)');
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(xs, y0);
      ctx.lineTo(xs, y1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ink;
      ctx.textAlign = 'left';
      ctx.fillText('x* : the reactant runs out', xs + 4, y0 + 14);
      if (x1 - xs > 90) {
        ctx.textAlign = 'center';
        ctx.fillText('dead zone, C = 0', (xs + x1) / 2, (y0 + y1) / 2);
      }
    }
    // MM: where the enzyme is half saturated. Above the line it runs close to
    // flat out (zero order); below it the rate falls with C (first order).
    if (site === 'bulk' && bulkLaw === 'mm' && 1 / betaV < 1.05) {
      const yk = yOf(1 / betaV);
      ctx.strokeStyle = dark ? '#a5b4fc' : '#4f46e5';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(x0, yk);
      ctx.lineTo(x1, yk);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = dark ? '#a5b4fc' : '#4f46e5';
      ctx.textAlign = 'right';
      ctx.fillText('C = K_m', x1 - 4, yk - 4);
    }
    // First order: the penetration depth, where it lies inside the slab.
    if (site === 'bulk' && bulkLaw === 'first' && phi > 1.05) {
      const xd = x0 + Lpx / phi;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(xd, y0);
      ctx.lineTo(xd, y1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ink;
      ctx.textAlign = xd - x0 < 60 ? 'left' : 'center';
      ctx.fillText('δ = √(D/k₁)', xd - x0 < 60 ? xd + 4 : xd, y0 + 14);
    }

    // Labels.
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.fillText('stirred bath', x0 - BATH, y0 - 9);
    ctx.textAlign = 'right';
    ctx.fillText(site === 'bulk' ? 'sealed face' : 'reactive wall', x1 + 4, y0 - 9);
    ctx.fillStyle = faint;
    ctx.textAlign = 'left';
    const legend = 'amber: the analytic profile · squares: where the walkers are · red: reactions';
    const legendShort = 'amber: analytic · squares: measured · red: reactions';
    ctx.fillText(ctx.measureText(legend).width < W - 2 * pad ? legend : legendShort, pad, H - pad - 2);
    ctx.textAlign = 'right';
    const pinned = DaV !== Da || (bulkLaw === 'mm' && betaV !== beta);
    const note = [
      pinned ? 'visual Da or C_s/K_m pinned (the readouts are physical)' : 'visual Da = physical Da',
      laps > 1 ? `time-lapse ×${laps}` : '',
    ].filter(Boolean).join(' · ');
    ctx.fillText(note, W - pad, H - pad - 16);
  }, { running, redrawKey });

  useWheelZoom(canvasRef, zoomRef, setZoomTick);

  return (
    <canvas
      role="img"
      ref={canvasRef}
      className="block h-[300px] w-full rounded-lg bg-slate-50 dark:bg-slate-950 sm:h-[340px]"
      aria-label={
        site === 'bulk'
          ? 'Walkers diffusing from a stirred bath into a slab where they react; each reaction flashes and leaves a mark where it happened'
          : 'Walkers diffusing across a stagnant film to a wall where they react; each reaction flashes at the wall'
      }
    />
  );
}

function stripes(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1;
  for (let d = -h; d < w + h; d += 7) {
    ctx.beginPath();
    ctx.moveTo(x + d, y + h);
    ctx.lineTo(x + d + h, y);
    ctx.stroke();
  }
  ctx.restore();
}


