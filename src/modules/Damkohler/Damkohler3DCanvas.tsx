import { useRef } from 'react';
import { useCanvas } from '../../hooks/useCanvas';
import {
  expectedRate, filmProfile, reactStep, seedSteady, substeps, slabProfile, SKIN, thiele,
  timeLapse, visualDa, type ReactionBox, type ReactionSite, type Walker,
} from '../../lib/damkohler';
import { gauss, rampColor } from '../FicksLaw/FickCanvas';
import {
  FAINT, makePainter, useOrbitCam, useOrbitControls, wireBox, type OrbitCam,
} from '../shared/paint3d';

/**
 * The same reaction as a block you can turn over: walkers diffuse in from the
 * bathed face in three dimensions and react by the same rule as the 2D tab
 * (lib/damkohler reactStep), with reactions left as red marks. The floor and
 * back face carry the analytic profile. No readouts here, by house rule: the
 * 2D tab carries the numbers.
 */

const VIS_D = 600;
const MAX_MARKS = 260;

export function Damkohler3DCanvas({
  site,
  Da,
  running,
  dark,
  cam: camProp,
}: {
  site: ReactionSite;
  Da: number;
  running: boolean;
  dark: boolean;
  cam?: OrbitCam;
}) {
  const walkersRef = useRef<Walker[]>([]);
  const marksRef = useRef<Walker[]>([]);
  const keyRef = useRef('');
  const internalCam = useOrbitCam(0.55, -0.32);
  const cam = camProp ?? internalCam;

  const DaV = visualDa(site, Da);
  const redrawKey = `${site}|${DaV}|${dark}|${cam.camTick}`;

  const canvasRef = useCanvas((ctx, frame) => {
    const { width: W, height: H } = frame;
    const pt = makePainter(ctx, W, H, cam.yawRef.current, cam.pitchRef.current, cam.zoomRef.current);
    const fit = Math.min(W, H) / 2 - 26;
    const u = fit / 0.96;
    const BW = 1.5 * u;
    const BH = 0.7 * u;
    const BD = 0.7 * u;
    const half = BW / 2;
    const bath = 0.12 * u;
    // Walker density scaled so the block holds ~900 at the bath value.
    const density = 900 / (BW * BH * BD);
    const box: ReactionBox = {
      site, D: VIS_D, Da: DaV,
      x0: -half, x1: half, y0: -BH / 2, y1: BH / 2, z0: -BD / 2, z1: BD / 2,
      bath, density,
    };
    const phi = thiele(DaV);
    const prof = (xi: number) => (site === 'bulk' ? slabProfile(phi, xi) : filmProfile(DaV, xi));

    const key = `${site}|${DaV}|${Math.round(BW)}`;
    if (key !== keyRef.current) {
      keyRef.current = key;
      walkersRef.current = seedSteady(box, Math.random);
      marksRef.current = [];
    }

    if (running && frame.dt > 0) {
      const laps = timeLapse(expectedRate(box));
      const nBase = Math.max(1, Math.ceil(frame.dt / (1 / 60)));
      const h0 = frame.dt / nBase;
      const sub = substeps(box, h0);
      for (let lap = 0; lap < laps; lap++) {
        for (let i = 0; i < nBase * sub; i++) {
          const r = reactStep(walkersRef.current, box, h0 / sub, Math.random, gauss);
          walkersRef.current = r.walkers;
          for (const q of r.reacted) marksRef.current.push({ ...q });
        }
      }
      if (marksRef.current.length > MAX_MARKS) marksRef.current.splice(0, marksRef.current.length - MAX_MARKS);
    }

    // Floor and back face tinted by the analytic profile.
    const NS = 26;
    const sw = BW / NS;
    for (let i = 0; i < NS; i++) {
      const xa = -half + i * sw;
      const col = rampColor(prof((i + 0.5) / NS) * 0.85, dark, 0.3);
      pt.quad([[xa, -BH / 2, -BD / 2], [xa + sw, -BH / 2, -BD / 2], [xa + sw, -BH / 2, BD / 2], [xa, -BH / 2, BD / 2]], col);
      pt.quad([[xa, -BH / 2, BD / 2], [xa + sw, -BH / 2, BD / 2], [xa + sw, BH / 2, BD / 2], [xa, BH / 2, BD / 2]], col);
    }
    // The far face: sealed (gray) or reactive (red).
    const rose = dark ? '251,113,133' : '225,29,72';
    pt.quad(
      [[half, -BH / 2, -BD / 2], [half, BH / 2, -BD / 2], [half, BH / 2, BD / 2], [half, -BH / 2, BD / 2]],
      site === 'bulk' ? (dark ? 'rgba(100,116,139,0.35)' : 'rgba(148,163,184,0.35)') : `rgba(${rose},0.22)`,
    );
    // The bathed face.
    pt.quad(
      [[-half, -BH / 2, -BD / 2], [-half, BH / 2, -BD / 2], [-half, BH / 2, BD / 2], [-half, -BH / 2, BD / 2]],
      rampColor(0.85, dark, 0.22),
    );

    const marks = marksRef.current;
    for (let i = 0; i < marks.length; i++) {
      pt.dot([marks[i].x, marks[i].y, marks[i].z], fit, rose, 1.25, 0.25 + 0.75 * ((i + 1) / marks.length));
    }
    for (const q of walkersRef.current) {
      if (q.x < -half) continue;
      pt.dot([q.x, q.y, q.z], fit, dark ? '226,232,240' : '15,23,42', 0.9, 0.8);
    }
    if (site === 'surface') {
      // Mark the reactive skin's inner edge.
      const xs = half - SKIN;
      pt.seg([xs, -BH / 2, -BD / 2], [xs, -BH / 2, BD / 2], `rgba(${rose},0.5)`, 1);
    }

    wireBox(pt, -half, -BH / 2, -BD / 2, half, BH / 2, BD / 2, FAINT(dark));
    pt.flush();
    pt.chip([-half, BH / 2, 0], 'stirred bath', dark);
    pt.chip([half, BH / 2, 0], site === 'bulk' ? 'sealed face' : 'reactive wall', dark);
    pt.hint(dark, DaV !== Da ? `visual Da pinned at ${fmt(DaV)}` : `visual Da = physical Da = ${fmt(Da)}`);
  }, { running, redrawKey });

  useOrbitControls(canvasRef, cam, running);

  return (
    <canvas
      role="img"
      ref={canvasRef}
      className="block h-[300px] w-full rounded-lg bg-slate-50 dark:bg-slate-950 sm:h-[340px]"
      aria-label="A 3D block of walkers diffusing in from a stirred bath and reacting, with the reaction sites marked in red; drag to rotate"
    />
  );
}

function fmt(v: number): string {
  return String(Number(v.toPrecision(3)));
}
