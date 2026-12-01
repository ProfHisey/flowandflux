import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  profile,
  profileN,
  releaseDims,
  releaseStrength,
  sigmaN,
  type UnsteadyParams,
} from '../../lib/unsteady';
import { molPerCm3TomM } from '../../lib/fick';
import { niceAxis, sci, tick } from '../../lib/format';
import type { BolusCargo, ReleaseMode } from './UnsteadyCanvas';

/**
 * C(x, t) — or C(r, t) for a line or point release — with its own past as
 * ghosts; then the three geometries side by side, because the comparison
 * IS the lesson: the spread sigma = sqrt(2nDt) (widths in the ratio
 * 1 : sqrt2 : sqrt3) and the peak dilution, t^{-n/2} (slopes -1/2, -1,
 * -3/2 on log-log). The selected geometry is drawn bold.
 */

/** One color per geometry, shared by both comparison charts and their key. */
const GEOM_COLOR: Record<ReleaseMode, string> = {
  plane: '#0ea5e9',
  line: '#a78bfa',
  point: '#34d399',
};
const GEOMS: ReleaseMode[] = ['plane', 'line', 'point'];
const SIGMA_LABEL: Record<ReleaseMode, string> = {
  plane: 'plane √(2Dt)',
  line: 'line √(4Dt)',
  point: 'point √(6Dt)',
};
const PEAK_LABEL: Record<ReleaseMode, string> = {
  plane: 'plane t^(−1/2)',
  line: 'line t^(−1)',
  point: 'point t^(−3/2)',
};

