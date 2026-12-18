import { useMemo, useRef } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { peclet, profile, totalFlux, type PecletParams } from '../../lib/peclet';
import { molPerCm3TomM } from '../../lib/fick';
import { niceAxis, sci, tick } from '../../lib/format';
import { C_PINNED_AXIS_FLOOR_MM, C_SLIDER_MAX_MM } from './presets';

/**
 * Left: the profile against the pure-diffusion straight line — the bend IS
 * Pe. Right: total flux across six decades of Pe, with the two asymptotes
 * this whole module exists to separate: the diffusion floor (flat) and the
 * convection line (slope 1). The knee sits near Pe ~ 1, where the two
 * mechanisms tie.
 */
export function PecletChart({
  params,
  dark,
  pinned,
}: {
  params: PecletParams;
  dark: boolean;
  /**
   * True once the reader is driving the sliders rather than viewing a preset.
   * Pinning the axes is what makes the bath sliders visibly work, but it costs
   * the curated preset views a lot of vertical frame (a 5 mM profile on a
   * 0-20 mM axis lives in the bottom quarter, which flattens the very bend the
   * chart exists to show). So the presets keep their fitted axes, and the axes
   * pin the moment the reader takes control.
   */
  pinned: boolean;
}) {
  const data = useMemo(
    () =>
      profile(params, 140).map((d) => ({
        x: d.x,
        C: molPerCm3TomM(d.C),
        Cdiff: molPerCm3TomM(d.Cdiff),
      })),
    [params],
  );

  const fluxSweep = useMemo(() => sweep(params), [params]);

  /**
   * Neither axis here is fitted to its own curve, and that is the point.
   *
   * niceAxis is scale-equivariant, so an axis fitted to C(x) puts C0 and
   * 10*C0 at exactly the same pixels: dragging a bath slider moved the tick
   * labels and nothing else, which reads as a dead control (TA report, Aug
   * 2026 punch list #3). Pinning the ceiling to the slider's own full scale is
   * what makes C0 visibly lift the curve.
   *
   * Dilute presets fall back to a fitted axis — 'draft' runs at 1e-3 mM and
   * would otherwise be an invisible line along the floor.
   */
  const cAxis = useMemo(() => {
    const bathMaxMM = molPerCm3TomM(Math.max(params.C0, params.CL));
    if (pinned && bathMaxMM >= C_PINNED_AXIS_FLOOR_MM) {
      return { max: C_SLIDER_MAX_MM, ticks: [0, 5, 10, 15, 20] };
    }
    return niceAxis(Math.max(1e-12, ...data.map((d) => Math.max(d.C, d.Cdiff))));
  }, [pinned, params.C0, params.CL, data]);

  /**
   * Same trap on the flux chart, and worse: the whole curve N(Pe) scales with
   * D/L and with C0, so ANY axis recomputed from the current setup draws it on
   * the same pixels. The Pe marker then slid along a fixed picture, and
   * doubling D (Pe halves) put it lower on the curve while the real flux rose
   * or held: the marker moved the wrong way for D and for L.
   *
   * So once the reader is driving, the flux axis is frozen where it stood,
   * with a decade of room each side, and only ever widens (to whole decades)
   * if the curve would leave it. Inside that fixed frame the curve rises and
   * falls with the flux, and the dot at the live Pe moves the way N does. A
   * preset unfreezes it. A non-positive sweep (CL > C0 drives N negative,
   * which a log axis cannot show) falls back to recharts' own fitting.
   */
  const frozen = useRef<[number, number] | null>(null);
  const nDomain = useMemo((): [number, number] | ['auto', 'auto'] => {
    if (!pinned) {
      frozen.current = null;
      return ['auto', 'auto'];
    }
    const live = fluxSweep.map((d) => d.N).filter((n) => Number.isFinite(n) && n > 0);
    if (live.length < fluxSweep.length) return ['auto', 'auto'];
    const lo = Math.min(...live);
    const hi = Math.max(...live);
    let [a, b] = frozen.current ?? [lo / 10, hi * 10];
    if (lo < a) a = 10 ** Math.floor(Math.log10(lo));
    if (hi > b) b = 10 ** Math.ceil(Math.log10(hi));
    frozen.current = [a, b];
    return [a, b];
  }, [pinned, fluxSweep]);
  const Nnow = totalFlux(params);

  const grid = dark ? '#1e293b' : '#e2e8f0';
  const axis = dark ? '#64748b' : '#94a3b8';
  const Pe = peclet(params);
  const Ndiff = (params.D * (params.C0 - params.CL)) / params.L;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <ChartFrame title="Profile vs the diffusion line" formula={`C(x) at Pe = ${fmt(Pe)}`}>
        <ResponsiveContainer width="100%" height={190}>
          <LineChart data={data} margin={{ top: 6, right: 10, bottom: 20, left: 4 }}>
            <CartesianGrid stroke={grid} strokeDasharray="3 3" />
            <XAxis
              dataKey="x"
              type="number"
              domain={['dataMin', 'dataMax']}
              tickFormatter={tick}
              stroke={axis}
              tick={{ fontSize: 11 }}
              label={{ value: 'x (cm)', position: 'insideBottom', offset: -12, fontSize: 11, fill: axis }}
            />
            <YAxis
              domain={[0, cAxis.max]}
              ticks={cAxis.ticks}
              tickFormatter={tick}
              stroke={axis}
              tick={{ fontSize: 11 }}
              width={46}
              label={{ value: 'mM', angle: -90, position: 'insideLeft', fontSize: 11, fill: axis }}
            />
            <Tooltip
              contentStyle={tooltipStyle(dark)}
              formatter={((v: unknown, name: unknown) => [
                `${sci(Number(v))} mM`,
                name === 'C' ? 'with flow' : 'pure diffusion (Pe = 0)',
              ]) as never}
              labelFormatter={((v: unknown) => `x = ${sci(Number(v))} cm`) as never}
            />
            <Line
              type="monotone"
              dataKey="Cdiff"
              stroke={dark ? '#475569' : '#94a3b8'}
              strokeWidth={1.5}
              strokeDasharray="5 4"
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="C"
              stroke="#0ea5e9"
              strokeWidth={2.25}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
        <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          The x axis always runs from 0 to L. A longer channel squeezes the same exit layer
          (about D/v thick) into a smaller share of the axis, so read its width off the ticks.
        </p>
      </ChartFrame>

      <ChartFrame title="Flux across the regimes" formula="N(Pe), log–log">
        <ResponsiveContainer width="100%" height={190}>
          <LineChart data={fluxSweep} margin={{ top: 6, right: 10, bottom: 20, left: 4 }}>
            <CartesianGrid stroke={grid} strokeDasharray="3 3" />
            <XAxis
              dataKey="Pe"
              type="number"
              scale="log"
              domain={['dataMin', 'dataMax']}
              tickFormatter={tick}
              stroke={axis}
              tick={{ fontSize: 11 }}
              label={{ value: 'Pe = vL/D', position: 'insideBottom', offset: -12, fontSize: 11, fill: axis }}
            />
            <YAxis
              type="number"
              scale="log"
              domain={nDomain}
              tickFormatter={tick}
              stroke={axis}
              tick={{ fontSize: 11 }}
              width={54}
              label={{ value: 'mol/cm²·s', angle: -90, position: 'insideLeft', fontSize: 9, fill: axis }}
            />
            <Tooltip
              contentStyle={tooltipStyle(dark)}
              formatter={((v: unknown) => [`${sci(Number(v))} mol/cm²·s`, 'N']) as never}
              labelFormatter={((v: unknown) => `Pe = ${sci(Number(v))}`) as never}
            />
            <ReferenceLine y={Ndiff} stroke={dark ? '#64748b' : '#94a3b8'} strokeDasharray="4 3" />
            <ReferenceLine
              x={Math.min(1e4, Math.max(0.01, Pe))}
              stroke={dark ? '#38bdf8' : '#0284c7'}
              strokeDasharray="4 3"
            />
            {Pe >= 0.01 && Pe <= 1e4 && Nnow > 0 && (
              <ReferenceDot
                x={Pe}
                y={Nnow}
                r={4}
                fill={dark ? '#38bdf8' : '#0284c7'}
                stroke="none"
                ifOverflow="extendDomain"
              />
            )}
            <Line
              type="monotone"
              dataKey="N"
              stroke="#f59e0b"
              strokeWidth={2.25}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
        <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          Flat floor at small Pe: diffusion sets the rate, flow is decoration. Slope-1
          climb at large Pe: N = vC₀, diffusion is decoration. The knee is Pe ≈ 1. The curve
          sweeps v at the current D and L; the dot is the flux now.
          {pinned
            ? ' While you drive the sliders this axis holds still, so the curve and the dot move the way the flux does.'
            : ' The axes fit this preset; move any slider and the flux axis holds still from then on.'}
        </p>
      </ChartFrame>
    </div>
  );
}

/** Total flux across six decades of Pe, sweeping v at fixed D and L. */
function sweep(p: PecletParams): { Pe: number; N: number }[] {
  const out: { Pe: number; N: number }[] = [];
  for (let i = 0; i <= 72; i++) {
    const Pe = 10 ** (-2 + (6 * i) / 72); // 0.01 .. 10^4
    const v = (Pe * p.D) / p.L;
    out.push({ Pe, N: totalFlux({ ...p, v }) });
  }
  return out;
}

function fmt(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e4) return v.toExponential(1);
  return String(Number(v.toPrecision(3)));
}

function ChartFrame({
  title,
  formula,
  children,
}: {
  title: string;
  formula: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {title}
        </h3>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{formula}</span>
      </div>
      {children}
    </div>
  );
}

function tooltipStyle(dark: boolean): React.CSSProperties {
  return {
    background: dark ? '#0f172a' : '#ffffff',
    border: `1px solid ${dark ? '#1e293b' : '#e2e8f0'}`,
    borderRadius: 8,
    fontSize: 12,
    color: dark ? '#e2e8f0' : '#0f172a',
  };
}
