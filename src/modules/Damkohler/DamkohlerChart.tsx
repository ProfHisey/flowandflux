import { useMemo } from 'react';
import {
  CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  effectiveness, filmShare, solveMM, thiele, wallValue, zeroEffectiveness,
  type RateLaw, type ReactionSite,
} from '../../lib/damkohler';
import { sci, tick } from '../../lib/format';

/**
 * Bulk: the effectiveness factor across five decades of the headline Da
 * (t_diff/t_rxn), for the chosen rate law.
 *  - First order, with its two asymptotes: eta = 1 (the whole slab working)
 *    and eta = 1/sqrt(Da) (only the outer delta working).
 *  - Zero order, eta = 1 up to Da0 = 2, then sqrt(2/Da0) once a dead zone
 *    forms; first order dashed beside it for comparison.
 *  - Michaelis-Menten at the current C_s/Km, between its two limits (first
 *    order for C_s << Km, zero order for C_s >> Km), both dashed.
 * Surface: the wall value 1/(1 + Da) and the film's share of the drop, which
 * cross at Da = 1. The current setting is a vertical line and a dot; the
 * value counted from the walkers is a ring on it.
 */
export function DamkohlerChart({
  site, law = 'first', Da, beta = 0, etaNow, measured, dark,
}: {
  site: ReactionSite;
  law?: RateLaw;
  /** The headline Da, t_diff/t_rxn. */
  Da: number;
  /** C_s/Km (MM only). */
  beta?: number;
  /** The physical eta (bulk) at this setting, for the dot. */
  etaNow?: number;
  /** Counted from the animation: eta (bulk) or the film share (surface). */
  measured?: number;
  dark: boolean;
}) {
  const betaKey = Number(beta.toPrecision(3));
  const data = useMemo(() => {
    const out: { Da: number; a: number; b?: number; c?: number }[] = [];
    const n = law === 'mm' ? 60 : 100;
    for (let i = 0; i <= n; i++) {
      const d = 10 ** (-2 + (5 * i) / n);
      const first = effectiveness(thiele(d));
      if (site === 'surface') out.push({ Da: d, a: wallValue(d), b: filmShare(d) });
      else if (law === 'zero') out.push({ Da: d, a: zeroEffectiveness(d), b: first });
      else if (law === 'mm') out.push({ Da: d, a: solveMM(d * (1 + betaKey), betaKey, 400).eta, b: first, c: zeroEffectiveness(d) });
      else out.push({ Da: d, a: first, b: Math.min(1, 1 / Math.sqrt(d)), c: 1 });
    }
    return out;
  }, [site, law, betaKey]);

  const grid = dark ? '#1e293b' : '#e2e8f0';
  const axis = dark ? '#64748b' : '#94a3b8';
  const rose = dark ? '#fb7185' : '#e11d48';
  const xNow = Math.min(1e3, Math.max(1e-2, Da));
  const yNow = site === 'bulk' ? (etaNow ?? effectiveness(thiele(Da))) : wallValue(Da);
  const meas = measured !== undefined && Number.isFinite(measured)
    ? Math.min(1, Math.max(site === 'bulk' ? 0.02 : 0, measured))
    : undefined;

  const names: Record<string, string> = site === 'surface'
    ? { a: 'C(L)/C₀ at the wall', b: 'share across the film' }
    : law === 'zero'
      ? { a: 'η, zero order', b: 'η, first order at the same Da' }
      : law === 'mm'
        ? { a: 'η, Michaelis–Menten', b: 'η, first order (C_s ≪ K_m)', c: 'η, zero order (C_s ≫ K_m)' }
        : { a: 'η', b: 'η = 1/√Da (thick)', c: 'η = 1 (thin)' };

  const caption = site === 'surface'
    ? 'Blue: the wall concentration, 1/(1 + Da). Red: the share of the drop spent crossing the film, Da/(1 + Da), which is also the rate as a share of the diffusion-limited DC₀/L. They cross at Da = 1. The ring is that share, counted from the walkers.'
    : law === 'zero'
      ? 'Blue: zero order. The whole slab works until Da₀ = 2, where the reactant first fails to reach the sealed face; past it η = √(2/Da₀), the fraction still reacting. Dashed: first order at the same Da, for comparison. The ring is η counted from the walkers.'
      : law === 'mm'
        ? 'Blue: Michaelis–Menten at the current C_s/K_m. Dashed: its two limits, first order (C_s ≪ K_m) and zero order (C_s ≫ K_m). Raise C_s and the curve moves from one to the other. The ring is η counted from the walkers.'
        : 'Dashed: η = 1 when the whole slab reacts at the surface value, and η = 1/√Da = δ/L when only the outer δ does. The ring is η counted from the walkers.';

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {site === 'bulk' ? 'How much of the slab is working' : 'Where the drop is spent'}
        </h3>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
          {site === 'bulk' ? 'η against Da = t_diff/t_rxn, log–log' : 'C(L)/C₀ and the film share, against Da'}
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
            formatter={((v: unknown, name: unknown) => [sci(Number(v)), names[String(name)] ?? String(name)]) as never}
            labelFormatter={((v: unknown) => `Da = ${sci(Number(v))}`) as never}
          />
          {site === 'surface' && (
            <Line type="monotone" dataKey="b" stroke={rose} strokeWidth={1.8} dot={false} isAnimationActive={false} />
          )}
          {site === 'bulk' && (
            <Line type="monotone" dataKey="b" stroke={axis} strokeDasharray="5 4" strokeWidth={1.3} dot={false} isAnimationActive={false} />
          )}
          {site === 'bulk' && law !== 'zero' && (
            <Line type="monotone" dataKey="c" stroke={axis} strokeDasharray={law === 'mm' ? '2 3' : '5 4'} strokeWidth={1.3} dot={false} isAnimationActive={false} />
          )}
          {site === 'bulk' && law === 'zero' && (
            <ReferenceLine x={2} stroke={axis} strokeDasharray="2 3" label={{ value: 'dead zone forms', position: 'top', fontSize: 10, fill: axis }} />
          )}
          <Line type="monotone" dataKey="a" stroke="#0ea5e9" strokeWidth={2.4} dot={false} isAnimationActive={false} />
          <ReferenceLine x={xNow} stroke={dark ? '#38bdf8' : '#0284c7'} strokeDasharray="4 3" />
          <ReferenceDot x={xNow} y={Math.max(site === 'bulk' ? 0.02 : 0, yNow)} r={4.5} fill="#0ea5e9" stroke="none" />
          {meas !== undefined && (
            <ReferenceDot x={xNow} y={meas} r={7} fill="none" stroke={dark ? '#fbbf24' : '#d97706'} strokeWidth={2} />
          )}
        </LineChart>
      </ResponsiveContainer>
      <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">{caption}</p>
    </div>
  );
}