export function UnsteadyChart({
  params,
  mode,
  cargo = 'mass',
  dark,
}: {
  params: UnsteadyParams;
  mode: ReleaseMode;
  /** Heat cargo shows the same curves as a temperature excess θ in
   *  arbitrary units (the deposited energy is not a slider). */
  cargo?: BolusCargo;
  dark: boolean;
}) {
  const data = useMemo(
    () =>
      mode === 'plane'
        ? profile(params, 140).map((d) => ({
            x: d.x,
            C: molPerCm3TomM(d.C),
            Chalf: molPerCm3TomM(d.Chalf),
            Cquarter: molPerCm3TomM(d.Cquarter),
          }))
        : profileN(releaseDims(mode), releaseStrength(params, mode), params.D, params.t, 140).map(
            (d) => ({
              x: d.r,
              C: molPerCm3TomM(d.C),
              Chalf: molPerCm3TomM(d.Chalf),
              Cquarter: molPerCm3TomM(d.Cquarter),
            }),
          ),
    [params, mode],
  );

  // All three spreads on one time axis, 0 .. 2t.
  const sigmaData = useMemo(() => {
    const out: { tp: number; plane: number; line: number; point: number }[] = [];
    for (let i = 0; i <= 60; i++) {
      const tp = (2 * params.t * i) / 60;
      out.push({
        tp,
        plane: sigmaN(1, params.D, tp),
        line: sigmaN(2, params.D, tp),
        point: sigmaN(3, params.D, tp),
      });
    }
    return out;
  }, [params]);

  // Peak dilution, each normalized to 1 at the current t, over t/10 .. 10t:
  // C(0, tau) / C(0, t) = (tau/t)^{-n/2}. The amount and geometry factors
  // cancel, so all three share one axis and only the exponent differs.
  const peakData = useMemo(() => {
    const out: { tp: number; plane: number; line: number; point: number }[] = [];
    for (let i = 0; i <= 60; i++) {
      const f = Math.pow(10, -1 + (2 * i) / 60);
      out.push({
        tp: params.t * f,
        plane: Math.pow(f, -0.5),
        line: Math.pow(f, -1),
        point: Math.pow(f, -1.5),
      });
    }
    return out;
  }, [params.t]);

  const cAxis = useMemo(
    () => niceAxis(Math.max(1e-12, ...data.map((d) => d.Cquarter))),
    [data],
  );
  const sAxis = useMemo(
    () => niceAxis(Math.max(1e-12, sigmaN(3, params.D, 2 * params.t))),
    [params],
  );

  const grid = dark ? '#1e293b' : '#e2e8f0';
  const axis = dark ? '#64748b' : '#94a3b8';
  const sym = mode === 'plane' ? 'x' : 'r';

  const geomLine = (g: ReleaseMode) => (
    <Line
      key={g}
      type="monotone"
      dataKey={g}
      stroke={GEOM_COLOR[g]}
      strokeWidth={g === mode ? 2.5 : 1.25}
      strokeOpacity={g === mode ? 1 : 0.55}
      strokeDasharray={g === mode ? undefined : '5 3'}
      dot={false}
      isAnimationActive={false}
    />
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <ChartFrame
          title={cargo === 'heat' ? 'Temperature excess, with its past' : 'Concentration, with its past'}
          formula={`${cargo === 'heat' ? 'θ' : 'C'}(${sym}, t)`}
        >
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
                label={{
                  value: mode === 'plane' ? 'x (cm)' : mode === 'line' ? 'r from the line (cm)' : 'r from the point (cm)',
                  position: 'insideBottom', offset: -12, fontSize: 11, fill: axis,
                }}
              />
              <YAxis
                domain={[0, cAxis.max]}
                ticks={cAxis.ticks}
                tickFormatter={tick}
                stroke={axis}
                tick={{ fontSize: 11 }}
                width={50}
                label={{ value: cargo === 'heat' ? 'θ (arb.)' : 'mM', angle: -90, position: 'insideLeft', fontSize: 11, fill: axis }}
              />
              <Tooltip
                contentStyle={tooltipStyle(dark)}
                formatter={((v: unknown, name: unknown) => [
                  cargo === 'heat' ? `${sci(Number(v))} (arb.)` : `${sci(Number(v))} mM`,
                  name === 'C' ? 'now' : name === 'Chalf' ? 'at t/2' : 'at t/4',
                ]) as never}
                labelFormatter={((v: unknown) => `${sym} = ${sci(Number(v))} cm`) as never}
              />
              <ReferenceLine x={0} stroke={axis} strokeDasharray="2 2" />
              <Line type="monotone" dataKey="Cquarter" stroke={dark ? '#334155' : '#cbd5e1'} strokeWidth={1.5} dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="Chalf" stroke={dark ? '#475569' : '#94a3b8'} strokeWidth={1.5} dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="C" stroke={GEOM_COLOR[mode]} strokeWidth={2.25} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartFrame>

        <ChartFrame title="Spread vs time" formula="σ = √(2nDt)">
          <ResponsiveContainer width="100%" height={190}>
            <LineChart data={sigmaData} margin={{ top: 6, right: 10, bottom: 20, left: 4 }}>
              <CartesianGrid stroke={grid} strokeDasharray="3 3" />
              <XAxis
                dataKey="tp"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickFormatter={tick}
                stroke={axis}
                tick={{ fontSize: 11 }}
                label={{ value: 't (s)', position: 'insideBottom', offset: -12, fontSize: 11, fill: axis }}
              />
              <YAxis
                domain={[0, sAxis.max]}
                ticks={sAxis.ticks}
                tickFormatter={tick}
                stroke={axis}
                tick={{ fontSize: 11 }}
                width={50}
                label={{ value: 'cm', angle: -90, position: 'insideLeft', fontSize: 11, fill: axis }}
              />
              <Tooltip
                contentStyle={tooltipStyle(dark)}
                formatter={((v: unknown, name: unknown) => [`${sci(Number(v))} cm`, SIGMA_LABEL[name as ReleaseMode]]) as never}
                labelFormatter={((v: unknown) => `t = ${sci(Number(v))} s`) as never}
              />
              <ReferenceLine x={params.t} stroke={dark ? '#fbbf24' : '#d97706'} strokeDasharray="4 3" />
              {GEOMS.map(geomLine)}
            </LineChart>
          </ResponsiveContainer>
          <GeomKey mode={mode} labels={SIGMA_LABEL} />
        </ChartFrame>
      </div>

      <ChartFrame title="How fast the peak dilutes" formula="C(0, t) ∝ t^(−n/2), each scaled to 1 at the current t">
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={peakData} margin={{ top: 6, right: 10, bottom: 20, left: 4 }}>
            <CartesianGrid stroke={grid} strokeDasharray="3 3" />
            <XAxis
              dataKey="tp"
              type="number"
              scale="log"
              domain={[params.t / 10, params.t * 10]}
              ticks={[params.t / 10, params.t, params.t * 10]}
              tickFormatter={tick}
              stroke={axis}
              tick={{ fontSize: 11 }}
              label={{ value: 't (s), log scale', position: 'insideBottom', offset: -12, fontSize: 11, fill: axis }}
            />
            <YAxis
              scale="log"
              domain={[1e-2, 1e2]}
              ticks={[1e-2, 0.1, 1, 10, 100]}
              tickFormatter={tick}
              allowDataOverflow
              stroke={axis}
              tick={{ fontSize: 11 }}
              width={50}
              label={{ value: 'C(0,t) / now', angle: -90, position: 'insideLeft', fontSize: 11, fill: axis }}
            />
            <Tooltip
              contentStyle={tooltipStyle(dark)}
              formatter={((v: unknown, name: unknown) => [`× ${sci(Number(v))}`, PEAK_LABEL[name as ReleaseMode]]) as never}
              labelFormatter={((v: unknown) => `t = ${sci(Number(v))} s`) as never}
            />
            <ReferenceLine x={params.t} stroke={dark ? '#fbbf24' : '#d97706'} strokeDasharray="4 3" />
            <ReferenceLine y={1} stroke={axis} strokeDasharray="2 2" />
            {GEOMS.map(geomLine)}
          </LineChart>
        </ResponsiveContainer>
        <GeomKey mode={mode} labels={PEAK_LABEL} />
        <p className="mt-1 text-xs leading-snug text-slate-500 dark:text-slate-400">
          Wait ten times longer and the plane's peak falls about 3×, the line's 10×, the
          point's about 32×. Same Gaussian per axis; every extra axis the release can spread
          into adds another factor of √t to the dilution.
        </p>
      </ChartFrame>
    </div>
  );
}

function GeomKey({ mode, labels }: { mode: ReleaseMode; labels: Record<ReleaseMode, string> }) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
      {GEOMS.map((g) => (
        <span key={g} className={'inline-flex items-center gap-1.5 ' + (g === mode ? 'font-semibold text-slate-700 dark:text-slate-200' : '')}>
          <span
            className="inline-block h-0.5 w-4 rounded"
            style={{ background: GEOM_COLOR[g], opacity: g === mode ? 1 : 0.6 }}
          />
          {labels[g]}
        </span>
      ))}
    </div>
  );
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
      <div className="mb-1 flex flex-wrap items-baseline gap-x-2">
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
