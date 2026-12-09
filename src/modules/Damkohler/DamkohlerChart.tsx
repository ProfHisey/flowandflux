import { useMemo } from 'react';
import {
  CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { effectiveness, filmShare, thiele, wallValue, type ReactionSite } from '../../lib/damkohler';
import { sci, tick } from '../../lib/format';

/**
 * Bulk: the effectiveness factor across five decades of Da, with its two
 * asymptotes (eta = 1, the whole slab working, and eta = 1/sqrt(Da), only the
 * outer delta working). Surface: the wall value 1/(1 + Da) and the film's
 * share of the drop, which cross at Da = 1. The current setting is a vertical
 * line; the value counted from the walkers is a dot on it.
 */
export function DamkohlerChart({
  site, Da, measured, dark,
}: {
  site: ReactionSite;
  Da: number;
  /** Counted from the animation: eta (bulk) or the film share (surface). */
  measured?: number;
  dark: boolean;
}) {
  const data = useMemo(() => {
    const out: { Da: number; a: number; b: number; c?: number }[] = [];
    for (let i = 0; i <= 100; i++) {
      const d = 10 ** (-2 + (5 * i) / 100);
      if (site === 'bulk') {
        const e = effectiveness(thiele(d));
        out.push({ Da: d, a: e, b: Math.min(1, 1 / Math.sqrt(d)), c: 1 });
      } else {
        out.push({ Da: d, a: wallValue(d), b: filmShare(d) });
      }
    }
    return out;
  }, [site]);

  const grid = dark ? '#1e293b' : '#e2e8f0';
  const axis = dark ? '#64748b' : '#94a3b8';
  const xNow = Math.min(1e3, Math.max(1e-2, Da));
  const yNow = site === 'bulk' ? effectiveness(thiele(Da)) : wallValue(Da);
  const meas = measured !== undefined && Number.isFinite(measured)
    ? Math.min(1, Math.max(site === 'bulk' ? 0.01 : 0, measured))
    : undefined;

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {site === 'bulk' ? 'How much of the slab is working' : 'Where the drop is spent'}
        </h3>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
          {site === 'bulk' ? 'η(Da), log–log' : 'C(L)/C₀ and the film share, against Da'}
        </span>
      </div>
      <ResponsiveContainer width="100%" height={210}>
        <LineChart data={data} margin={{ top: 6, right: 12, bottom: 20, left: 4 }}>
          <CartesianGrid stroke={grid} strokeDasharray="3 3" />
          <XAxis
            dataKey="Da" type="number" scale="log" domain={[1e-2, 1e3]} ticks={[1e-2, 1e-1, 1, 10, 100, 1e3]}
            tickFormatter={tick} stroke={axis} tick={{ fontSize: 11 }}
            label={{ value: 'Da', position: 'insideBottom', offset: -12, fontSize: 11, fill: axis }}
          />
          {site === 'bulk' ? (
            <YAxis
              type="number" scale="log" domain={[0.02, 1.2]} ticks={[0.03, 0.1, 0.3, 1]}
              tickFormatter={tick} stroke={axis} tick={{ fontSize: 11 }} width={44}
              label={{ value: 'η', angle: -90, position: 'insideLeft', fontSize: 12, fill: axis }}
            />
          ) : (
            <YAxis
              type="number" domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]}
              tickFormatter={tick} stroke={axis} tick={{ fontSize: 11 }} width={44}
            />
          )}
          <Tooltip
            contentStyle={{
              background: dark ? '#0f172a' : '#ffffff',
              border: `1px solid ${dark ? '#1e293b' : '#e2e8f0'}`,
              borderRadius: 8, fontSize: 12, color: dark ? '#e2e8f0' : '#0f172a',
            }}
            formatter={((v: unknown, name: unknown) => [
              sci(Number(v)),
              site === 'bulk'
                ? name === 'a' ? 'η' : name === 'b' ? 'η = 1/√Da (thick)' : 'η = 1 (thin)'
                : name === 'a' ? 'C(L)/C₀ at the wall' : 'share across the film',
            ]) as never}
            labelFormatter={((v: unknown) => `Da = ${sci(Number(v))}`) as never}
          />
          {site === 'bulk' && (
            <>
              <Line type="monotone" dataKey="b" stroke={axis} strokeDasharray="5 4" strokeWidth={1.3} dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="c" stroke={axis} strokeDasharray="5 4" strokeWidth={1.3} dot={false} isAnimationActive={false} />
            </>
          )}
          {site === 'surface' && (
            <Line type="monotone" dataKey="b" stroke={dark ? '#fb7185' : '#e11d48'} strokeWidth={1.8} dot={false} isAnimationActive={false} />
          )}
          <Line type="monotone" dataKey="a" stroke="#0ea5e9" strokeWidth={2.4} dot={false} isAnimationActive={false} />
          <ReferenceLine x={xNow} stroke={dark ? '#38bdf8' : '#0284c7'} strokeDasharray="4 3" />
          <ReferenceDot x={xNow} y={Math.max(site === 'bulk' ? 0.02 : 0, yNow)} r={4.5} fill="#0ea5e9" stroke="none" />
          {meas !== undefined && (
            <ReferenceDot x={xNow} y={meas} r={7} fill="none" stroke={dark ? '#fbbf24' : '#d97706'} strokeWidth={2} />
          )}
        </LineChart>
      </ResponsiveContainer>
      <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
        {site === 'bulk'
          ? 'Dashed: η = 1 when the whole slab reacts at the surface value, and η = 1/√Da = δ/L when only the outer δ does. The ring is η counted from the walkers.'
          : 'Blue: the wall concentration, 1/(1 + Da). Red: the share of the drop spent crossing the film, Da/(1 + Da), which is also the rate as a share of the diffusion-limited DC₀/L. They cross at Da = 1. The ring is that share, counted from the walkers.'}
      </p>
    </div>
  );
}
