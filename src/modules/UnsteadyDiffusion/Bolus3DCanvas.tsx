import { useEffect, useRef } from 'react';
import { useCanvas } from '../../hooks/useCanvas';
import { D_VIS, gauss } from '../FicksLaw/FickCanvas';
import { rampWarm } from '../FourierLaw/FourierCanvas';
import type { ReleaseMode } from './UnsteadyCanvas';
import {
  FAINT,
  makePainter,
  useOrbitCam,
  useOrbitControls,
  wireBox,
  type OrbitCam,
  type Vec3,
} from '../shared/paint3d';

/**
 * The release, in the geometry it truly happens in — all three of them.
 * sigma^2 = 2 n D t, n the number of axes the release spreads into:
 *   - plane (n = 1): walkers start in a thin sheet and thicken along x
 *     only; the amber frames at x = +/- sqrt(2Dt) ride with them;
 *   - line (n = 2): walkers start along a straight track (y) and spread
 *     as a cylinder, sqrt(4Dt). Motion ALONG the track is real but changes
 *     nothing — a uniform distribution stays uniform — which is why it is a
 *     two-axis problem;
 *   - point (n = 3): the walkers wander out into a sphere, sqrt(6Dt).
 *
 * Heat cargo: the matter is ALREADY everywhere and never moves. A fixed
 * cloud of anchored molecules fills the box; a sheet, wire or spot of
 * energy is deposited at the center, and each molecule's color and jiggle
 * follow the spreading temperature field (painted from that geometry's
 * solution on the same visual clock — the on-page hint says so). Same
 * sigma surfaces, same theory, opposite cargo.
 */

const COUNT = 900;
const HEAT_COUNT = 650;

interface HMol {
  x: number;
  y: number;
  z: number;
  ox: number;
  oy: number;
  oz: number;
}

export function Bolus3DCanvas({
  cargo = 'mass',
  geom = 'point',
  releaseTick,
  running,
  dark,
  cam: camProp,
}: {
  cargo?: 'mass' | 'heat';
  /** The release geometry: plane (slab), line (cylinder), point (sphere). */
  geom?: ReleaseMode;
  releaseTick: number;
  running: boolean;
  dark: boolean;
  /** Optional shared camera for the seamless 2D-to-3D handoff. */
  cam?: OrbitCam;
}) {
  const listRef = useRef<Vec3[]>([]);
  const heatRef = useRef<HMol[]>([]);
  const tRef = useRef(0);
  const internalCam = useOrbitCam(0.55, -0.3);
  const cam = camProp ?? internalCam;

  const redrawKey = `${cargo}|${geom}|${releaseTick}|${dark}|${cam.camTick}`;

  useEffect(() => {
    listRef.current = [];
    heatRef.current = [];
    tRef.current = 0;
  }, [releaseTick, cargo, geom]);

  const canvasRef = useCanvas((ctx, frame) => {
    const { width: W, height: H } = frame;
    const pt = makePainter(ctx, W, H, cam.yawRef.current, cam.pitchRef.current, cam.zoomRef.current);
    const fit = Math.min(W, H) / 2 - 26;
    const faint = FAINT(dark);
    const dt = running ? frame.dt : 0;

    const B = 0.92 * fit; // half-box
    // Squared distance from the source: the plane x = 0, the line along y,
    // or the point at the origin.
    const dist2 = (x: number, y: number, z: number) =>
      geom === 'plane' ? x * x : geom === 'line' ? x * x + z * z : x * x + y * y + z * z;
    const nAx = geom === 'plane' ? 1 : geom === 'line' ? 2 : 3;

    if (cargo === 'heat') {
      // Anchored molecules everywhere; only the ENERGY spreads.
      let mols = heatRef.current;
      if (mols.length === 0) {
        mols = [];
        for (let i = 0; i < HEAT_COUNT; i++) {
          mols.push({
            x: (Math.random() - 0.5) * 2 * B,
            y: (Math.random() - 0.5) * 2 * B,
            z: (Math.random() - 0.5) * 2 * B,
            ox: 0, oy: 0, oz: 0,
          });
        }
        heatRef.current = mols;
      }
      if (dt > 0) tRef.current += dt;
      const tH = Math.max(tRef.current, 0.02);
      // Normalized temperature field of the release on the visual
      // clock — the field is painted from the solution here (the 2D tab's
      // lattice earns it emergently); the hint owns that.
      const s4 = 4 * D_VIS * tH;
      for (const q of mols) {
        const u = Math.exp(-dist2(q.x, q.y, q.z) / s4);
        const amp = 0.5 + 4.5 * u;
        if (dt > 0) {
          q.ox = 0.55 * q.ox + 0.45 * amp * gauss() * 0.8;
          q.oy = 0.55 * q.oy + 0.45 * amp * gauss() * 0.8;
          q.oz = 0.55 * q.oz + 0.45 * amp * gauss() * 0.8;
        }
        const css = rampWarm(u, dark);
        const m = css.match(/(\d+),(\d+),(\d+)/);
        pt.dot(
          [q.x + q.ox, q.y + q.oy, q.z + q.oz],
          fit,
          m ? `${m[1]},${m[2]},${m[3]}` : '226,232,240',
          1.2,
          0.55 + 0.6 * u,
        );
      }
    } else {
      const list = listRef.current;
      if (list.length === 0) {
        // A plane starts as a thin sheet across the box; a line, uniformly
        // along its track; a point, as a pinpoint. A reflecting walk keeps a
        // uniform direction uniform, so only the spreading axes ever change.
        const spread = (k: 0 | 1 | 2) =>
          (geom === 'plane' && k > 0) || (geom === 'line' && k === 1)
            ? (Math.random() - 0.5) * 2 * B
            : (Math.random() - 0.5) * 4;
        for (let i = 0; i < COUNT; i++) list.push([spread(0), spread(1), spread(2)]);
      }
      if (dt > 0) {
        tRef.current += dt;
        const s = Math.sqrt(2 * D_VIS * dt);
        for (const q of list) {
          q[0] += s * gauss();
          q[1] += s * gauss();
          q[2] += s * gauss();
          for (let k = 0; k < 3; k++) {
            if (q[k] < -B) q[k] = -2 * B - q[k];
            if (q[k] > B) q[k] = 2 * B - q[k];
          }
        }
      }
      for (const q of list) {
        pt.dot(q, fit, dark ? '226,232,240' : '15,23,42', 1, 0.9);
      }
    }
    const t = Math.max(tRef.current, 0.02);

    // The prediction in the geometry of the release, sigma = sqrt(2nDt).
    const sigmaTrue = Math.sqrt(2 * nAx * D_VIS * t);
    const sigma = Math.min(geom === 'plane' ? B : 1.6 * B, sigmaTrue);
    const amber = dark ? 'rgba(251,191,36,0.7)' : 'rgba(217,119,6,0.65)';
    const track = dark ? 'rgba(226,232,240,0.5)' : 'rgba(15,23,42,0.4)';
    const NC = 40;
    const ring = (at: (a: number) => Vec3, w: number) => {
      for (let j = 0; j < NC; j++) {
        pt.seg(at((j / NC) * Math.PI * 2), at(((j + 1) / NC) * Math.PI * 2), amber, w);
      }
    };
    if (geom === 'plane') {
      // Two square frames at x = +/- sigma, and the release plane between.
      for (const xx of [-sigma, sigma]) {
        const c: Vec3[] = [[xx, -B, -B], [xx, B, -B], [xx, B, B], [xx, -B, B]];
        for (let j = 0; j < 4; j++) pt.seg(c[j], c[(j + 1) % 4], amber, 1.6);
        pt.seg([xx, -B, 0], [xx, B, 0], amber, 0.8);
        pt.seg([xx, 0, -B], [xx, 0, B], amber, 0.8);
      }
      const c0: Vec3[] = [[0, -B, -B], [0, B, -B], [0, B, B], [0, -B, B]];
      for (let j = 0; j < 4; j++) pt.seg(c0[j], c0[(j + 1) % 4], track, 1);
    } else if (geom === 'line') {
      // A cylinder around the track: rings at five heights, four rulings.
      for (const yy of [-B, -B / 2, 0, B / 2, B]) {
        ring((a) => [sigma * Math.cos(a), yy, sigma * Math.sin(a)], 1.4);
      }
      for (let j = 0; j < 4; j++) {
        const a = (j / 4) * Math.PI * 2;
        pt.seg([sigma * Math.cos(a), -B, sigma * Math.sin(a)], [sigma * Math.cos(a), B, sigma * Math.sin(a)], amber, 1.2);
      }
      pt.seg([0, -B, 0], [0, B, 0], track, 1.5);
    } else {
      // Three great circles of the sigma sphere.
      ring((a) => [sigma * Math.cos(a), sigma * Math.sin(a), 0], 1.5);
      ring((a) => [sigma * Math.cos(a), 0, sigma * Math.sin(a)], 1.5);
      ring((a) => [0, sigma * Math.cos(a), sigma * Math.sin(a)], 1.5);
    }
    wireBox(pt, -B, -B, -B, B, B, B, faint);
    pt.flush();

    pt.chip(
      geom === 'plane' ? [sigma, B + 14, 0] : geom === 'line' ? [sigma + 18, B * 0.6, 0] : [0, sigma + 16, 0],
      geom === 'plane'
        ? 'amber frames: x = ±√(2Dt) — one axis'
        : geom === 'line'
          ? 'amber cylinder: σ = √(4Dt) — two axes, around the track'
          : 'amber sphere: σ = √(6Dt) — three axes',
      dark,
    );
    // Walls: judged per axis, sqrt(2Dt), against the same 0.635 B for all.
    const walls = Math.sqrt(2 * D_VIS * t) > 0.635 * B;
    const shape = geom === 'plane' ? 'a slab' : geom === 'line' ? 'a cylinder' : 'a sphere';
    pt.hint(
      dark,
      cargo === 'heat'
        ? `t = ${t.toFixed(1)} s · the molecules never move — glow painted from the ${geom} solution`
        : walls
          ? `t = ${t.toFixed(1)} s · the cloud is feeling the walls — the open-medium σ no longer applies`
          : `t = ${t.toFixed(1)} s (visual clock) · a ${geom} release spreads as ${shape}`,
    );
  }, { running, redrawKey });

  useOrbitControls(canvasRef, cam, running);

  return (
    <canvas
      role="img"
      ref={canvasRef}
      className="block h-[300px] w-full rounded-lg bg-slate-50 dark:bg-slate-950 sm:h-[340px]"
      aria-label={
        cargo === 'heat'
          ? `A fixed 3D cloud of molecules with a ${geom} pulse of energy spreading through it, tracked by the predicted spread`
          : geom === 'plane'
            ? 'A planar release of particles thickening along one axis in 3D, tracked by the predicted sigma planes'
            : geom === 'line'
              ? 'A line release of particles spreading outward from a straight track as a cylinder, tracked by the predicted sigma cylinder'
              : 'A point release of particles spreading spherically in 3D, tracked by the predicted sigma sphere'
      }
    />
  );
}
