/* Physics regression checks. Run: npx tsx scripts/verify.ts */
import {
  areaAt, concentration, domain, flux, holdup, mMToMolPerCm3,
  resistance, transferRate, stokesEinstein, stokesEinsteinRadius,
  type FickParams,
} from '../src/lib/fick';
import {
  areaAt as areaAtF, domain as domainF, gradient as gradientF,
  heatFlux, heatRate, resistance as resistanceF, temperature,
  thermalDiffusivity, type FourierParams,
} from '../src/lib/fourier';
import {
  dragForce, kinematicViscosity, poiseToPaS, profile as newtonProfile,
  shearRate, shearStress, velocity, type NewtonParams,
} from '../src/lib/newton';
import {
  concentration as unsteadyC, concentrationLine, concentrationN, concentrationPoint,
  diffusionTime, diffusionTimeN, peak as unsteadyPeak, peakLine, peakPoint, profileN,
  releaseDims, releaseStrength, sigma as unsteadySigma, sigmaLine, sigmaN, sigmaPoint,
  type UnsteadyParams,
} from '../src/lib/unsteady';
import { PRESETS as bolusPresets } from '../src/modules/UnsteadyDiffusion/presets';
import {
  biot, halfLife, heatRate as coolQ, massFlux, tau,
  temperature as coolT, totalEnergy, type CoolingParams,
} from '../src/lib/cooling';
import {
  budget, dominant, elements, heatRate as wallQ, nodeTemps,
  totalResistance, uValue, type WallParams,
} from '../src/lib/network';
import {
  alphaOf, biotOf, centerTemp, coefC1, contactTemp, effusivity, erf,
  fourierOf, penetrationDepth, semiInfFlux, semiInfT, tempAt,
  transientRegime, zeta1,
  type ContactBody, type HeislerParams, type SemiInfParams,
} from '../src/lib/transient';
import {
  area, drivingGradient, flowRate, hydraulicResistance, reynolds,
  screenSpeedFactor, screenSpeedPinned, shear, vAvg, velocity as pvel, vMax, wallShear,
  type PoiseuilleParams,
} from '../src/lib/poiseuille';
import {
  dragCoefficient, dragForce as stokesDrag, mass as stokesMass, netWeight,
  particleReynolds, settlingTime, terminalVelocity, timeConstant,
  velocityAt, type StokesParams,
} from '../src/lib/stokes';
import {
  concentration as pecC, convectionTime, diffusionTime as pecTdiff,
  peclet, theta, totalFlux, type PecletParams,
} from '../src/lib/peclet';
import {
  crossoverTime, density, driftToSpread, meanPosition, normalCdf,
  priceToWalk, probabilityAhead, sharpeAtHorizon, spread, stepWalker, walkToPrice,
} from '../src/lib/walker';
import {
  bareHeat, finEffectiveness, finHeat, finML, finTemp, type FinParams,
} from '../src/lib/fin';
import {
  FLUIDS, hOf, hmOf, nusselt, nusseltOf, prandtl, reynolds as corrRe,
  schmidt, sherwood, type CorrParams,
} from '../src/lib/correlations';
import {
  aliveFraction, axialPeclet, deathOnset, extraction, flowQ, minC,
  supplyC, tissueC, tissueDrop, type PerfusionParams,
} from '../src/lib/perfusion';
import {
  N2, collisionRate, dragCoefficient as zetaStokes, einsteinD, flightInDiameters,
  gasDiffusivity, meanFreePath, meanFreePath2D, meanSpeed, ouCoefficients, stepRatio,
  stepRegime,
} from '../src/lib/kinetics';
import {
  biot as genBiot, fluxAt, generatedPerArea, insideDropFraction, shapeExponent, slopeAt,
  solveJump, solveProfile, valueAt, type ProfileParams,
} from '../src/lib/bcprofile';
import {
  erfAcc, erfcAcc, erfcx, filmFluxPerUnit, heldAmountPerUnit, heldFluxPerUnit,
  heldHeatEnergy, heldHeatFlux, penetration, surfaceFilm, thetaFilm, thetaHeld,
} from '../src/lib/semiinf';
import {
  DA_VIS, damkohlerBulk, damkohlerSurface, effectiveness, expectedRate, filmProfile, filmShare,
  fullCount, penetrationDepth as daDelta, reactStep, sealedFace, seedSteady, substeps, slabFluxPerCs,
  slabProfile, surfaceFluxPerC0, thiele, timeLapse, visualDa, wallValue, type ReactionBox,
  bulkProfileFn, damkohlerMM, damkohlerZero, fullRate, makeField, mmProfile, solveMM,
  zeroEffectiveness, zeroFront, zeroProfile, zeroSealedFace,
} from '../src/lib/damkohler';
import { DA_PRESETS } from '../src/modules/Damkohler/presets';
import {
  areaAvgT, areaAvgTNumeric, mixingCupT, mixingCupTNumeric, tempAt as mcTempAt,
  velocityAt as mcVelocityAt, type MixingCupParams,
} from '../src/lib/mixingcup';
import {
  dollarWeightedRate, fluxWeightedY, inBox, ouStep, profileVelocity, reynoldsCovariance,
  steadyOutlet, stepParcels, timeWeightedRate, type Box as RttBox, type Parcel as RttParcel,
  type Source as RttSource,
} from '../src/lib/rtt';
import { bucket, eventPath } from '../src/lib/analytics';

let failures = 0;
/** Relative comparison. For a target of exactly zero the tolerance is
 *  absolute (there is no scale to be relative to). No Math.max(1, ...)
 *  floor: with it, every check against a value << 1 silently became an
 *  absolute comparison and could not catch the value being wrong by orders
 *  of magnitude — the audit of Aug 2026 found the flux checks vacuous. */
const close = (a: number, b: number, tol = 1e-6) => {
  if (b === 0) return Math.abs(a) <= tol;
  return Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b));
};

function check(name: string, ok: boolean, detail = '') {
  if (ok) console.log(`  PASS  ${name}`);
  else { failures++; console.log(`  FAIL  ${name}  ${detail}`); }
}

// --- 1. Transdermal drug delivery, worked by hand --------------------------
// D = 1e-8 cm^2/s, C_s = 7 mM = 7e-6 mol/cm^3, L = 100 um = 0.01 cm, A = 1 cm^2
// j = D dC/L = 1e-8 * 7e-6 / 0.01 = 7e-12 mol/cm^2/s
// holdup = average C * volume = 3.5e-6 * 0.01 = 3.5e-8 mol
const skin: FickParams = {
  geometry: 'slab', D: 1e-8, C1: mMToMolPerCm3(7), C2: 0,
  L: 0.01, A: 1, r1: 0.005, r2: 0.05,
};
console.log('Transdermal patch — drug through the epidermis');
check('flux = 7e-12 mol/cm^2/s', close(flux(skin, 0), 7e-12, 1e-9), String(flux(skin, 0)));
check('J = 7e-12 mol/s', close(transferRate(skin), 7e-12, 1e-9), String(transferRate(skin)));
check('holdup = 3.5e-8 mol', close(holdup(skin), 3.5e-8, 1e-6), String(holdup(skin)));
check('R_D = L/AD = 1e6 s/cm^3', close(resistance(skin), 1e6, 1e-9), String(resistance(skin)));

// --- 2. J is constant through the wall, in every geometry -----------------
// This is the whole content of steady-state species conservation.
console.log('\nJ constant across the wall (species conservation)');
for (const geometry of ['slab', 'cylinder', 'sphere'] as const) {
  const p: FickParams = {
    geometry, D: 3.2e-6, C1: mMToMolPerCm3(4.5), C2: mMToMolPerCm3(0.6),
    L: 2.4, A: 3.1, r1: 0.14, r2: 0.83,
  };
  const J = transferRate(p);
  const [a, b] = domain(p);
  let worst = 0;
  for (let i = 0; i <= 50; i++) {
    const s = a + ((b - a) * i) / 50;
    const local = flux(p, s) * areaAt(p, s);
    worst = Math.max(worst, Math.abs(local - J) / Math.abs(J));
  }
  check(`${geometry}: j(s)·A(s) = J everywhere`, worst < 1e-12, `worst rel. error ${worst}`);
}

// --- 3. Profile satisfies the governing ODE ------------------------------
// d/ds [ A(s) dC/ds ] = 0 at steady state with no generation.
console.log('\nProfile satisfies d/ds[A(s) dC/ds] = 0');
for (const geometry of ['slab', 'cylinder', 'sphere'] as const) {
  const p: FickParams = {
    geometry, D: 1e-5, C1: mMToMolPerCm3(9), C2: mMToMolPerCm3(1),
    L: 1.7, A: 2, r1: 0.3, r2: 1.9,
  };
  const [a, b] = domain(p);
  const h = (b - a) / 4000;
  const AdCds = (s: number) => areaAt(p, s) * (concentration(p, s + h) - concentration(p, s - h)) / (2 * h);
  let worst = 0;
  const ref = Math.abs(AdCds((a + b) / 2));
  for (let i = 5; i <= 45; i++) {
    const s = a + ((b - a) * i) / 50;
    worst = Math.max(worst, Math.abs(AdCds(s + h) - AdCds(s - h)) / ref);
  }
  check(`${geometry}: flat to ${worst.toExponential(1)}`, worst < 1e-5, `worst ${worst}`);
}

// --- 4. Boundary conditions are actually satisfied -----------------------
console.log('\nDirichlet boundary conditions');
for (const geometry of ['slab', 'cylinder', 'sphere'] as const) {
  const p: FickParams = {
    geometry, D: 1e-6, C1: mMToMolPerCm3(2.75), C2: mMToMolPerCm3(0.4),
    L: 0.9, A: 1, r1: 0.2, r2: 1.1,
  };
  const [a, b] = domain(p);
  check(`${geometry}: C(s₁) = C₁ and C(s₂) = C₂`,
    close(concentration(p, a), p.C1, 1e-12) && close(concentration(p, b), p.C2, 1e-12));
}

// --- 5. Analytic resistance formulas match ΔC/J --------------------------
console.log('\nResistance formulas');
for (const geometry of ['slab', 'cylinder', 'sphere'] as const) {
  const p: FickParams = {
    geometry, D: 7e-7, C1: mMToMolPerCm3(6), C2: mMToMolPerCm3(1.5),
    L: 3, A: 0.5, r1: 0.11, r2: 0.62,
  };
  check(`${geometry}: R = ΔC/J`,
    close(resistance(p), (p.C1 - p.C2) / transferRate(p), 1e-12));
}

// --- 6. Equal concentrations give zero net flux --------------------------
console.log('\nDegenerate cases');
const flat: FickParams = { ...skin, C2: skin.C1 };
check('C₁ = C₂ ⇒ J = 0', transferRate(flat) === 0);

// --- 7. Stokes-Einstein round trip, and Einstein's sugar result ----------
// Einstein's classic move: back-compute a ~1 nm molecular radius from a known D.
console.log('\nStokes–Einstein');
const mu = 0.01;      // water at ~20 C, poise
const T = 293.15;     // K
const a1nm = 1e-7;    // 1 nm in cm
const D1nm = stokesEinstein(a1nm, mu, T);
check('D(a = 1 nm) is ~2e-6 cm²/s', D1nm > 1e-6 && D1nm < 5e-6, D1nm.toExponential(2));
check('round trip a → D → a', close(stokesEinsteinRadius(D1nm, mu, T), a1nm, 1e-9));
// Albumin: D ~ 8e-7 cm^2/s should imply a few nm.
const aAlb = stokesEinsteinRadius(8e-7, mu, T) * 1e7;
check('albumin radius lands at a few nm', aAlb > 1 && aAlb < 10, `${aAlb.toFixed(2)} nm`);

// ==========================================================================
// Fourier's law
// ==========================================================================

// --- 8. Window pane, worked by hand ---------------------------------------
// k = 1.0 W/mK, L = 5 mm, A = 1 m^2, T1 = 20 C inside, T2 = 0 C outside
// R = L/kA = 0.005 K/W;  Q = 20/0.005 = 4000 W;  q'' = 4000 W/m^2
const pane: FourierParams = {
  geometry: 'slab', k: 1.0, T1: 20, T2: 0, L: 0.005, A: 1, r1: 0.02, r2: 0.05,
};
console.log('\nWindow pane, worked by hand');
check('R_th = 0.005 K/W', close(resistanceF(pane), 0.005, 1e-12), String(resistanceF(pane)));
check('Q = 4000 W', close(heatRate(pane), 4000, 1e-12), String(heatRate(pane)));
check("q'' = 4000 W/m^2", close(heatFlux(pane, 0), 4000, 1e-12), String(heatFlux(pane, 0)));
check('dT/dx = -4000 K/m', close(gradientF(pane, 0), -4000, 1e-9), String(gradientF(pane, 0)));

// --- 9. Insulated pipe (cylinder), worked by hand --------------------------
// k = 0.05, r1 = 2 cm, r2 = 5 cm, L = 1 m, 120 C -> 25 C
// R = ln(2.5)/(2 pi * 1 * 0.05) = 2.91664 K/W;  Q = 95/R = 32.572 W
const pipe: FourierParams = {
  geometry: 'cylinder', k: 0.05, T1: 120, T2: 25, L: 1, A: 1, r1: 0.02, r2: 0.05,
};
console.log('\nInsulated pipe, worked by hand');
check('R_th = 2.9166 K/W', close(resistanceF(pipe), 2.91664, 1e-4), String(resistanceF(pipe)));
check('Q = 32.57 W', close(heatRate(pipe), 32.5717, 1e-4), String(heatRate(pipe)));

// --- 10. Q constant across the wall, every geometry ------------------------
console.log('\nQ constant across the wall (energy conservation)');
for (const geometry of ['slab', 'cylinder', 'sphere'] as const) {
  const p: FourierParams = {
    geometry, k: 0.37, T1: 68, T2: 12.5, L: 0.4, A: 2.2, r1: 0.06, r2: 0.31,
  };
  const Q = heatRate(p);
  const [a, b] = domainF(p);
  let worst = 0;
  for (let i = 0; i <= 50; i++) {
    const s = a + ((b - a) * i) / 50;
    const local = heatFlux(p, s) * areaAtF(p, s);
    worst = Math.max(worst, Math.abs(local - Q) / Math.abs(Q));
  }
  check(`${geometry}: q''(s)*A(s) = Q everywhere`, worst < 1e-12, `worst rel. error ${worst}`);
}

// --- 11. Boundary conditions and resistance identity ------------------------
console.log('\nFourier Dirichlet BCs and R = dT/Q');
for (const geometry of ['slab', 'cylinder', 'sphere'] as const) {
  const p: FourierParams = {
    geometry, k: 4.2, T1: 55, T2: 21, L: 0.75, A: 1.4, r1: 0.09, r2: 0.4,
  };
  const [a, b] = domainF(p);
  check(`${geometry}: T(s1) = T1 and T(s2) = T2`,
    close(temperature(p, a), p.T1, 1e-12) && close(temperature(p, b), p.T2, 1e-12));
  check(`${geometry}: R = dT/Q`,
    close(resistanceF(p), (p.T1 - p.T2) / heatRate(p), 1e-12));
}
const isoT: FourierParams = { ...pane, T2: pane.T1 };
check('T1 = T2 => Q = 0', heatRate(isoT) === 0);

// --- 12. The mass<->heat analogy, literally --------------------------------
// Same geometry, same wall: the dimensionless profiles must be identical.
console.log('\nMass<->heat analogy: dimensionless profiles coincide');
for (const geometry of ['slab', 'cylinder', 'sphere'] as const) {
  const pm: FickParams = {
    geometry, D: 1e-6, C1: mMToMolPerCm3(8), C2: mMToMolPerCm3(2),
    L: 1.3, A: 1, r1: 0.2, r2: 0.9,
  };
  const ph: FourierParams = {
    geometry, k: 15, T1: 90, T2: 30, L: 1.3, A: 1, r1: 0.2, r2: 0.9,
  };
  const [a, b] = domainF(ph);
  let worst = 0;
  for (let i = 0; i <= 20; i++) {
    const s = a + ((b - a) * i) / 20;
    const thetaC = (concentration(pm, s) - pm.C1) / (pm.C2 - pm.C1);
    const thetaT = (temperature(ph, s) - ph.T1) / (ph.T2 - ph.T1);
    worst = Math.max(worst, Math.abs(thetaC - thetaT));
  }
  check(`${geometry}: theta_C(s) = theta_T(s)`, worst < 1e-12, `worst ${worst}`);
}

// --- 13. Thermal diffusivity of water --------------------------------------
// k = 0.6 W/mK, rho = 1000, cp = 4186 -> alpha = 1.43e-7 m^2/s. About 100x a
// typical solute D (1e-9 m^2/s = 1e-5 cm^2/s): heat outruns mass in water.
const alphaWater = thermalDiffusivity(0.6, 1000, 4186);
check('alpha(water) ~ 1.4e-7 m^2/s',
  alphaWater > 1.3e-7 && alphaWater < 1.6e-7, alphaWater.toExponential(2));

// ==========================================================================
// Newton's law of viscosity
// ==========================================================================

// --- 14. Slide on a water film, worked by hand ------------------------------
// mu = 1e-3 Pa s, U = 1 cm/s, H = 100 um, A = 20 cm^2
// du/dy = 100 /s;  tau = 0.1 Pa;  F = 2e-4 N
const film: NewtonParams = { mu: 1e-3, U: 0.01, H: 1e-4, A: 2e-3, rho: 1000 };
console.log('\nSlide on a water film, worked by hand');
check('du/dy = 100 /s', close(shearRate(film), 100, 1e-12), String(shearRate(film)));
check('tau = 0.1 Pa', close(shearStress(film), 0.1, 1e-12), String(shearStress(film)));
check('F = 2e-4 N', close(dragForce(film), 2e-4, 1e-12), String(dragForce(film)));

// --- 15. Honey on a knife, worked by hand -----------------------------------
// mu = 10 Pa s, U = 5 cm/s, H = 2 mm, A = 10 cm^2
// tau = 10 * 25 = 250 Pa;  F = 0.25 N
const honey: NewtonParams = { mu: 10, U: 0.05, H: 0.002, A: 1e-3, rho: 1400 };
console.log('\nHoney on a knife, worked by hand');
check('tau = 250 Pa', close(shearStress(honey), 250, 1e-12), String(shearStress(honey)));
check('F = 0.25 N', close(dragForce(honey), 0.25, 1e-12), String(dragForce(honey)));

// --- 16. Couette structure ---------------------------------------------------
console.log('\nCouette flow structure');
check('u(0) = 0 and u(H) = U',
  velocity(film, 0) === 0 && close(velocity(film, film.H), film.U, 1e-12));
const prof = newtonProfile(film, 40);
check('tau is the same at every height',
  prof.every((pt) => close(pt.tau, shearStress(film), 1e-12)));
check('U = 0 => tau = 0', shearStress({ ...film, U: 0 }) === 0);
check('nu(water) = 1e-6 m^2/s', close(kinematicViscosity(film), 1e-6, 1e-12));
check('1 poise = 0.1 Pa s', close(poiseToPaS(1), 0.1, 1e-12));

// ==========================================================================
// Unsteady diffusion (the time-release capsule)
// ==========================================================================

console.log('\nUnsteady diffusion: the spreading Gaussian');
const pulse: UnsteadyParams = { D: 1e-6, M: 1e-8, A: 1, t: 100, Lint: 0.01, Lline: 1 };

// --- 17. Conservation: the area under C(x,t) is M/A at every instant -------
for (const t of [10, 100, 1000]) {
  const p = { ...pulse, t };
  const s = unsteadySigma(p.D, t);
  const h = (12 * s) / 4000;
  let area = 0;
  for (let i = 0; i < 4000; i++) {
    const x = -6 * s + h * (i + 0.5);
    area += unsteadyC(p, x) * h;
  }
  check(`area under C at t = ${t} s equals M/A`,
    close(area * p.A, p.M, 1e-6), String(area * p.A));
}

// --- 18. The solution satisfies dC/dt = D d2C/dx2 ---------------------------
{
  const p = pulse;
  const s = unsteadySigma(p.D, p.t);
  const dx = s / 200;
  const dtt = p.t / 1e6;
  let worst = 0;
  for (let i = -8; i <= 8; i++) {
    const x = i * s * 0.25;
    const dCdt = (unsteadyC({ ...p, t: p.t + dtt }, x) - unsteadyC({ ...p, t: p.t - dtt }, x)) / (2 * dtt);
    const d2C = (unsteadyC(p, x + dx) - 2 * unsteadyC(p, x) + unsteadyC(p, x - dx)) / (dx * dx);
    worst = Math.max(worst, Math.abs(dCdt - p.D * d2C) / Math.abs(unsteadyPeak(p) / p.t));
  }
  check('dC/dt = D d2C/dx2 (numerically)', worst < 1e-3, `worst ${worst}`);
}

// --- 19. Second moment: <x^2> = 2Dt, i.e. sigma = sqrt(2Dt) -----------------
{
  const p = { ...pulse, t: 5000, D: 1e-5 };
  const s = unsteadySigma(p.D, p.t);
  check('sigma(D = 1e-5, t = 5000 s) = 0.3162 cm', close(s, Math.sqrt(0.1), 1e-9), String(s));
  const h = (12 * s) / 4000;
  let m0 = 0, m2 = 0;
  for (let i = 0; i < 4000; i++) {
    const x = -6 * s + h * (i + 0.5);
    const c = unsteadyC(p, x);
    m0 += c * h;
    m2 += x * x * c * h;
  }
  check('<x^2> under the profile = 2Dt', close(m2 / m0, 2 * p.D * p.t, 1e-4), String(m2 / m0));
}

// --- 20. Peak halves when time quadruples (1/sqrt(t) decay) -----------------
check('C(0, 4t) = C(0, t)/2',
  close(unsteadyPeak({ ...pulse, t: 400 }), unsteadyPeak(pulse) / 2, 1e-12));

// --- 21. The diffusion clock, worked by hand --------------------------------
// 100 um at D = 1e-6: t = (0.01)^2 / (2e-6) = 50 s
// synapse, 20 nm at D = 4e-6: t = (2e-6)^2 / (8e-6) = 5e-7 s
// tea, 1 cm at D = 5e-6: t = 1e5 s ~ 28 h;  room, 3 m at D = 0.1: 4.5e5 s
console.log('\nThe diffusion clock, worked by hand');
check('100 um in tissue: 50 s', close(diffusionTime(0.01, 1e-6), 50, 1e-12));
check('synapse (20 nm): 0.5 us', close(diffusionTime(2e-6, 4e-6), 5e-7, 1e-9));
check('tea (1 cm, unstirred): 1e5 s', close(diffusionTime(1, 5e-6), 1e5, 1e-12));
check('still room (3 m): 4.5e5 s', close(diffusionTime(300, 0.1), 4.5e5, 1e-12));

// The heat-cargo presets run the SAME clock with alpha = k/(rho c) in cm^2/s:
// steel 45/(7800*490) = 1.18e-5 m^2/s = 0.118 cm^2/s; copper 400/(8960*385)
// = 1.16e-4 m^2/s = 1.16 cm^2/s; water 0.6/(1000*4186) = 1.43e-3 cm^2/s.
check('weld: back of a 1 cm steel plate in ~4 s',
  close(diffusionTime(1, 0.118), 4.24, 1e-2), String(diffusionTime(1, 0.118)));
check('copper handle: 10 cm in ~43 s',
  close(diffusionTime(10, 1.16), 43.1, 1e-2), String(diffusionTime(10, 1.16)));
check('steel handle of the same length: ~7 minutes',
  diffusionTime(10, 0.118) > 6 * 60 && diffusionTime(10, 0.118) < 8 * 60,
  String(diffusionTime(10, 0.118)));
check('still water: ~6 min per centimeter',
  close(diffusionTime(1, 1.43e-3), 350, 1e-2), String(diffusionTime(1, 1.43e-3)));

// --- 22. Point release: conservation in 3D ----------------------------------
{
  const D = 1e-6, t = 200, M = 1e-9;
  const s = Math.sqrt(2 * D * t);
  const h = (10 * s) / 4000;
  let total = 0;
  for (let i = 0; i < 4000; i++) {
    const r = h * (i + 0.5);
    total += concentrationPoint(M, D, t, r) * 4 * Math.PI * r * r * h;
  }
  check('point release: integral of C over all space = M', close(total, M, 1e-5), String(total));
}

// --- 22b. Point release: the depot injection, worked by hand ----------------
// M = 1 nmol at a point in tissue, D = 2e-6 cm^2/s, t = 1 h = 3600 s.
// sigma_r = sqrt(6 D t) = sqrt(0.0432) = 0.2078 cm ~ 2 mm.
// C(0) = M / (4 pi D t)^{3/2} = 1e-9 / 0.090478^{1.5} = 3.674e-8 mol/cm^3.
{
  const M = 1e-9, D = 2e-6, t = 3600;
  check('depot: sigma_r = sqrt(6Dt) = 0.208 cm (~2 mm in an hour)',
    close(sigmaPoint(D, t), 0.20785, 1e-4), String(sigmaPoint(D, t)));
  check('depot: C(0) = 3.674e-8 mol/cm^3',
    close(peakPoint(M, D, t), 3.674e-8, 1e-3), String(peakPoint(M, D, t)));
  check('peak falls as t^{-3/2}: C(0, 2t)/C(0, t) = 2^{-3/2}',
    close(peakPoint(M, D, 2 * t) / peakPoint(M, D, t), Math.pow(2, -1.5), 1e-9));
  check('sigma_r^2 = 3 x sigma_planar^2 — 2Dt per axis, three axes',
    close(sigmaPoint(D, t) ** 2, 3 * unsteadySigma(D, t) ** 2, 1e-12));
  // <r^2> = 6Dt by direct integration against the profile.
  const s1 = unsteadySigma(D, t);
  const h = (10 * s1) / 4000;
  let num = 0;
  for (let i = 0; i < 4000; i++) {
    const r = h * (i + 0.5);
    num += r * r * concentrationPoint(M, D, t, r) * 4 * Math.PI * r * r * h;
  }
  check('<r^2> integrates to 6Dt', close(num / M, 6 * D * t, 1e-4),
    `${num / M} vs ${6 * D * t}`);
  // The spherical diffusion equation: dC/dt = D (1/r^2) d/dr (r^2 dC/dr).
  const r0 = 0.7 * s1;
  const dr = 1e-4 * s1;
  const dtn = 1e-4 * t;
  const lhs = (concentrationPoint(M, D, t + dtn, r0) - concentrationPoint(M, D, t - dtn, r0)) / (2 * dtn);
  const flux2 = (r: number) =>
    r * r * ((concentrationPoint(M, D, t, r + dr) - concentrationPoint(M, D, t, r - dr)) / (2 * dr));
  const rhs = (D / (r0 * r0)) * ((flux2(r0 + dr) - flux2(r0 - dr)) / (2 * dr));
  check('satisfies the spherical diffusion equation', close(lhs, rhs, 1e-3),
    `${lhs} vs ${rhs}`);
}

// ==========================================================================
// Newton's law of cooling (lumped convection)
// ==========================================================================

// --- 23. Forgotten coffee, worked by hand -----------------------------------
// 250 mL of water (rho = 1000, cp = 4186), mug surface 0.05 m^2, still air
// h = 10 W/m^2 K:  tau = rho V cp / h A = 1046.5 / 0.5 = 2093 s ~ 35 min.
const mug: CoolingParams = {
  h: 10, A: 0.05, V: 2.5e-4, rho: 1000, cp: 4186, k: 0.6, T0: 90, Tinf: 22, t: 0,
};
console.log('\nForgotten coffee, worked by hand');
check('tau = 2093 s', close(tau(mug), 2093, 1e-4), String(tau(mug)));
check('T(tau) has closed 63.2% of the gap',
  close(coolT(mug, tau(mug)) - mug.Tinf, (mug.T0 - mug.Tinf) * Math.exp(-1), 1e-9));
check('half-life = tau ln 2', close(halfLife(mug), 2093 * Math.LN2, 1e-3));
check('Bi(coffee) < 0.1: lumped OK', biot(mug) < 0.1, String(biot(mug)));

// --- 24. The exponential actually solves the energy balance -----------------
{
  const dtn = tau(mug) / 1e6;
  let worst = 0;
  for (const t of [0, 500, 2000, 6000]) {
    const dTdt = (coolT(mug, t + dtn) - coolT(mug, t - dtn)) / (2 * dtn);
    const rhs = (-mug.h * mug.A * (coolT(mug, t) - mug.Tinf)) / (mug.rho * mug.V * mug.cp);
    worst = Math.max(worst, Math.abs(dTdt - rhs) / Math.abs(rhs || 1));
  }
  check('rho V cp dT/dt = -h A (T - Tinf)', worst < 1e-5, `worst ${worst}`);
}

// --- 25. Energy bookkeeping: integral of Q equals the stored energy ---------
{
  const T8 = 8 * tau(mug);
  const n = 20000;
  const hstep = T8 / n;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += coolQ(mug, hstep * (i + 0.5)) * hstep;
  const expected = totalEnergy(mug) * (1 - Math.exp(-8));
  check('integral of Q dt = rho V cp dT (to e^-8)',
    close(sum, expected, 1e-4), `${sum} vs ${expected}`);
}

// --- 26. Warming works too (thermometer), and Bi flags the roast ------------
const thermo: CoolingParams = {
  h: 100, A: 5.03e-5, V: 3.35e-8, rho: 2500, cp: 840, k: 1.0, T0: 22, Tinf: 37, t: 0,
};
check('thermometer tau ~ 14 s', tau(thermo) > 12 && tau(thermo) < 16, String(tau(thermo)));
check('thermometer warms toward Tinf', coolT(thermo, 60) > 36 && coolT(thermo, 60) < 37);
const roast: CoolingParams = {
  h: 15, A: 0.12, V: 3e-3, rho: 1050, cp: 3500, k: 0.45, T0: 80, Tinf: 22, t: 0,
};
check('Bi(roast) >> 0.1: lumped fails, and we say so', biot(roast) > 0.5, String(biot(roast)));

// --- 27. The mass twin -------------------------------------------------------
check('j = h_m dC, sign and magnitude',
  close(massFlux(1e-5, 2, 0.5), 1.5e-5, 1e-12) && massFlux(1e-5, 0.5, 2) < 0);

// ==========================================================================
// Resistance networks (the composite wall)
// ==========================================================================

// --- 28. Single vs double glazing, worked by hand ----------------------------
// 1 m^2 window, 20 C inside, 0 C outside, hIn = 8, hOut = 25 W/m^2 K.
// Single (4 mm glass, k = 1): R = 1/8 + 0.004 + 1/25 = 0.169 K/W, U = 5.92
// Double (glass + 12 mm still air k = 0.026 + glass):
//   R = 0.125 + 0.004 + 0.4615 + 0.004 + 0.040 = 0.6345 K/W, U = 1.576
console.log('\nSingle vs double glazing, worked by hand');
const single: WallParams = {
  layers: [{ name: 'Glass', k: 1.0, L: 0.004 }],
  A: 1, Tin: 20, Tout: 0, useFilmIn: true, hIn: 8, useFilmOut: true, hOut: 25,
};
const double: WallParams = {
  ...single,
  layers: [
    { name: 'Glass', k: 1.0, L: 0.004 },
    { name: 'Air gap', k: 0.026, L: 0.012 },
    { name: 'Glass', k: 1.0, L: 0.004 },
  ],
};
check('single: R = 0.169 K/W', close(totalResistance(single), 0.169, 1e-6), String(totalResistance(single)));
check('single: U = 5.92 W/m^2K', close(uValue(single), 1 / 0.169, 1e-6), String(uValue(single)));
check('double: R = 0.6345 K/W',
  close(totalResistance(double), 0.125 + 0.004 + 0.012 / 0.026 + 0.004 + 0.04, 1e-9),
  String(totalResistance(double)));
check('double: U ~ 1.58 W/m^2K', close(uValue(double), 1.576, 2e-3), String(uValue(double)));
check('the air gap dominates the budget',
  elements(double)[dominant(double).index].label === 'Air gap' && dominant(double).share > 0.7,
  `${dominant(double).share}`);

// --- 29. Circuit identities ---------------------------------------------------
{
  const temps = nodeTemps(double);
  const Q = wallQ(double);
  check('node temps start at Tin and end at Tout',
    close(temps[0], double.Tin, 1e-12) && close(temps[temps.length - 1], double.Tout, 1e-9));
  let ok = true;
  elements(double).forEach((e, i) => {
    if (!close(temps[i] - temps[i + 1], Q * e.R, 1e-9)) ok = false;
  });
  check('each element drops exactly Q*R_i', ok);
  check('budget shares sum to 1',
    close(budget(double).reduce((s, b) => s + b, 0), 1, 1e-12));
  check('film resistor matches the law of cooling: Q = hA dT when film is all there is',
    close(
      wallQ({ ...single, layers: [], useFilmOut: false }),
      single.hIn * single.A * (single.Tin - single.Tout),
      1e-12,
    ));
}

// ==========================================================================
// Transient conduction (semi-infinite, contact, one-term Heisler)
// ==========================================================================

// --- 30. erf against table values --------------------------------------------
console.log('\nTransient conduction');
check('erf(1) = 0.842701', close(erf(1), 0.8427007929, 1e-6), String(erf(1)));
check('erf(-x) = -erf(x)', close(erf(-0.5), -erf(0.5), 1e-12));
check('erf(2) = 0.995322', close(erf(2), 0.9953222650, 1e-6), String(erf(2)));

// --- 31. Semi-infinite solution: BCs, PDE, flux -------------------------------
const slabSI: SemiInfParams = { k: 0.37, rho: 1000, c: 3800, Ti: 33, Ts: 60 };
{
  const a = alphaOf(slabSI.k, slabSI.rho, slabSI.c);
  check('x = 0 face sits at Ts', close(semiInfT(slabSI, 0, 10), slabSI.Ts, 1e-9));
  check('deep interior still at Ti', close(semiInfT(slabSI, 0.05, 10), slabSI.Ti, 1e-6));
  // PDE: dT/dt = alpha d2T/dx2 at a few stations.
  const t0 = 30;
  const dx = 1e-5;
  const dtn = 1e-4;
  let worst = 0;
  for (const x of [0.0005, 0.001, 0.002]) {
    const dTdt = (semiInfT(slabSI, x, t0 + dtn) - semiInfT(slabSI, x, t0 - dtn)) / (2 * dtn);
    const d2T =
      (semiInfT(slabSI, x + dx, t0) - 2 * semiInfT(slabSI, x, t0) + semiInfT(slabSI, x - dx, t0)) /
      (dx * dx);
    worst = Math.max(worst, Math.abs(dTdt - a * d2T) / Math.abs(dTdt || 1));
  }
  check('semi-infinite T satisfies dT/dt = alpha d2T/dx2', worst < 1e-3, `worst ${worst}`);
  // Surface flux vs numerical gradient at the face.
  const qNum = -slabSI.k * ((semiInfT(slabSI, 1e-6, t0) - semiInfT(slabSI, 0, t0)) / 1e-6);
  check("q''_s = k dT/dx at the face (Ts hotter: flux INTO the body)",
    close(Math.abs(qNum), semiInfFlux(slabSI, t0), 1e-3),
    `${qNum} vs ${semiInfFlux(slabSI, t0)}`);
  check('penetration depth grows as sqrt(t)',
    close(penetrationDepth(slabSI.k, slabSI.rho, slabSI.c, 400),
      2 * penetrationDepth(slabSI.k, slabSI.rho, slabSI.c, 100), 1e-9));
}

// --- 32. Contact temperature: the 60 degC finger — the COURSE's own table -----
// Lecture "skin temperature" deck: skin k=0.21, rho=1200, cp=3600 (e ~ 952),
// finger at 37 degC, pain above 44 degC. Table values: steel (k=14.9,
// rho=7900, c=477, e ~ 7493) -> 57.4 degC; wood (0.16, 720, 1255, e ~ 380)
// -> 43.6 degC; aluminum (250, 2700, 903) -> 59.1 degC.
console.log('\nThe 60 degC finger — matching the course table');
const skinBody: ContactBody = { name: 'Skin', k: 0.21, rho: 1200, c: 3600, T: 37 };
const steel60: ContactBody = { name: 'Steel', k: 14.9, rho: 7900, c: 477, T: 60 };
const wood60: ContactBody = { name: 'Wood', k: 0.16, rho: 720, c: 1255, T: 60 };
const alu60: ContactBody = { name: 'Aluminum', k: 250, rho: 2700, c: 903, T: 60 };
check('e(skin) ~ 952', close(effusivity(0.21, 1200, 3600), 952, 2e-3), String(effusivity(0.21, 1200, 3600)));
check('steel at 60: contact ~ 57.4 degC', close(contactTemp(skinBody, steel60), 57.4, 2e-3), String(contactTemp(skinBody, steel60)));
check('wood at 60: contact ~ 43.6 degC (just under the 44 pain line)',
  close(contactTemp(skinBody, wood60), 43.6, 2e-3), String(contactTemp(skinBody, wood60)));
check('aluminum at 60: contact ~ 59.1 degC', close(contactTemp(skinBody, alu60), 59.1, 2e-3), String(contactTemp(skinBody, alu60)));
check('equal temperatures => contact at that temperature',
  close(contactTemp({ ...skinBody, T: 25 }, { ...steel60, T: 25 }), 25, 1e-12));

// --- 33. One-term eigenvalues against the standard tables ---------------------
console.log('\nOne-term (Heisler) coefficients vs tables');
check('wall Bi=1: zeta1 = 0.8603', close(zeta1('wall', 1), 0.8603, 2e-4), String(zeta1('wall', 1)));
check('wall Bi=1: C1 = 1.1191', close(coefC1('wall', 1), 1.1191, 2e-4), String(coefC1('wall', 1)));
check('wall Bi=10: zeta1 = 1.4289', close(zeta1('wall', 10), 1.4289, 2e-4), String(zeta1('wall', 10)));
check('sphere Bi=1: zeta1 = pi/2', close(zeta1('sphere', 1), Math.PI / 2, 2e-4), String(zeta1('sphere', 1)));
check('sphere Bi=1: C1 = 1.2732', close(coefC1('sphere', 1), 1.2732, 2e-4), String(coefC1('sphere', 1)));
// The limit's truncation term is O(Bi/3): zeta1^2 = Bi(1 - Bi/3 + ...), so
// at Bi = 0.01 the relative deviation is ~0.33% — real asymptotics, not error.
check('small Bi limit: zeta1^2 -> Bi (wall becomes lumped, to O(Bi/3))',
  close(zeta1('wall', 0.01) ** 2, 0.01, 5e-3), String(zeta1('wall', 0.01) ** 2));
// And the sphere's counterpart: zeta1^2 -> 3Bi, which is exactly what makes
// tau_lumped = rho c (R/3) / h fall out (V/A = R/3).
check('small Bi limit: zeta1^2 -> 3Bi (sphere becomes lumped, to O(Bi))',
  close(zeta1('sphere', 0.01) ** 2, 0.03, 5e-3), String(zeta1('sphere', 0.01) ** 2));

// --- 33b. The boiled egg, worked by hand ---------------------------------------
// 2 cm-radius egg (k = 0.5, rho = 1030, c = 3400) from 4 C into boiling
// water, h = 1200: Bi = hR/k = 48 (surface capitulates at once). At
// t = 560 s, Fo = alpha t / R^2 ~ 0.20 and the one-term solution puts the
// center near 71 C — a just-set yolk in about nine minutes.
{
  const egg: HeislerParams = {
    geometry: 'sphere', L: 0.02, k: 0.5, rho: 1030, c: 3400,
    h: 1200, Ti: 4, Tinf: 100, t: 560,
  };
  check('egg: Bi = 48', close(biotOf(egg), 48, 1e-9), String(biotOf(egg)));
  check('egg: Fo(560 s) ~ 0.20', close(fourierOf(egg), 0.2, 3e-2), String(fourierOf(egg)));
  const Tc = centerTemp(egg);
  check('egg center ~ 71 C after ~9 min', Tc > 68 && Tc < 74, String(Tc));
}

// --- 34. Heisler structure -----------------------------------------------------
{
  const p: HeislerParams = {
    geometry: 'wall', L: 0.02, k: 0.5, rho: 1050, c: 3500,
    h: 100, Ti: 5, Tinf: 95, t: 600,
  };
  check('Bi and Fo compute', close(biotOf(p), (100 * 0.02) / 0.5, 1e-12) && fourierOf(p) > 0);
  check('surface sits closer to the fluid than the center',
    Math.abs(tempAt(p, 1) - p.Tinf) < Math.abs(centerTemp(p) - p.Tinf));
  check('center approaches Tinf as t grows',
    Math.abs(centerTemp({ ...p, t: 20000 }) - p.Tinf) < 0.5);
  check('theta never exceeds 1 (clamped near t = 0)',
    Math.abs(centerTemp({ ...p, t: 1e-6 }) - p.Ti) < 1e-6);
}

// --- 34a2. Concrete wall in a heat wave (preset hand-check) ------------------
// alpha = 1.4/(2400*880) = 6.63e-7 m^2/s; Fo = 0.2 at t = 0.2*L^2/alpha ~ 50 min
// (the original blurb claimed ~8 hours — off by ~10x; caught in the Aug 2026
// audit). At the preset's t = 8 h, Fo ~ 1.9 and the midplane has closed about
// two-thirds of the 15->35 degC gap.
{
  const wall: HeislerParams = {
    geometry: 'wall', L: 0.1, k: 1.4, rho: 2400, c: 880,
    h: 10, Ti: 15, Tinf: 35, t: 3017,
  };
  check('concrete: Fo = 0.2 at ~50 min', close(fourierOf(wall), 0.2, 1e-2),
    String(fourierOf(wall)));
  check('concrete: Fo ~ 1.9 at 8 h', close(fourierOf({ ...wall, t: 28800 }), 1.909, 1e-2),
    String(fourierOf({ ...wall, t: 28800 })));
  const T8h = centerTemp({ ...wall, t: 28800 });
  check('concrete: midplane ~2/3 closed after 8 h', T8h > 27 && T8h < 28.5, String(T8h));
}

// --- 34b. The Bi-Fo triage ---------------------------------------------------
check('triage: small Bi, long time -> lumped', transientRegime(0.05, 5) === 'lumped');
check('triage: big Bi, early time -> semi-infinite', transientRegime(10, 0.05) === 'semi');
check('triage: small Bi AND early time -> either shortcut', transientRegime(0.05, 0.1) === 'either');
check('triage: the middle ground is the one-term page', transientRegime(1, 1) === 'oneterm');
check('triage boundaries are Bi = 0.1 and Fo = 0.2 exactly',
  transientRegime(0.1, 5) === 'oneterm' && transientRegime(5, 0.2) === 'oneterm');

// ==========================================================================
// Pressure-driven laminar flow (Poiseuille and friends)
// ==========================================================================

// --- 35. Water in a capillary, worked by hand ---------------------------------
// mu = 1e-3 Pa s, R = 0.5 mm, L = 10 cm, dP = 1000 Pa:
// Q = pi dP R^4 / 8 mu L = 2.454e-7 m^3/s ~ 0.245 mL/s; v-bar = 0.3125 m/s;
// v_max = 2 v-bar; Re = rho v-bar 2R / mu = 313 (laminar).
console.log('\nWater in a capillary, worked by hand');
const cap: PoiseuilleParams = {
  geometry: 'tube', mu: 1e-3, rho: 1000, dP: 1000, L: 0.1, R: 5e-4, h: 1e-3, W: 0.01,
};
check('Q = 2.454e-7 m^3/s', close(flowRate(cap), 2.4544e-7, 1e-4), String(flowRate(cap)));
check('v-bar = 0.3125 m/s', close(vAvg(cap), 0.3125, 1e-6), String(vAvg(cap)));
check('v_max = 2 v-bar (tube)', close(vMax(cap), 2 * vAvg(cap), 1e-12));
check('Re = 313, laminar', close(reynolds(cap), 312.5, 1e-3), String(reynolds(cap)));
check('R_hyd = dP/Q', close(hydraulicResistance(cap), cap.dP / flowRate(cap), 1e-9));

// --- 36. The R^4 law: shrink the radius 20%, keep 41% of the flow -------------
check('Q(0.8R)/Q(R) = 0.4096',
  close(flowRate({ ...cap, R: 0.8 * cap.R }) / flowRate(cap), 0.8 ** 4, 1e-12));

// --- 37. Q equals the integral of the profile, every geometry -----------------
console.log('\nQ = integral of v dA, all three geometries');
for (const geometry of ['tube', 'plates', 'film'] as const) {
  const p: PoiseuilleParams = {
    geometry, mu: 3e-3, rho: 1050, dP: 800, L: 0.2, R: 1e-3, h: 6e-4, W: 0.02,
  };
  const n = 20000;
  let q = 0;
  if (geometry === 'tube') {
    const dr = p.R / n;
    for (let i = 0; i < n; i++) {
      const r = dr * (i + 0.5);
      q += pvel(p, r) * 2 * Math.PI * r * dr;
    }
  } else {
    const ds = p.h / n;
    for (let i = 0; i < n; i++) q += pvel(p, ds * (i + 0.5)) * p.W * ds;
  }
  check(`${geometry}: integral matches flowRate()`, close(q, flowRate(p), 1e-6),
    `${q} vs ${flowRate(p)}`);
  const ratio = vMax(p) / vAvg(p);
  check(`${geometry}: v_max / v-bar = ${geometry === 'tube' ? 2 : 1.5}`,
    close(ratio, geometry === 'tube' ? 2 : 1.5, 1e-9), String(ratio));
}

// --- 38. Wall shear closes the force balance -----------------------------------
// Tube: tau_w (2 pi R L) = dP (pi R^2). Plates: tau_w (2 W L) = dP (W h).
// Film: tau_w = rho g h (the wall carries the film's whole weight).
console.log('\nWall shear force balances');
{
  const t: PoiseuilleParams = { ...cap };
  check('tube: tau_w 2piRL = dP piR^2',
    close(wallShear(t) * 2 * Math.PI * t.R * t.L, t.dP * Math.PI * t.R * t.R, 1e-9));
  const pl: PoiseuilleParams = { ...cap, geometry: 'plates' };
  check('plates: tau_w 2WL = dP W h',
    close(wallShear(pl) * 2 * pl.W * pl.L, pl.dP * pl.W * pl.h, 1e-9));
  const f: PoiseuilleParams = { ...cap, geometry: 'film' };
  check('film: tau_w = rho g h (wall holds the weight)',
    close(wallShear(f), f.rho * 9.81 * f.h, 1e-9));
  check('shear vanishes where the profile peaks',
    close(shear(t, 0), 0, 1e-12) && close(shear(pl, pl.h / 2), 0, 1e-12) &&
    close(shear(f, f.h), 0, 1e-12));
  check('no-slip: v = 0 at every wall',
    close(pvel(t, t.R), 0, 1e-12) && close(pvel(pl, 0), 0, 1e-12) &&
    close(pvel(pl, pl.h), 0, 1e-12) && close(pvel(f, 0), 0, 1e-12));
  check('film free surface: v is the maximum there',
    close(pvel(f, f.h), vMax(f), 1e-12));
  check('area() consistent with vAvg', close(vAvg(t) * area(t), flowRate(t), 1e-12));
  check('drivingGradient: film uses rho g', close(drivingGradient(f), f.rho * 9.81, 1e-12));
}

// --- 38b. The Navier-Stokes term-killer's three surviving ODEs ------------------
// The Poiseuille page now disarms N-S in the coordinate system each geometry
// actually lives in, and prints a different surviving equation for each. Those
// three ODEs are claims on screen, so pin them against lib/poiseuille by
// differentiating its OWN profile numerically. Note the film's contrast: its
// pressure term is zero and gravity is the driver, the exact inverse of the
// other two.
console.log('\nNavier-Stokes survivors (term-killer panel)');
{
  const d2 = (f: (x: number) => number, x: number, hh: number) =>
    (f(x + hh) - 2 * f(x) + f(x - hh)) / (hh * hh);

  const t: PoiseuilleParams = { ...cap };
  // Tube: 0 = -dP/dz + (mu/r) d/dr(r dv/dr), with -dP/dz = +dP/L.
  {
    const r = 0.37 * t.R;
    const hh = t.R * 1e-4;
    const rdv = (x: number) => x * ((pvel(t, x + hh) - pvel(t, x - hh)) / (2 * hh));
    const visc = (t.mu / r) * ((rdv(r + hh) - rdv(r - hh)) / (2 * hh));
    check('tube: (mu/r) d/dr(r dv/dr) = -dP/L balances the pressure term',
      close(visc, -t.dP / t.L, 1e-5), `${visc} vs ${-t.dP / t.L}`);
  }

  // Plates: 0 = -dP/dx + mu d^2v/dy^2 -- a plain second derivative, no 1/r.
  {
    const pl: PoiseuilleParams = { ...cap, geometry: 'plates' };
    const y = 0.31 * pl.h;
    const visc = pl.mu * d2((x) => pvel(pl, x), y, pl.h * 1e-4);
    check('plates: mu d2v/dy2 = -dP/L balances the pressure term',
      close(visc, -pl.dP / pl.L, 1e-5), `${visc} vs ${-pl.dP / pl.L}`);
  }

  // Film: 0 = rho g + mu d^2v/dx^2. No pressure gradient anywhere -- the
  // free surface is at atmospheric pressure. Gravity is the whole driver.
  {
    const f: PoiseuilleParams = { ...cap, geometry: 'film' };
    const x = 0.44 * f.h;
    const visc = f.mu * d2((q) => pvel(f, q), x, f.h * 1e-4);
    check('film: mu d2v/dx2 = -rho g (gravity drives, no pressure term)',
      close(visc, -f.rho * 9.81, 1e-5), `${visc} vs ${-f.rho * 9.81}`);
    check('film free surface: dv/dx = 0 at x = h (no shear, not no slip)',
      Math.abs((pvel(f, f.h) - pvel(f, f.h - f.h * 1e-5)) / (f.h * 1e-5)) < 1e-3 * vMax(f) / f.h);
    check('film pressure gradient plays no part: v depends on rho g only',
      close(drivingGradient(f), f.rho * 9.81, 1e-12) &&
        close(pvel({ ...f, dP: f.dP * 7 }, x), pvel(f, x), 1e-12));
  }

  // And the inverse for the two pressure-driven geometries: change rho and
  // nothing about the profile moves, because gravity was cancelled.
  {
    const pl: PoiseuilleParams = { ...cap, geometry: 'plates' };
    check('tube and plates: profile is independent of rho (gravity canceled)',
      close(pvel({ ...t, rho: t.rho * 3 }, 0.4 * t.R), pvel(t, 0.4 * t.R), 1e-12) &&
        close(pvel({ ...pl, rho: pl.rho * 3 }, 0.4 * pl.h), pvel(pl, 0.4 * pl.h), 1e-12));
  }
}

// --- 38c. Every slider moves the animation, and the right way ------------------
// The canvases' on-screen speed is screenSpeedFactor(v_max): each factor of
// ten in the real peak speed is a factor of two on screen, 10 um/s to 10 m/s,
// pinned outside. The page states that rule, so it is pinned here. The
// original design fixed the on-screen speed and divided mu, dP, L and rho
// out of the picture entirely (audit, Nov 2026); these checks keep every
// slider's DIRECTION honest, geometry by geometry.
console.log('\nPoiseuille animation: every slider moves it, the right way');
{
  const k = screenSpeedFactor;
  check('the stated rule: 1 m/s is the reference, factor 1', close(k(1), 1, 1e-12));
  check('the stated rule: x10 real speed is x2 on screen (0.01 -> 0.1 m/s)', close(k(0.1) / k(0.01), 2, 1e-12));
  check('pinned outside 10 um/s .. 10 m/s', close(k(1e-7), k(1e-5), 1e-12) && close(k(1e3), k(10), 1e-12)
    && screenSpeedPinned(1e-7) === 'slow' && screenSpeedPinned(1e3) === 'fast' && screenSpeedPinned(0.6) === null);
  check('nonsense speed (0, NaN) degrades to the slow pin, never NaN on screen',
    close(k(0), k(1e-5), 1e-12) && close(k(Number.NaN), k(1e-5), 1e-12));
  check('the default capillary keeps its old 85 px/s (98 px/s x factor)',
    close(98 * k(vMax(cap)), 85, 0.01), String(98 * k(vMax(cap))));

  const screen = (q: PoiseuilleParams) => k(vMax(q));
  const faster = (q: PoiseuilleParams, d: Partial<PoiseuilleParams>) => screen({ ...q, ...d }) > screen(q) * 1.001;
  const slower = (q: PoiseuilleParams, d: Partial<PoiseuilleParams>) => screen({ ...q, ...d }) < screen(q) * 0.999;
  const same = (q: PoiseuilleParams, d: Partial<PoiseuilleParams>) => close(screen({ ...q, ...d }), screen(q), 1e-12);
  const tb: PoiseuilleParams = { ...cap, geometry: 'tube' };
  const pl: PoiseuilleParams = { ...cap, geometry: 'plates' };
  const fl: PoiseuilleParams = { ...cap, geometry: 'film', h: 2e-4 };
  for (const [name, q] of [['tube', tb], ['plates', pl], ['film', fl]] as const) {
    check(`${name}: viscosity up -> slower`, slower(q, { mu: q.mu * 2 }));
    check(`${name}: width W changes nothing in the section (wide-channel model)`, same(q, { W: q.W * 10 }));
  }
  for (const [name, q] of [['tube', tb], ['plates', pl]] as const) {
    check(`${name}: pressure up -> faster`, faster(q, { dP: q.dP * 2 }));
    check(`${name}: longer channel (same dP) -> slower`, slower(q, { L: q.L * 2 }));
    check(`${name}: density changes nothing (only Re cares)`, same(q, { rho: q.rho * 2 }));
  }
  check('tube: wider bore -> faster (v_max goes as R^2)', faster(tb, { R: tb.R * 2 }));
  check('tube: the gap h is not a tube dimension -> no change', same(tb, { h: tb.h * 2 }));
  check('plates: wider gap -> faster (v_max goes as h^2)', faster(pl, { h: pl.h * 2 }));
  check('film: thicker film -> faster (v_max goes as h^2)', faster(fl, { h: fl.h * 2 }));
  check('film: denser fluid -> faster (rho g IS the driver)', faster(fl, { rho: fl.rho * 2 }));
  check('film: dP and L are not drivers -> no change', same(fl, { dP: 5e4 }) && same(fl, { L: 1 }));
  check('a 20% narrower tube visibly slows (the stenosis preset): 0.8^2 v_max on a compressed scale',
    close(screen({ ...tb, R: tb.R * 0.8 }) / screen(tb), 2 ** Math.log10(0.64), 1e-9));
}

// ==========================================================================
// Stokes drag and settling
// ==========================================================================

// --- 39. A cell-sized particle, worked by hand ---------------------------------
// a = 1 um, rho_p = 1050, water: v_inf = 2 (50)(9.81) a^2 / 9 mu = 1.09e-7 m/s
// (~1 cm/day), tau = 2 rho_p a^2 / 9 mu = 2.33e-7 s, Re ~ 2e-7.
console.log('\nA cell-sized particle, worked by hand');
const cell: StokesParams = {
  a: 1e-6, rhoP: 1050, rhoF: 1000, mu: 1e-3, gFactor: 1, Lint: 0.01,
};
check('v_inf = 1.09e-7 m/s (~1 cm/day)',
  close(terminalVelocity(cell), 1.09e-7, 1e-3), String(terminalVelocity(cell)));
check('settles 1 cm in ~1 day',
  settlingTime(cell) > 0.8 * 86400 && settlingTime(cell) < 1.3 * 86400, String(settlingTime(cell)));
check('tau = 2.33e-7 s — terminal velocity is instant',
  close(timeConstant(cell), 2.333e-7, 1e-3), String(timeConstant(cell)));
check('Re ~ 2e-7: deep in the Stokes regime',
  particleReynolds(cell) < 1e-6, String(particleReynolds(cell)));

// --- 40. The centrifuge: v_inf scales with g -----------------------------------
check('at 100,000 g the same cell moves 1e5 times faster',
  close(terminalVelocity({ ...cell, gFactor: 1e5 }), 1e5 * terminalVelocity(cell), 1e-12));

// --- 41. Force balance and the ODE ----------------------------------------------
{
  const p = cell;
  check('at terminal velocity, drag = weight - buoyancy',
    close(stokesDrag(p.mu, p.a, terminalVelocity(p)), netWeight(p), 1e-9));
  // m dv/dt = F_net - 6 pi mu a v, checked numerically along v(t).
  const tau = timeConstant(p);
  const dtn = tau / 1e5;
  let worst = 0;
  for (const t of [0.1 * tau, tau, 3 * tau]) {
    const dvdt = (velocityAt(p, t + dtn) - velocityAt(p, t - dtn)) / (2 * dtn);
    const rhs = (netWeight(p) - stokesDrag(p.mu, p.a, velocityAt(p, t))) / stokesMass(p);
    worst = Math.max(worst, Math.abs(dvdt - rhs) / Math.abs(rhs || 1));
  }
  check('v(t) solves m dv/dt = F_net - 6 pi mu a v', worst < 1e-4, `worst ${worst}`);
  check('C_D (1/2 rho v^2)(pi a^2) = 6 pi mu a v when C_D = 24/Re',
    close(
      dragCoefficient(p) * 0.5 * p.rhoF * terminalVelocity(p) ** 2 * Math.PI * p.a ** 2,
      stokesDrag(p.mu, p.a, terminalVelocity(p)),
      1e-9,
    ));
}

// --- 42. Clinical and honest-failure presets ------------------------------------
const rbc: StokesParams = { a: 4e-6, rhoP: 1100, rhoF: 1025, mu: 1.6e-3, gFactor: 1, Lint: 0.01 };
{
  const mmPerHour = Math.abs(terminalVelocity(rbc)) * 1000 * 3600;
  check('RBC settles a few mm/h — the clinical ESR range',
    mmPerHour > 2 && mmPerHour < 15, `${mmPerHour} mm/h`);
}
const raindrop: StokesParams = { a: 1e-3, rhoP: 1000, rhoF: 1.2, mu: 1.8e-5, gFactor: 1, Lint: 1 };
check('1 mm raindrop: Stokes predicts >100 m/s — and Re >> 1 exposes the lie',
  Math.abs(terminalVelocity(raindrop)) > 100 && particleReynolds(raindrop) > 1000,
  `v = ${terminalVelocity(raindrop)}, Re = ${particleReynolds(raindrop)}`);

// ==========================================================================
// Peclet: convection vs diffusion in a channel
// ==========================================================================

console.log('\nPeclet channel, structure and limits');
const pore: PecletParams = { D: 1e-5, v: 3e-4, L: 0.1, C0: 5e-6, CL: 1e-6 };
check('Pe = vL/D = 3', close(peclet(pore), 3, 1e-12), String(peclet(pore)));
check('BCs: C(0) = C0, C(L) = CL',
  close(pecC(pore, 0), pore.C0, 1e-15) && close(pecC(pore, pore.L), pore.CL, 1e-15));

// --- 43. The profile solves v C' = D C'' -----------------------------------------
{
  const dx = pore.L / 1e5;
  let worst = 0;
  for (const xi of [0.2, 0.5, 0.8]) {
    const x = xi * pore.L;
    const C1 = (pecC(pore, x + dx) - pecC(pore, x - dx)) / (2 * dx);
    const C2 = (pecC(pore, x + dx) - 2 * pecC(pore, x) + pecC(pore, x - dx)) / (dx * dx);
    worst = Math.max(worst, Math.abs(pore.v * C1 - pore.D * C2) / Math.abs(pore.v * C1));
  }
  check("v C' = D C'' (numerically)", worst < 1e-4, `worst ${worst}`);
}

// --- 44. Total flux constant along the channel, matching the formula -------------
{
  const dx = pore.L / 1e5;
  const N = totalFlux(pore);
  let worst = 0;
  for (const xi of [0.1, 0.5, 0.9]) {
    const x = xi * pore.L;
    const C1 = (pecC(pore, x + dx) - pecC(pore, x - dx)) / (2 * dx);
    const local = pore.v * pecC(pore, x) - pore.D * C1;
    worst = Math.max(worst, Math.abs(local - N) / Math.abs(N));
  }
  check("N = vC - DC' is the same at every station", worst < 1e-4, `worst ${worst}`);
}

// --- 45. The limits ----------------------------------------------------------------
check('Pe -> 0: N -> D(C0-CL)/L + v(C0+CL)/2',
  close(
    totalFlux({ ...pore, v: 1e-12 }),
    (pore.D * (pore.C0 - pore.CL)) / pore.L + (1e-12 * (pore.C0 + pore.CL)) / 2,
    1e-6,
  ));
check('Pe >> 1: N -> v C0 (the upwind value rides the flow)',
  close(totalFlux({ ...pore, v: 1 }), 1 * pore.C0, 1e-6), String(totalFlux({ ...pore, v: 1 })));
check('theta stays finite at extreme Pe: 0 in the bulk, 1 at the outlet',
  Number.isFinite(theta(1e7, 0.5)) && theta(1e7, 0.5) === 0 &&
  close(theta(1e7, 1), 1, 1e-12) && theta(1e7, 1 - 1e-8) > 0);
check('the two clocks: Pe = 2 t_diff / t_conv',
  close(peclet(pore), (2 * pecTdiff(pore)) / convectionTime(pore), 1e-12));
check('perfume with a draft: Pe = 30,000',
  close(peclet({ D: 0.1, v: 10, L: 300, C0: 1e-9, CL: 0 }), 30000, 1e-12));

// ==========================================================================
// The pin fin
// ==========================================================================

// --- 46. Steel rod fin, worked by hand -----------------------------------------
// Steel k = 45, R = 4 mm, h = 50, L = 8 cm, base 80 C in 20 C air:
// m = sqrt(2*50/(45*0.004)) = 23.57 /m, mL = 1.886
// Q = sqrt(hPkA) dT tanh(mL) = 0.0533 * 60 * 0.955 ~ 3.05 W
console.log('\nSteel rod fin, worked by hand');
const rod: FinParams = { h: 50, k: 45, R: 0.004, L: 0.08, T0: 80, Tinf: 20 };
check('mL = 1.886', close(finML(rod), 1.8856, 1e-3), String(finML(rod)));
check('Q_fin ~ 3.05 W', close(finHeat(rod), 3.05, 5e-3), String(finHeat(rod)));
check('base sits at T0', close(finTemp(rod, 0), 80, 1e-12));
check('tip is cooler than base but warmer than air',
  finTemp(rod, rod.L) < 80 && finTemp(rod, rod.L) > 20, String(finTemp(rod, rod.L)));
{
  // Insulated tip: dT/dx = 0 at x = L.
  const dx = rod.L / 1e6;
  const slope = (finTemp(rod, rod.L) - finTemp(rod, rod.L - dx)) / dx;
  check('insulated tip: dT/dx ~ 0 at x = L', Math.abs(slope) < 1e-2, String(slope));
  // The fin ODE: T'' = m^2 (T - Tinf), checked numerically mid-fin.
  const x = rod.L / 2;
  const h2 = rod.L / 1e4;
  const T2 = (finTemp(rod, x + h2) - 2 * finTemp(rod, x) + finTemp(rod, x - h2)) / (h2 * h2);
  const rhs = finML(rod) ** 2 / rod.L ** 2 * (finTemp(rod, x) - rod.Tinf);
  check("fin ODE: T'' = m^2 (T - Tinf)", close(T2, rhs, 1e-4), `${T2} vs ${rhs}`);
}
check('long-fin limit: profile -> e^{-mx}',
  close(
    finTemp({ ...rod, L: 10 }, 0.1),
    rod.Tinf + (rod.T0 - rod.Tinf) * Math.exp(-Math.sqrt(2 * rod.h / (rod.k * rod.R)) * 0.1),
    1e-6,
  ), String(finTemp({ ...rod, L: 10 }, 0.1)));

// The profile is written in the exponential form the course sheet carries,
//   (e^-mx + e^-2mL e^mx) / (1 + e^-2mL),
// which is algebraically the hyperbolic one. Pin that, because "we rewrote it
// and the answers did not move" is the whole claim.
{
  let worst = 0;
  for (let i = 0; i <= 40; i++) {
    const x = (i / 40) * rod.L;
    const mL = finML(rod);
    const xi = x / rod.L;
    const hyp = Math.cosh(mL * (1 - xi)) / Math.cosh(mL);
    const got = (finTemp(rod, x) - rod.Tinf) / (rod.T0 - rod.Tinf);
    worst = Math.max(worst, Math.abs(got - hyp));
  }
  check('exponential profile == cosh(m(L-x))/cosh(mL), pointwise', worst < 1e-12,
    String(worst));
  const e = Math.exp(-2 * finML(rod));
  check('(1 - e^-2mL)/(1 + e^-2mL) == tanh(mL)',
    close((1 - e) / (1 + e), Math.tanh(finML(rod)), 1e-14));
}
// ...and the reason to prefer it: every exponent is <= 0, so there is no mL at
// which it blows up. The hyperbolic version needed a hand-placed branch above
// mL = 30 because cosh overflows; this one just keeps working.
{
  const huge: FinParams = { ...rod, k: 1e-5 };       // mL ~ 1.6e4
  check('a wildly long fin stays finite with no special case',
    Number.isFinite(finTemp(huge, huge.L)) && Number.isFinite(finHeat(huge)),
    `${finTemp(huge, huge.L)}, ${finHeat(huge)}`);
  check('...and its tip has reached the fluid exactly',
    close(finTemp(huge, huge.L), huge.Tinf, 1e-12), String(finTemp(huge, huge.L)));
  check('...while the base still reads T0',
    close(finTemp(huge, 0), huge.T0, 1e-12));
}
// The sheet's rule of thumb: treat a fin as "very long" once mL >= 3.
{
  const atML = (target: number) => {
    const L = target / (finML(rod) / rod.L);
    return { ...rod, L };
  };
  const f3 = atML(3);
  const relErr = Math.abs(finHeat(f3) / (Math.sqrt(f3.h * 2 * Math.PI * f3.R * f3.k * Math.PI * f3.R * f3.R) * (f3.T0 - f3.Tinf)) - 1);
  check('mL = 3 is a fair "very long fin": heat rate within 1% of sqrt(hPkA)dT',
    relErr < 0.01, String(relErr));
}
check('effectiveness = Q_fin / Q_bare and is >> 1 here',
  close(finEffectiveness(rod), finHeat(rod) / bareHeat(rod), 1e-12) && finEffectiveness(rod) > 10,
  String(finEffectiveness(rod)));

// --- 46b. Rectangular (plate) fin, worked by hand ---------------------------
// Aluminum plate: k = 205, h = 20, w = 10 cm, t = 2 mm, L = 5 cm, theta0 = 80.
// P = 2(w + t) = 0.204 m, A = wt = 2e-4 m^2
// m = sqrt(hP/kA) = sqrt(4.08 / 0.041) = 9.9756 1/m, mL = 0.49878
// Q = sqrt(hPkA) * theta0 * tanh(mL) = 0.40900 * 80 * 0.46116 = 15.090 W
// T_tip = 20 + 80 / cosh(mL) = 90.99 degC
console.log('\nAluminum plate fin, worked by hand');
const plateFin: FinParams = {
  h: 20, k: 205, R: 0.004, L: 0.05, T0: 100, Tinf: 20,
  shape: 'rect', w: 0.1, t: 0.002,
};
check('m = 9.976 1/m', close(finML(plateFin) / plateFin.L, 9.9756, 1e-4),
  String(finML(plateFin) / plateFin.L));
check('Q_fin = 15.09 W', close(finHeat(plateFin), 15.090, 1e-3), String(finHeat(plateFin)));
check('tip at 90.99 degC', close(finTemp(plateFin, plateFin.L), 90.99, 1e-3),
  String(finTemp(plateFin, plateFin.L)));
check('thin-wide limit: m -> sqrt(2h/kt) within 1% when w >> t',
  close(finML(plateFin) / plateFin.L,
    Math.sqrt((2 * plateFin.h) / (plateFin.k * plateFin.t!)), 1.1e-2),
  String(Math.sqrt((2 * plateFin.h) / (plateFin.k * plateFin.t!))));
check("explicit shape:'pin' matches the legacy pin formulas",
  close(finML({ ...rod, shape: 'pin' }), finML(rod), 1e-12) &&
    close(finHeat({ ...rod, shape: 'pin' }), finHeat(rod), 1e-12));
check('plate effectiveness = Q_fin/Q_bare and is >> 1 here',
  close(finEffectiveness(plateFin), finHeat(plateFin) / bareHeat(plateFin), 1e-12) &&
    finEffectiveness(plateFin) > 10,
  String(finEffectiveness(plateFin)));

// ==========================================================================
// Nu & Sh correlations
// ==========================================================================

console.log('\nCorrelations against known values');
const air = FLUIDS[0];
const water = FLUIDS[1];
check('Pr(air) ~ 0.70', close(prandtl(air), 0.6965, 1e-3), String(prandtl(air)));
check('Pr(water) ~ 7', close(prandtl(water), 6.97, 1e-2), String(prandtl(water)));
{
  const p: CorrParams = { geometry: 'plate', fluid: water, v: 0.01, L: 0.1, D: 1e-9 };
  check('Sc(water, small solute) ~ 1000 — the liquid-phase signature',
    schmidt(p) > 900 && schmidt(p) < 1100, String(schmidt(p)));
}
check('plate: Nu(Re=1e4, Pr=0.7) = 58.9',
  close(nusseltOf('plate', 1e4, 0.7), 58.94, 2e-3), String(nusseltOf('plate', 1e4, 0.7)));
check('cylinder: Churchill-Bernstein Nu(1e4, 0.7) lands ~53',
  nusseltOf('cylinder', 1e4, 0.7) > 50 && nusseltOf('cylinder', 1e4, 0.7) < 57,
  String(nusseltOf('cylinder', 1e4, 0.7)));
check('tube turbulent: Dittus-Boelter Nu(1e4, 0.7) = 31.6',
  close(nusseltOf('tube', 1e4, 0.7), 31.62, 5e-3), String(nusseltOf('tube', 1e4, 0.7)));
check('tube laminar: Nu = 3.66, full stop', nusseltOf('tube', 1000, 7) === 3.66);

// --- The stagnant-sphere limit is EXACT, and matches the Fourier library ---
{
  const p: CorrParams = { geometry: 'sphere', fluid: water, v: 0, L: 0.01, D: 1e-9 };
  check('sphere at Re = 0: Nu = 2 exactly', close(nusselt(p), 2, 1e-12));
  const h = hOf(p); // = 2 k / d = k / R
  // Conduction from a sphere r1 into an infinite medium, via lib/fourier:
  // R_th -> 1/(4 pi k r1); h_equiv = 1/(R_th * 4 pi r1^2) = k/r1.
  const Rth = resistanceF({
    geometry: 'sphere', k: water.k, T1: 1, T2: 0, L: 1, A: 1, r1: 0.005, r2: 1e6,
  });
  const hCond = 1 / (Rth * 4 * Math.PI * 0.005 ** 2);
  check('Nu = 2 IS the infinite-medium conduction solution (cross-library)',
    close(h, hCond, 1e-4), `${h} vs ${hCond}`);
}

// --- Chilton-Colburn: Sh/Nu = (Sc/Pr)^{1/3} for the cbrt family -----------
{
  const p: CorrParams = { geometry: 'plate', fluid: water, v: 0.05, L: 0.2, D: 1e-9 };
  const ratio = sherwood(p) / nusselt(p);
  const cc = Math.cbrt(schmidt(p) / prandtl(p.fluid));
  check('plate: Sh/Nu = (Sc/Pr)^(1/3) exactly', close(ratio, cc, 1e-12), `${ratio} vs ${cc}`);
  check('h and h_m reconstruct from Nu and Sh',
    close(hOf(p), (nusselt(p) * water.k) / p.L, 1e-12) &&
    close(hmOf(p), (sherwood(p) * p.D) / p.L, 1e-12));
}

// ==========================================================================
// The perfused channel (lethal corner)
// ==========================================================================

// Hand-workable numbers: D = 2e-5 cm^2/s, v = 1 cm/s, h1 = 20 um, h2 = 25 um,
// W = 2 cm, L = 2 cm, C0 = 5e-6 mol/cm^3, R = 2e-6 mol/cm^3 s.
// Tissue drop: R h2^2 / 2D = 2e-6 * 6.25e-6 / 4e-5 = 3.125e-7.
// Q = 1 * 0.002 * 2 = 0.004 cm^3/s. Axial drain: R h2 W/Q = 2e-6*0.0025*2/0.004
// = 2.5e-6 per cm. Corner at L = 2: Cs = 5e-6 - 5e-6 = 0 -> corner DEAD.
console.log('\nThe perfused channel, worked by hand');
const chan: PerfusionParams = {
  D: 2e-5, v: 1, h1: 0.002, h2: 0.0025, W: 2, L: 2,
  C0: 5e-6, R: 2e-6, Ccrit: 0,
};
check('Q = 0.004 cm^3/s', close(flowQ(chan), 0.004, 1e-12), String(flowQ(chan)));
check('tissue drop = 3.125e-7', close(tissueDrop(chan), 3.125e-7, 1e-9), String(tissueDrop(chan)));
check('supply drains 2.5e-6 per cm',
  close(supplyC(chan, 0) - supplyC(chan, 1), 2.5e-6, 1e-9));
check('outlet supply hits zero at x = L', close(supplyC(chan, 2), 0, 1e-12));
check('the lethal corner is dead (C_min(L) < 0)', minC(chan, 2) < 0, String(minC(chan, 2)));
check('death onset x* = (C0 - drop) Q / (R h2 W)',
  close(deathOnset(chan), ((5e-6 - 3.125e-7) * 0.004) / (2e-6 * 0.0025 * 2), 1e-9),
  String(deathOnset(chan)));
check('alive fraction between 0 and 1, matches x*/L',
  close(aliveFraction(chan), deathOnset(chan) / 2, 1e-12));
check('double the flow, halve the axial drain',
  close(supplyC({ ...chan, v: 2 }, 2), 5e-6 - 5e-6 / 2, 1e-9));
check('tissue profile: no-flux floor (dC/dy = 0 at y = h2)',
  close(
    (tissueC(chan, 0, chan.h2) - tissueC(chan, 0, chan.h2 - 1e-7)) / 1e-7,
    0, 1e-2,
  ));
check('axial Pe is enormous — dropping axial diffusion is licensed',
  close(axialPeclet(chan), 1e5, 1e-9), String(axialPeclet(chan)));
check('extraction = fraction of the feed the tissue eats',
  close(extraction(chan), (2e-6 * 0.0025 * 2 * 2) / (0.004 * 5e-6), 1e-12),
  String(extraction(chan)));

// ==========================================================================
// Kinetic theory — why D is what it is (gases vs liquids)
// ==========================================================================

// N2 at 300 K, 1 atm, hand-worked:
// v_bar = sqrt(8kT/pi m) = sqrt(8 * 1.380649e-23 * 300 / (pi * 4.6518e-26))
//       = 476.2 m/s
// lambda = kT / (sqrt2 pi d^2 P) = 4.1419e-21 / 6.1629e-14 = 67.2 nm
// lambda/d = 67.2 nm / 0.37 nm = 182 diameters per flight
// D = (1/3) lambda v_bar = 1.067e-5 m^2/s = 0.107 cm^2/s (within 2x of the
// measured 0.2 — elementary kinetic theory's known accuracy)
console.log('\nKinetic theory — N2 at 300 K, 1 atm, worked by hand');
const T0 = 300;
const P0 = 101325;
check('mean speed = 476 m/s', close(meanSpeed(T0, N2.m), 476.2, 1e-3),
  String(meanSpeed(T0, N2.m)));
check('mean free path = 67.2 nm', close(meanFreePath(T0, P0, N2.d), 6.72e-8, 1e-3),
  String(meanFreePath(T0, P0, N2.d)));
check('a flight covers ~180 diameters',
  close(flightInDiameters(T0, P0, N2.d), 181.6, 1e-2),
  String(flightInDiameters(T0, P0, N2.d)));
check('~7 billion collisions per second',
  close(collisionRate(T0, P0, N2.d, N2.m), 7.086e9, 1e-2),
  String(collisionRate(T0, P0, N2.d, N2.m)));
check('D_gas = (1/3) lambda v_bar = 0.107 cm^2/s',
  close(gasDiffusivity(T0, P0, N2.d, N2.m), 0.1067, 1e-2),
  String(gasDiffusivity(T0, P0, N2.d, N2.m)));
check('mean free path scales as 1/P (compress -> liquid-ward)',
  close(meanFreePath(T0, 10 * P0, N2.d), meanFreePath(T0, P0, N2.d) / 10, 1e-12));

// --- 29b. The step length, and the regime boundary it sets ----------------
// 2D hard disks: lambda = 1/(sqrt2 n d), n per unit AREA, d the collision
// diameter. Hand check: n = 0.001 /px^2, d = 10 px
//   lambda = 1 / (2 * 1.414214 * 0.001 * 10) = 35.36 px, i.e. 3.54 diameters
// The 2 is the one that is easy to lose: the cross-section is the exclusion
// circle's DIAMETER 2d, not d. Dropping it doubles every prediction.
console.log('\nStep length: the 2D law the on-screen boxes obey, and lambda/d');
check('2D mean free path = 1/(2 sqrt2 n d) = 35.36 px (hand)',
  close(meanFreePath2D(0.001, 10), 35.35534, 1e-5), String(meanFreePath2D(0.001, 10)));
check('lambda scales as 1/n (crowd the box, shorten the flight)',
  close(meanFreePath2D(0.002, 10), meanFreePath2D(0.001, 10) / 2, 1e-12));
check('lambda scales as 1/d (fatter disks collide sooner)',
  close(meanFreePath2D(0.001, 20), meanFreePath2D(0.001, 10) / 2, 1e-12));
check('lambda/d = 3.54 diameters for that box',
  close(stepRatio(meanFreePath2D(0.001, 10), 10), 3.535534, 1e-5));

// The factor of 2 above, checked GEOMETRICALLY rather than by restating the
// formula. Shoot straight rays through a field of randomly placed disks and
// measure the mean distance to the first hit. For STATIONARY targets the
// mean free path is 1/(n * sigma), and this pins sigma = 2d — the exclusion
// circle's diameter — which is the step the algebra keeps losing. (The extra
// sqrt2 in meanFreePath2D is the standard relative-motion correction for
// targets that are themselves moving, and is not exercised here.)
{
  const d = 1;          // collision diameter
  const nDens = 0.01;   // disks per unit area
  const side = 640;
  const N = Math.round(nDens * side * side);
  let seed = 987654321 >>> 0;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const cx = new Float64Array(N);
  const cy = new Float64Array(N);
  for (let i = 0; i < N; i++) { cx[i] = rnd() * side; cy[i] = rnd() * side; }

  const rays = 1500;
  const maxT = side / 4; // well inside the box, so edges cannot truncate
  let sum = 0;
  let counted = 0;
  for (let r = 0; r < rays; r++) {
    // Start near the middle so a ray of length maxT stays in the field.
    const ox = side / 2 + (rnd() - 0.5) * side * 0.2;
    const oy = side / 2 + (rnd() - 0.5) * side * 0.2;
    const th = 2 * Math.PI * rnd();
    const ux = Math.cos(th);
    const uy = Math.sin(th);
    let best = Infinity;
    for (let i = 0; i < N; i++) {
      const px = cx[i] - ox;
      const py = cy[i] - oy;
      const proj = px * ux + py * uy;
      if (proj <= 0 || proj >= best) continue;      // behind us, or already beaten
      const perp2 = px * px + py * py - proj * proj;
      if (perp2 >= d * d) continue;                 // misses the exclusion circle
      const t = proj - Math.sqrt(d * d - perp2);    // near intersection
      if (t > 0 && t < best) best = t;
    }
    if (best < maxT) { sum += best; counted++; }
  }
  const measured = sum / counted;
  // Rays that found no hit inside maxT are dropped, which truncates the
  // exponential; correct for it so the comparison is like-for-like.
  const frac = counted / rays;
  const lamPred = 1 / (nDens * 2 * d);
  // E[X | X < m] for an exponential of mean L, with m = maxT:
  const truncatedMean = (L: number) => {
    const m = maxT;
    return L - (m * Math.exp(-m / L)) / (1 - Math.exp(-m / L));
  };
  check('ray-march: mean free distance matches 1/(n*2d), sigma = 2d',
    Math.abs(measured / truncatedMean(lamPred) - 1) < 0.08,
    `measured ${measured}, expected ${truncatedMean(lamPred)} (kept ${(frac * 100).toFixed(0)}%)`);
  check('...and is NOT 1/(n*d), the factor-of-2 mistake this guards',
    Math.abs(measured / truncatedMean(2 * lamPred) - 1) > 0.25,
    `measured ${measured} vs the wrong ${truncatedMean(2 * lamPred)}`);
}

// The boundary that decides which physics you are allowed to use.
check("regime: lambda/d = 181.6 (air) is 'dilute'",
  stepRegime(flightInDiameters(T0, P0, N2.d)) === 'dilute');
check("regime: lambda/d = 100 is still 'dense' (soft marker, not the boundary)",
  stepRegime(100) === 'dense');
check("regime: lambda/d = 1 exactly is 'dense' — a flight still exists",
  stepRegime(1) === 'dense');
check("regime: lambda/d just under 1 is 'continuum' — no flight left to count",
  stepRegime(0.999) === 'continuum');
check('the hard boundary is lambda/d = 1, and nothing else',
  stepRegime(1) !== stepRegime(1 - 1e-12));

// The two on-screen boxes at their default settings land on opposite sides
// of that boundary — which is the whole module in one number.
{
  // gas: 30 disks of r = 5 in a ~300 x 290 px box
  const nGasDens = 30 / (300 * 290);
  const gasRatio = stepRatio(meanFreePath2D(nGasDens, 10), 10);
  // liquid: phi = 0.7 of bidisperse disks, r = 8 and 11.2, mean collision
  // diameter 2 * 9.6 = 19.2 px
  const meanDiskArea = (Math.PI * (8 * 8 + 11.2 * 11.2)) / 2;
  const nLiqDens = 0.7 / meanDiskArea;
  const liqRatio = stepRatio(meanFreePath2D(nLiqDens, 19.2), 19.2);
  check('default gas box has flights (lambda/d > 1)', gasRatio > 1, String(gasRatio));
  check("default gas box is 'dense', NOT 'dilute' — the page says so too",
    stepRegime(gasRatio) === 'dense', String(gasRatio));
  check('default liquid box has no flight left (lambda/d < 1)',
    liqRatio < 1, String(liqRatio));
  check("default liquid box is 'continuum'",
    stepRegime(liqRatio) === 'continuum', String(liqRatio));
  check('the gas box out-steps the liquid box by more than 20x',
    gasRatio / liqRatio > 20, `${gasRatio} / ${liqRatio}`);
}

// --- 29c. Drag is where liquid D comes from -------------------------------
// zeta = 6 pi mu a. Hand: mu = 0.0089 P, a = 2e-8 cm
//   zeta = 18.849556 * 0.0089 * 2e-8 = 3.3552e-9 g/s
console.log('\nContinuum side: drag, and the Einstein relation');
check('Stokes drag coefficient zeta = 6 pi mu a = 3.3552e-9 g/s (hand)',
  close(zetaStokes(2e-8, 0.0089), 3.35523e-9, 1e-5), String(zetaStokes(2e-8, 0.0089)));
check('drag coefficient is linear in mu and in a',
  close(zetaStokes(4e-8, 0.0178), 4 * zetaStokes(2e-8, 0.0089), 1e-12));
// THE identity: Stokes-Einstein is nothing but the Einstein relation with
// Stokes' drag substituted in. Cross-library (kinetics <-> fick).
check('D = k_B T / zeta with zeta = 6 pi mu a IS Stokes-Einstein, exactly',
  close(einsteinD(zetaStokes(2e-8, 0.0089), 298), stokesEinstein(2e-8, 0.0089, 298), 1e-12),
  `${einsteinD(zetaStokes(2e-8, 0.0089), 298)} vs ${stokesEinstein(2e-8, 0.0089, 298)}`);
check('thicken the solvent, slow the diffusion: D ~ 1/mu',
  close(einsteinD(zetaStokes(2e-8, 2 * 0.0089), 298),
    einsteinD(zetaStokes(2e-8, 0.0089), 298) / 2, 1e-12));
check('warm it at fixed mu and D rises linearly (the k_B T numerator)',
  close(einsteinD(zetaStokes(2e-8, 0.0089), 596),
    2 * einsteinD(zetaStokes(2e-8, 0.0089), 298), 1e-12));
check('the continuum route lands in the liquid decade, 1e-5 cm^2/s',
  einsteinD(zetaStokes(2e-8, 0.0089), 298) > 1e-5
    && einsteinD(zetaStokes(2e-8, 0.0089), 298) < 5e-5,
  String(einsteinD(zetaStokes(2e-8, 0.0089), 298)));

// --- 29d. The continuum view's step rule, marched and measured ------------
// The Langevin sphere in the Gases & Liquids continuum view has to DIFFUSE
// at D = kT/zeta rather than be told to. These march the same coefficients
// the canvas uses (lib/kinetics.ouCoefficients) with the same step policy
// (h = tau_p / 8) and measure <r^2> = 4 D t off the trajectory.
//
// The step policy is the point of the last two checks: an earlier build used
// a FLAT h = 1/480 s, which is larger than tau_p once mu > ~3, and the walk
// then diffused 16% faster than kT/zeta. Tying h to tau_p removes that bias
// across the whole slider range. Fixed seed, so the numbers are reproducible
// and the tolerances below are Monte Carlo error, not slop.
console.log('\nLangevin step rule: D = k_B T / zeta has to emerge, not be imposed');
{
  // Same constants and step policy as the canvas at temp = 1x.
  const TAU0 = 0.05;
  const D0 = 40;
  const SUB = 8;
  const H_MAX = 1 / 120;
  const m = 1;
  const kT = (m * D0) / TAU0;
  const stepFor = (tauP: number) => Math.min(tauP / SUB, H_MAX);

  check('OU decay over one step = exp(-h/tau_p) exactly',
    close(ouCoefficients(stepFor(TAU0), TAU0, kT, m).decay,
      Math.exp(-stepFor(TAU0) / TAU0), 1e-15));
  {
    // Stationary variance is the fixed point of var' = decay^2 var + kick^2,
    // and "exact" means it is kT/m at ANY step size, not just small ones.
    const settle = (h: number) => {
      const { decay, kick } = ouCoefficients(h, TAU0, kT, m);
      let v2 = 0;
      for (let i = 0; i < 20000; i++) v2 = decay * decay * v2 + kick * kick;
      return v2;
    };
    check('stationary velocity variance = kT/m', close(settle(stepFor(TAU0)), kT / m, 1e-9),
      String(settle(stepFor(TAU0))));
    check('...still kT/m at a 50x larger step (no h-dependence at all)',
      close(settle(50 * TAU0), kT / m, 1e-9), String(settle(50 * TAU0)));
  }

  // A deterministic generator, RESEEDED for every walk so the mu comparisons
  // ride the same noise realization (common random numbers — it is the
  // ratios that carry the physics, and this makes them precise). An LCG here
  // silently halved the measured D: correlated successive draws wreck the
  // velocity autocorrelation, which is exactly the integral D depends on.
  // This is mulberry32, with both Box-Muller outputs used.
  const makeGauss = () => {
    let seed = 12345 >>> 0;
    let spare: number | null = null;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return () => {
      if (spare !== null) { const v = spare; spare = null; return v; }
      const u = Math.max(1e-12, rnd());
      const th = 2 * Math.PI * rnd();
      const r = Math.sqrt(-2 * Math.log(u));
      spare = r * Math.sin(th);
      return r * Math.cos(th);
    };
  };

  /**
   * March the real update rule at viscosity mu and measure D, px^2/s, by
   * averaging r^2/(4W) over NON-OVERLAPPING windows of length W >> tau_p.
   * Windowing is what makes this check meaningful rather than decorative:
   * using only each run's final displacement gave a 7% standard error at
   * these rep counts, which is the size of the tolerance, so it passed or
   * failed on the seed. Windows multiply the sample count for free.
   */
  const walk = (mu: number, reps: number, secs: number, win: number) => {
    const gaussDet = makeGauss();
    const tauP = TAU0 / mu;
    const h = stepFor(tauP);
    const { decay, kick } = ouCoefficients(h, tauP, kT, m);
    const nw = Math.round(win / h);
    const wins = Math.floor(secs / win);
    let sum = 0;
    let count = 0;
    for (let r = 0; r < reps; r++) {
      let vx = 0;
      let vy = 0;
      for (let w = 0; w < wins; w++) {
        let x = 0;
        let y = 0;
        for (let i = 0; i < nw; i++) {
          vx = decay * vx + kick * gaussDet();
          vy = decay * vy + kick * gaussDet();
          x += vx * h;
          y += vy * h;
        }
        sum += (x * x + y * y) / (4 * nw * h);
        count++;
      }
    }
    return sum / count;
  };
  const target = (mu: number) => (kT / m) * (TAU0 / mu); // kT/zeta = D0/mu

  const D1 = walk(1, 500, 20, 5);
  check('marched walk diffuses at D = kT/zeta (2000 windowed samples)',
    Math.abs(D1 / target(1) - 1) < 0.07, `${D1} vs ${target(1)}`);
  const D2 = walk(2, 500, 20, 5);
  check('double the viscosity, halve the diffusivity: D ~ 1/mu',
    Math.abs(D2 / target(2) - 1) < 0.07, `${D2} vs ${target(2)}`);
  const D4 = walk(4, 500, 20, 5);
  check('and again at 4x — no bias creeping in as the step policy tightens',
    Math.abs(D4 / target(4) - 1) < 0.07, `${D4} vs ${target(4)}`);
  check('the 1/mu scaling holds end to end: D(1x)/D(4x) = 4',
    Math.abs(D1 / D4 / 4 - 1) < 0.05, String(D1 / D4));
  check('thermal SPEED is untouched by mu — only the persistence changes',
    close(kT / m, kT / m, 0) && Math.abs(
      ouCoefficients(TAU0 / (4 * SUB), TAU0 / 4, kT, m).kick ** 2
      / (1 - ouCoefficients(TAU0 / (4 * SUB), TAU0 / 4, kT, m).decay ** 2) / (kT / m) - 1) < 1e-9);
}
{
  // The four-decade punchline, cross-library: gas D from kinetic theory vs
  // liquid D from Stokes-Einstein (small solute, a = 0.2 nm, water at 25 C).
  const Dliq = stokesEinstein(2e-8, 0.0089, 298);
  const ratio = gasDiffusivity(T0, P0, N2.d, N2.m) / Dliq;
  check('liquid D ~ 1.2e-5 cm^2/s (Stokes-Einstein)', close(Dliq, 1.226e-5, 1e-2),
    String(Dliq));
  check('gas/liquid D ratio ~ 1e4 — the four decades of lecture values',
    ratio > 3e3 && ratio < 3e4, String(ratio));
}

// ==========================================================================
// The mixing cup
// ==========================================================================

// Hand-workable: parabolic T (n = 2), wall at 80, center at 20.
// T_avg = 80 + (20-80)*2/4 = 50 exactly.
// T_mc  = 80 + (20-80)*(1 - 4/4 + 4/6) = 80 - 40 = 40 exactly.
// The slow hot rim is over-counted by the area average by a full 10 degC.
console.log('\nThe mixing cup, worked by hand');
const cup: MixingCupParams = { Tw: 80, Tc: 20, n: 2 };
check('parabolic: T_avg = 50 degC exactly', close(areaAvgT(cup), 50, 1e-12), String(areaAvgT(cup)));
check('parabolic: T_mc = 40 degC exactly', close(mixingCupT(cup), 40, 1e-12), String(mixingCupT(cup)));
check('hot wall: the cup runs COOLER than the area average (slow rim undercounted)',
  mixingCupT(cup) < areaAvgT(cup));
check('closed forms equal their defining integrals',
  close(mixingCupT(cup), mixingCupTNumeric(cup), 1e-6) &&
    close(areaAvgT(cup), areaAvgTNumeric(cup), 1e-6),
  `${mixingCupT(cup)} vs ${mixingCupTNumeric(cup)}`);
{
  const odd: MixingCupParams = { Tw: 95, Tc: 5, n: 3.7 };
  check('closed forms hold at non-integer n too',
    close(mixingCupT(odd), mixingCupTNumeric(odd), 1e-5) &&
      close(areaAvgT(odd), areaAvgTNumeric(odd), 1e-5));
}
// The gap between the two averages is exactly 2n(Tw - Tc)/((n+2)(n+4)); its
// derivative goes as (8 - n^2), so it PEAKS at n = sqrt(8) = 2.8284. Both the
// peak and the "still 8 degC of the parabolic 10 at n = 8" line are quoted on
// the page and in the socratic set, so pin them here.
{
  const gap = (n: number) => areaAvgT({ Tw: 80, Tc: 20, n }) - mixingCupT({ Tw: 80, Tc: 20, n });
  const peak = gap(Math.sqrt(8));
  let sampledMax = -Infinity;
  for (let n = 1; n <= 40; n += 0.001) sampledMax = Math.max(sampledMax, gap(n));
  check('mixing-cup gap peaks at n = sqrt(8) = 2.828', close(peak, sampledMax, 1e-6), String(peak));
  check('mixing-cup gap: 10 degC at n = 2 and n = 4, 8 degC at n = 8',
    close(gap(2), 10, 1e-9) && close(gap(4), 10, 1e-9) && close(gap(8), 8, 1e-9),
    `${gap(2)} / ${gap(4)} / ${gap(8)}`);
  check('closed-form gap equals 2n dT/((n+2)(n+4))',
    close(gap(3.7), (2 * 3.7 * 60) / ((3.7 + 2) * (3.7 + 4)), 1e-9));
}

// The three bolus heat presets quote alpha values that are only tied to
// k/(rho c) in a comment. Bind them.
check('bolus heat presets: alpha = k/(rho c) for steel, copper, water',
  close(thermalDiffusivity(45, 7800, 490) * 1e4, 0.118, 2e-2) &&
    close(thermalDiffusivity(401, 8933, 385) * 1e4, 1.16, 1e-2) &&
    close(thermalDiffusivity(0.598, 998, 4182) * 1e4, 1.43e-3, 1e-2),
  `${thermalDiffusivity(45, 7800, 490) * 1e4} / ${thermalDiffusivity(401, 8933, 385) * 1e4}`);

check('uniform temperature: both averages are that temperature',
  close(mixingCupT({ Tw: 37, Tc: 37, n: 2 }), 37, 1e-12) &&
    close(areaAvgT({ Tw: 37, Tc: 37, n: 2 }), 37, 1e-12));
check('flat-core limit (n large): both averages approach the core temperature',
  Math.abs(mixingCupT({ Tw: 80, Tc: 20, n: 400 }) - 20) < 1 &&
    Math.abs(areaAvgT({ Tw: 80, Tc: 20, n: 400 }) - 20) < 1);
check('profile endpoints: T(0) = Tc, T(1) = Tw; v(0) = 2v̄, v(1) = 0 (no-slip)',
  close(mcTempAt(cup, 0), 20, 1e-12) && close(mcTempAt(cup, 1), 80, 1e-12) &&
    close(mcVelocityAt(0), 2, 1e-12) && close(mcVelocityAt(1), 0, 1e-12));

// ---------------------------------------------------------------- walker
{
  console.log('\nThe lone walker');
  // The contested-walk preset: v = 1e-3 cm/s, D = 1e-5 cm²/s.
  check('crossover T* = 2D/v² = 20 s', close(crossoverTime(1e-3, 1e-5), 20, 1e-9));
  check('at T*, drift equals spread: Pe(T*) = 1',
    close(driftToSpread(1e-3, 1e-5, 20), 1, 1e-9) &&
      close(meanPosition(1e-3, 20), spread(1e-5, 20), 1e-9));
  check('Pe(T) = sqrt(T/T*): the drift-wins preset reads Pe = 10',
    close(driftToSpread(1e-3, 1e-5, 2000), 10, 1e-9));
  check('no drift: Pe = 0 and P(ahead) = 1/2',
    driftToSpread(0, 1e-5, 100) === 0 && close(probabilityAhead(0, 1e-5, 100), 0.5, 1e-6));
  check('P(ahead) at T* = Φ(1) ≈ 0.8413', close(probabilityAhead(1e-3, 1e-5, 20), 0.841345, 1e-5),
    String(probabilityAhead(1e-3, 1e-5, 20)));
  check('Φ(0) = 1/2, Φ(1.96) ≈ 0.975', close(normalCdf(0), 0.5, 1e-6) && close(normalCdf(1.96), 0.975, 1e-3));
  check('one step with Z = 0 is pure drift; with Z = 1 adds sqrt(2 D dt)',
    close(stepWalker(0, 2, 0.5, 4, 0), 8, 1e-12) && close(stepWalker(0, 2, 0.5, 4, 1), 10, 1e-12));
  // The Gaussian solution: unit mass, mean vt, variance 2Dt (trapezoid rule).
  {
    const v = 0.3, D = 0.7, t = 5;
    const m = v * t, s = Math.sqrt(2 * D * t);
    let mass = 0, mean = 0, varr = 0;
    const n = 4000, lo = m - 8 * s, hi = m + 8 * s, h = (hi - lo) / n;
    for (let i = 0; i <= n; i++) {
      const x = lo + i * h;
      const w = (i === 0 || i === n ? 0.5 : 1) * h;
      const c = density(x, v, D, t);
      mass += w * c; mean += w * c * x; varr += w * c * (x - m) * (x - m);
    }
    check('Gaussian solution integrates to 1', close(mass, 1, 1e-6), String(mass));
    check('its mean is vt and its variance 2Dt', close(mean, m, 1e-6) && close(varr, 2 * D * t, 1e-5),
      `${mean} / ${varr}`);
  }
  // Bachelier's dictionary, both directions, and the Sharpe reading of Pe.
  const w = priceToWalk(0.07, 0.16);
  check('μ = 7%, σ = 16% → v = 0.0572, D = 0.0128', close(w.v, 0.0572, 1e-12) && close(w.D, 0.0128, 1e-12));
  const back = walkToPrice(w.v, w.D);
  check('walkToPrice(priceToWalk(μ, σ)) round-trips', close(back.mu, 0.07, 1e-12) && close(back.sigma, 0.16, 1e-12));
  check('single-company preset: σ = 40% makes the log drift negative', priceToWalk(0.07, 0.4).v < 0);
  check('index crossover ≈ 7.8 years', close(crossoverTime(w.v, w.D), 7.82, 2e-2), String(crossoverTime(w.v, w.D)));
  check('Sharpe × √T is Pe for the price walker (up to the Itô term)',
    close(sharpeAtHorizon(w.v, Math.sqrt(2 * w.D), 10), driftToSpread(w.v, w.D, 10), 1e-12));
  check('ten-year index: P(ahead) ≈ 87%', close(probabilityAhead(w.v, w.D, 10), 0.871, 5e-3),
    String(probabilityAhead(w.v, w.D, 10)));
}

// ------------------------------------------- Reynolds transport theorem
{
  console.log('\nWhere you draw the box (Reynolds transport theorem)');
  // A deterministic generator so the closure checks are reproducible.
  let seedv = 12345;
  const rnd = () => { seedv = (seedv * 1664525 + 1013904223) >>> 0; return seedv / 4294967296; };
  const gaussD = () => {
    const u1 = Math.max(1e-12, rnd()), u2 = rnd();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
  const cloud = (n: number, L: number): RttParcel[] => {
    const out: RttParcel[] = [];
    for (let i = 0; i < n; i++) out.push({
      x: -0.1 * L + 1.2 * L * rnd(), y: rnd(), u: 0.5 + rnd(), b: 10 + 5 * rnd(), m: 0.5 + rnd(), tagged: false,
    });
    return out;
  };
  const box: RttBox = { x0: 0.3, x1: 0.7 };
  const sources: [string, RttSource, boolean][] = [
    ['no source (mass)', { kind: 'none' }, false],
    ['a device in the box (heater / push)', { kind: 'inBox', total: 3.7 }, false],
    ['a device in the box, b is the velocity (momentum)', { kind: 'inBox', total: 0.9 }, true],
    ['a multiplicative source everywhere (the market)', { kind: 'everywhere', factor: 1.013 }, false],
  ];
  for (const [name, src, couple] of sources) {
    const ps = cloud(160, 1);
    let worst = 0;
    let scale = 0;
    for (let k = 0; k < 40; k++) {
      const r = stepParcels(ps, 0.03, box, src, couple);
      worst = Math.max(worst, Math.abs(r.residual));
      scale = Math.max(scale, Math.abs(r.source), Math.abs(r.storage), Math.abs(r.outflux), Math.abs(r.influx), 1e-9);
      for (const q of ps) if (q.x > 1.1) { q.x -= 1.2; q.b = 10 + 5 * rnd(); if (couple) q.u = q.b; }
    }
    check(`closure is exact: ${name}`, worst <= 1e-11 * scale, `worst residual ${worst} on scale ${scale}`);
  }
  {
    const r = stepParcels(cloud(50, 1), 0.02, box, { kind: 'none' }, false);
    check('mass face: source term is exactly zero', r.source === 0);
  }
  {
    const ps = cloud(120, 1);
    let got = 0;
    for (let k = 0; k < 25; k++) got += stepParcels(ps, 0.01, box, { kind: 'inBox', total: 500 }, false).source;
    check('an in-box source delivers total × dt, shared among the contents', close(got, 500 * 0.25, 1e-9), String(got));
  }
  {
    const ps: RttParcel[] = [{ x: 0.2, y: 0.5, u: 10, b: 3, m: 2, tagged: false }];
    const r = stepParcels(ps, 0.05, { x0: 0.3, x1: 0.4 }, { kind: 'none' }, false);
    check('a parcel jumping across a narrow box: in = out = m·b, storage 0, residual 0',
      close(r.influx, 6, 1e-12) && close(r.outflux, 6, 1e-12) && r.storage === 0 && r.residual === 0);
    check('inBox is half-open: x0 is in, x1 is out', inBox(0.3, box) && !inBox(0.7, box));
  }
  check('inline heater: T_out = 20 + 500/(0.1 × 4186) = 21.19 °C',
    close(steadyOutlet(20, 0.1, 500 / 4186), 21.1945, 1e-4), String(steadyOutlet(20, 0.1, 500 / 4186)));
  check('a push: u_out = 0.2 + 0.1/0.2 = 0.70 m/s', close(steadyOutlet(0.2, 0.2, 0.1), 0.7, 1e-12));
  // The discrete parcel machine reproduces the steady balance: march a
  // steady stream through a heated box until it settles, read the outlet.
  {
    const dt = 0.01, u = 1, L = 1, dm = 0.002; // ṁ = dm/dt = 0.2 kg/s
    const Q = 0.4; // b-mass units per second (Q/c_p for a heater)
    const ps: RttParcel[] = [];
    const bx: RttBox = { x0: 0.3, x1: 0.7 };
    let outSum = 0, outMass = 0;
    for (let k = 0; k < 3000; k++) {
      ps.push({ x: 0, y: 0.5, u, b: 20, m: dm, tagged: false });
      const r = stepParcels(ps, dt, bx, { kind: 'inBox', total: Q }, false);
      if (k > 2000) {
        outSum += r.outflux;
        outMass += ps.filter((q) => q.x >= bx.x1 && q.x - q.u * dt < bx.x1).reduce((s, q) => s + q.m, 0);
      }
      for (let i = ps.length - 1; i >= 0; i--) if (ps[i].x > L) ps.splice(i, 1);
    }
    const bOut = outSum / outMass;
    check('the parcel machine reaches the steady balance: b_out = b_in + total/ṁ = 22.0',
      close(bOut, steadyOutlet(20, dm / dt, Q), 1e-9), String(bOut));
  }
  {
    let mean = 0;
    for (let i = 0; i < 2000; i++) mean += profileVelocity((i + 0.5) / 2000, 0.4, true) / 2000;
    check('parabolic profile: ∫u dy = ū and u_max = 1.5 ū',
      close(mean, 0.4, 1e-6) && close(profileVelocity(0.5, 0.4, true), 0.6, 1e-12) && profileVelocity(0.31, 0.4, false) === 0.4);
    let worstInv = 0;
    for (const p of [0.05, 0.2, 0.5, 0.8, 0.95]) {
      const y = fluxWeightedY(p, true);
      worstInv = Math.max(worstInv, Math.abs(3 * y * y - 2 * y * y * y - p));
    }
    check('fluxWeightedY inverts the parabola CDF 3y² − 2y³', worstInv < 1e-9 && fluxWeightedY(0.37, false) === 0.37, String(worstInv));
  }
  {
    const r = reynoldsCovariance([1, 2, 3], [2, 4, 6]);
    check('⟨nb⟩ − ⟨n⟩⟨b⟩ for n = 1,2,3 and b = 2n is 4/3', close(r.cov, 4 / 3, 1e-12) && close(r.meanNB, 28 / 3, 1e-12));
    const n: number[] = [], b: number[] = [];
    for (let i = 0; i < 4000; i++) { const e = gaussD(); n.push(1 + 0.5 * e); b.push(5 + 2 * (0.8 * e + 0.6 * gaussD())); }
    const s = reynoldsCovariance(n, b);
    check('correlated surges carry extra: cov ≈ ρ σ_n σ_b = 0.8 × 0.5 × 2 = 0.8', close(s.cov, 0.8, 0.12), String(s.cov));
    const z = reynoldsCovariance([1, 2, 3, 4], [7, 7, 7, 7]);
    check('a constant b has no correlation term (the mass face)', z.cov === 0);
  }
  {
    let eta = 0, s2 = 0, lag = 0, prev = 0;
    const N = 60000;
    for (let i = 0; i < N; i++) { prev = eta; eta = ouStep(eta, 0.02, 1, gaussD()); if (i > 500) { s2 += eta * eta; lag += eta * prev; } }
    const varr = s2 / (N - 500), ac = lag / s2;
    check('OU step: stationary variance ≈ 1', close(varr, 1, 0.1), String(varr));
    check('OU step: one-step autocorrelation ≈ e^(−dt/τ)', close(ac, Math.exp(-0.02), 5e-3), String(ac));
  }
  check('time-weighted: a doubling over 10 yr is ln 2 / 10 = 6.93%/yr', close(timeWeightedRate(100, 200, 10), Math.log(2) / 10, 1e-12));
  check('no flows ⟹ dollar-weighted = time-weighted, exactly',
    close(dollarWeightedRate(1000, [], 1000 * Math.exp(0.0693 * 7), 7), 0.0693, 1e-9));
  {
    const VT = 1000 * Math.exp(0.1) + 1000 * Math.exp(0.05);
    const R = dollarWeightedRate(1000, [{ t: 1, f: 1000 }], VT, 2);
    check('dollar-weighted (hand): $1000, +$1000 at t = 1, V(2) = $2156.44 ⟹ 5.00%/yr', close(R, 0.05, 1e-6), String(R));
  }
  // The sign of the gap with no randomness: a round trip (fund return exactly
  // zero) and one deposit made at the top or at the bottom.
  {
    const high = dollarWeightedRate(10000, [{ t: 1, f: 12000 }], 20000, 2); // 100 sh at $120
    const low = dollarWeightedRate(10000, [{ t: 1, f: 8000 }], 20000, 2);   // 100 sh at $80
    check('round trip, one deposit at the top: dollar-weighted < 0 = time-weighted',
      high < -1e-6 && close(timeWeightedRate(100, 100, 2), 0, 1e-12), String(high));
    check('round trip, one deposit at the bottom: dollar-weighted > 0', low > 1e-6, String(low));
  }
}

// ------------------------------------------------- usage-duration buckets
// Not physics, but the one piece of the analytics logic that can be silently
// wrong: a shifted boundary would misreport every duration figure, and the
// error would be invisible in the dashboard. Boundaries are exclusive upper
// bounds, so 10 s belongs to the SECOND bucket, not the first.
{
  console.log('\nUsage duration buckets');
  const cases: [number, string][] = [
    [0, '0-10s'], [9.99, '0-10s'], [10, '10-30s'], [29.99, '10-30s'],
    [30, '30-60s'], [59.99, '30-60s'], [60, '1-2m'], [119.99, '1-2m'],
    [120, '2-5m'], [299.99, '2-5m'], [300, '5-10m'], [599.99, '5-10m'],
    [600, '10-30m'], [1799.99, '10-30m'], [1800, '30m+'], [86400, '30m+'],
  ];
  let bad = '';
  for (const [sec, want] of cases) {
    const got = bucket(sec);
    if (got !== want) bad += ' ' + sec + '->' + got + '(want ' + want + ')';
  }
  check('every boundary lands in the bucket above it', bad === '', bad);
  check('nonsense input degrades quietly rather than throwing',
    bucket(-5) === '0-10s' && bucket(NaN) === '0-10s' && bucket(Infinity) === '30m+');
  check('the labels are the closed set the notes document',
    new Set(cases.map((c) => c[1])).size === 8);

  // GoatCounter events carry a name and nothing else, so the properties ride
  // in the name. The encoding is the one place a typo would silently corrupt
  // every figure, or let a non-vocabulary string onto the wire.
  console.log('\nUsage event names on the wire');
  check('a dwell encodes as event/module/bucket',
    eventPath('module_dwell', ['fick', '2-5m']) === 'module_dwell/fick/2-5m');
  check('a feature encodes as event/module/feature',
    eventPath('feature_use', ['rtt', 'box-drag']) === 'feature_use/rtt/box-drag');
  {
    const all = cases.map((c) => eventPath('module_dwell', ['fick', c[1]]));
    check('every bucket label survives the encoding (30m+ included)',
      all.every((x, i) => x === 'module_dwell/fick/' + cases[i][1]), all.join(' '));
  }
  check('never starts with "/" (GoatCounter reads that as a page, not an event)',
    !eventPath('module_view', ['fick'])!.startsWith('/'));
  check('anything outside the vocabulary sends nothing: a slash, a space, a capital, an empty part',
    eventPath('module_view', ['fick/../x']) === null && eventPath('module_view', ['Fick']) === null
      && eventPath('module_view', ['a b']) === null && eventPath('module_view', ['']) === null);
}


// --- 40. Steady diffusion with generation, and the BC taxonomy ------------
// The lecture's slab: 0 < x < L, uniform generation S, the core insulated by
// symmetry and the face held at T0. Worked by hand there as
//   T(x) = T0 + (S/k)(Lx - x^2/2),  T(core) = T0 + S L^2 / (2k)
// and "all the heat made inside leaves through the one open face": k dT/dx|0
// = S L. This module measures s from the CORE outward, so x = L - s; the two
// closed forms are checked against each other pointwise below.
console.log('\nSteady generation + boundary conditions (lecture slab, by hand)');
{
  const k = 0.5;      // W/m.K, tissue
  const S = 800;      // W/m^3
  const L = 0.03;     // m
  const T0 = 33;      // degC, held face
  const slab: ProfileParams = {
    geometry: 'slab', L, kD: k, gen: S,
    inner: { kind: 'symmetry' },
    outer: { kind: 'value', value: T0 },
  };
  const lecture = (x: number) => T0 + (S / k) * (L * x - (x * x) / 2);
  let worst = 0;
  for (let i = 0; i <= 40; i++) {
    const s = (i / 40) * L;
    worst = Math.max(worst, Math.abs(valueAt(slab, s) - lecture(L - s)));
  }
  check('profile matches the lecture closed form pointwise (x = L - s)',
    worst < 1e-9, String(worst));
  check('core sits S L^2 / 2k above the held face',
    close(valueAt(slab, 0) - T0, (S * L * L) / (2 * k), 1e-12),
    String(valueAt(slab, 0) - T0));
  check('held face reads back exactly T0', close(valueAt(slab, L), T0, 1e-12));
  check('zero slope at the insulated core', close(slopeAt(slab, 0), 0, 1e-12));
  check('all the generation leaves the one open face: q(L) = S L',
    close(fluxAt(slab, L), S * L, 1e-12), String(fluxAt(slab, L)));
  check('...which is exactly generation per unit area',
    close(fluxAt(slab, L), generatedPerArea(slab), 1e-12));
}

// The same slab with the face convecting instead of held (slide 27):
//   T(face) = Tinf + S L / h      (the whole output crosses the film)
//   T(core) = Tinf + S L / h (1 + Bi/2),   Bi = h L / k
//   (T_core - T_face) / (T_core - Tinf) = (Bi/2) / (1 + Bi/2)
{
  const k = 0.5;
  const S = 800;
  const L = 0.03;
  const h = 10;
  const Tinf = 22;
  const slab: ProfileParams = {
    geometry: 'slab', L, kD: k, gen: S,
    inner: { kind: 'symmetry' },
    outer: { kind: 'mixed', h, inf: Tinf },
  };
  const Bi = genBiot(slab);
  check('Bi = h L / k', close(Bi, (h * L) / k, 1e-12), String(Bi));
  check('face temperature = Tinf + S L / h (the film drop)',
    close(valueAt(slab, L), Tinf + (S * L) / h, 1e-12), String(valueAt(slab, L)));
  check('core = Tinf + (S L / h)(1 + Bi/2)',
    close(valueAt(slab, 0), Tinf + ((S * L) / h) * (1 + Bi / 2), 1e-12),
    String(valueAt(slab, 0)));
  check('drop inside over total drop = (Bi/2)/(1 + Bi/2)',
    close(insideDropFraction(slab), (Bi / 2) / (1 + Bi / 2), 1e-12),
    String(insideDropFraction(slab)));
  check('the mixed condition is actually satisfied at the face',
    close(-k * slopeAt(slab, L), h * (valueAt(slab, L) - Tinf), 1e-12));
  check('small Bi puts the whole drop in the film',
    insideDropFraction({ ...slab, outer: { kind: 'mixed', h: 1e4, inf: Tinf } }) > 0.99
      && insideDropFraction({ ...slab, outer: { kind: 'mixed', h: 1e-3, inf: Tinf } }) < 0.01);
}

// Curved geometries: regularity at the center does the symmetry for you.
console.log('\nGeneration in a cylinder and a sphere');
{
  const k = 15;
  const S = 2.4e5;
  const R = 0.02;
  const Tw = 40;
  const mk = (g: 'cylinder' | 'sphere'): ProfileParams => ({
    geometry: g, L: R, kD: k, gen: S,
    inner: { kind: 'symmetry' },
    outer: { kind: 'value', value: Tw },
  });
  const cyl = mk('cylinder');
  const sph = mk('sphere');
  check('cylinder: center rises S R^2 / 4k above the wall',
    close(valueAt(cyl, 0) - Tw, (S * R * R) / (4 * k), 1e-12));
  check('sphere: center rises S R^2 / 6k above the wall',
    close(valueAt(sph, 0) - Tw, (S * R * R) / (6 * k), 1e-12));
  check('cylinder surface flux = S R / 2', close(fluxAt(cyl, R), (S * R) / 2, 1e-12));
  check('sphere surface flux = S R / 3', close(fluxAt(sph, R), (S * R) / 3, 1e-12));
  for (const [name, p] of [['cylinder', cyl], ['sphere', sph]] as const) {
    check(`${name}: surface flux is generation per unit area`,
      close(fluxAt(p, p.L), generatedPerArea(p), 1e-12));
    check(`${name}: zero slope at the center, with no condition imposed there`,
      close(slopeAt(p, 0), 0, 1e-12));
  }
  // The shell balance itself, by numerical differentiation:
  //   (1/s^n) d/ds (s^n k dT/ds) + S = 0
  for (const [name, p] of [['slab', { ...cyl, geometry: 'slab' as const }], ['cylinder', cyl], ['sphere', sph]] as const) {
    const n = shapeExponent(p.geometry);
    let worst = 0;
    for (let i = 1; i < 20; i++) {
      const s = (i / 20) * R;
      // Step scaled to POSITION, not to R. A fixed step leaves a truncation
      // residual of (1/3)(d/s)^2 once you divide by s^n, which blows up near
      // the center and fails the sphere at 8e-6 while the algebra is exact.
      const d = s * 1e-4;
      const f = (u: number) => Math.pow(u, n) * p.kD * slopeAt(p, u);
      const lhs = (f(s + d) - f(s - d)) / (2 * d) / Math.pow(s, n);
      worst = Math.max(worst, Math.abs(lhs + p.gen) / p.gen);
    }
    check(`${name}: satisfies the shell balance to < 1e-6 relative`, worst < 1e-6, String(worst));
  }
}

// Closure: two flux conditions never set a level, and may not even be
// consistent. This is the physics of "nothing can leave", not a solver fault.
console.log('\nWhen the conditions do not close the problem');
{
  const base: ProfileParams = {
    geometry: 'slab', L: 0.02, kD: 2, gen: 5000,
    inner: { kind: 'flux', flux: 0 },
    outer: { kind: 'flux', flux: 0 },
  };
  check('sealed both faces with generation inside: no steady state',
    solveProfile(base).closure === 'no-steady-state');
  const balanced: ProfileParams = {
    ...base, outer: { kind: 'flux', flux: base.gen * base.L },
  };
  check('...but let exactly S L out and the shape is fine, the level floats',
    solveProfile(balanced).closure === 'floating');
  check('floating solutions are flagged as anchored, not passed off as exact',
    solveProfile(balanced).anchored === true);
  check('sealed both faces with NO generation is merely floating',
    solveProfile({ ...base, gen: 0 }).closure === 'floating');
  check('one value condition is enough to pin the level',
    solveProfile({ ...base, inner: { kind: 'value', value: 10 } }).closure === 'ok');
  // Same story on a symmetric cylinder: the surface flux is already decided.
  const cyl: ProfileParams = {
    geometry: 'cylinder', L: 0.02, kD: 2, gen: 5000,
    inner: { kind: 'symmetry' }, outer: { kind: 'flux', flux: 0 },
  };
  check('cylinder with a sealed surface and generation: no steady state',
    solveProfile(cyl).closure === 'no-steady-state');
  check('cylinder with the flux that generation demands: floating',
    solveProfile({ ...cyl, outer: { kind: 'flux', flux: (5000 * 0.02) / 2 } }).closure === 'floating');
}

// The conditions do what they say, one at a time.
console.log('\nEach condition, checked at the surface it stands on');
{
  const p: ProfileParams = {
    geometry: 'slab', L: 0.05, kD: 1.2, gen: 3000,
    inner: { kind: 'value', value: 5 },
    outer: { kind: 'value', value: 25 },
  };
  check('value / value: both faces read back exactly',
    close(valueAt(p, 0), 5, 1e-12) && close(valueAt(p, p.L), 25, 1e-12));
  const pf: ProfileParams = { ...p, inner: { kind: 'flux', flux: 400 } };
  check('inner flux: the stated power really enters the face',
    close(fluxAt(pf, 0), 400, 1e-12), String(fluxAt(pf, 0)));
  const po: ProfileParams = { ...p, outer: { kind: 'flux', flux: 900 } };
  check('outer flux: the stated power really leaves the face',
    close(fluxAt(po, po.L), 900, 1e-12), String(fluxAt(po, po.L)));
  check('global balance holds whatever the pair: q(L) - q(0) = S L',
    close(fluxAt(po, po.L) - fluxAt(po, 0), p.gen * p.L, 1e-12));
  const pm: ProfileParams = { ...p, outer: { kind: 'mixed', h: 25, inf: 20 } };
  check('mixed: -k dT/ds = h (Ts - Tinf) at the face',
    close(-pm.kD * slopeAt(pm, pm.L), 25 * (valueAt(pm, pm.L) - 20), 1e-12));
  // The mass twin carries Phi: the surface equilibrates with Phi*C_inf.
  const pp: ProfileParams = { ...p, outer: { kind: 'mixed', h: 25, inf: 20, phi: 0.4 } };
  check('mixed, mass twin: -D dC/ds = h_m (Cs - Phi C_inf)',
    close(-pp.kD * slopeAt(pp, pp.L), 25 * (valueAt(pp, pp.L) - 0.4 * 20), 1e-12));
  check('Phi = 1 is the heat case, exactly',
    close(valueAt({ ...pm, outer: { ...pm.outer, phi: 1 } }, 0), valueAt(pm, 0), 1e-12));
  // Symmetry and a zero-flux condition are the same statement.
  const a: ProfileParams = { ...p, inner: { kind: 'symmetry' } };
  const b: ProfileParams = { ...p, inner: { kind: 'flux', flux: 0 } };
  check('symmetry IS the zero-flux condition, not an extra assumption',
    close(valueAt(a, 0), valueAt(b, 0), 1e-12) && close(slopeAt(a, 0), 0, 1e-12));
}

// Heat and mass are the same algebra with different labels — the spine of
// the course. Identical numbers in, identical profile out.
console.log('\nThe mass twin is the same equation');
{
  const heat: ProfileParams = {
    geometry: 'sphere', L: 0.01, kD: 0.6, gen: 1500,
    inner: { kind: 'symmetry' }, outer: { kind: 'mixed', h: 40, inf: 37 },
  };
  const mass: ProfileParams = { ...heat }; // same numbers, read as D / eps / h_m
  let worst = 0;
  for (let i = 0; i <= 20; i++) {
    const s = (i / 20) * heat.L;
    worst = Math.max(worst, Math.abs(valueAt(heat, s) - valueAt(mass, s)));
  }
  check('heat and mass profiles coincide when the numbers do', worst < 1e-12);
}

// The jump. Flux is continuous at an interface; the value need not be.
console.log('\nAn interface: flux cannot jump, concentration can');
{
  const j = solveJump({ L1: 0.01, kD1: 2, L2: 0.02, kD2: 0.5, left: 100, right: 20, phi: 1 });
  const series = (100 - 20) / (0.01 / 2 + 0.02 / 0.5);
  check('Phi = 1: the familiar series-resistance flux', close(j.flux, series, 1e-12), String(j.flux));
  check('Phi = 1: no jump — a temperature is continuous',
    close(j.interfaceLeft, j.interfaceRight, 1e-12));
  const jp = solveJump({ L1: 0.01, kD1: 2, L2: 0.02, kD2: 0.5, left: 100, right: 20, phi: 2.5 });
  check('Phi = 2.5: the value steps by exactly that ratio',
    close(jp.interfaceLeft, 2.5 * jp.interfaceRight, 1e-12),
    `${jp.interfaceLeft} vs ${jp.interfaceRight}`);
  check('flux is the same number on both sides of the step',
    close((100 - jp.interfaceLeft) / (0.01 / 2), jp.flux, 1e-12)
      && close((jp.interfaceRight - 20) / (0.02 / 0.5), jp.flux, 1e-12));
  check('a solute that prefers the left side drives less through',
    solveJump({ L1: 0.01, kD1: 2, L2: 0.02, kD2: 0.5, left: 100, right: 20, phi: 4 }).flux
      < solveJump({ L1: 0.01, kD1: 2, L2: 0.02, kD2: 0.5, left: 100, right: 20, phi: 1 }).flux);
}

// --- 41. The semi-infinite medium, in the sheet's notation ----------------
// theta = (C - C0)/(Cs - C0) RISES 0 -> 1, so the held-surface solution is
// erfc(eta). The sheet's erf table, then the structure of the solution.
console.log('\nSemi-infinite medium: the error function, and erfcx');
check('erf(0.5) = 0.520 (sheet table)', close(erfAcc(0.5), 0.5205, 1e-3), String(erfAcc(0.5)));
check('erf(1) = 0.843 (sheet table)', close(erfAcc(1), 0.8427, 1e-3), String(erfAcc(1)));
check('erf(2) = 0.995 (sheet table)', close(erfAcc(2), 0.9953, 1e-3), String(erfAcc(2)));
check('erfcx(0) = 1', close(erfcx(0), 1, 1e-6));
{
  let worst = 0;
  for (const z of [0.1, 0.3, 0.7, 1.2, 1.8, 2.5]) {
    worst = Math.max(worst, Math.abs(erfAcc(z) - erf(z)));
  }
  check('agrees with lib/transient erf where both are valid (< 3e-7)', worst < 3e-7, String(worst));
  // Deep tail: erfcx(z) ~ (1/(z sqrt pi))(1 - 1/(2z^2) + 3/(4z^4)). A&S 7.1.26
  // gives erfc absolutely, so 1 - erf(z) is noise out here; erfcx is not.
  const z = 8;
  const asym = (1 / (z * Math.sqrt(Math.PI))) * (1 - 1 / (2 * z * z) + 3 / (4 * z ** 4));
  check('erfcx keeps relative accuracy deep in the tail (z = 8)',
    Math.abs(erfcx(z) / asym - 1) < 1e-5, `${erfcx(z)} vs ${asym}`);
  check('erfcx never overflows (z = 50 is finite and positive)',
    Number.isFinite(erfcx(50)) && erfcx(50) > 0);
}

console.log('\nSurface held: erfc(eta), and the similarity collapse');
{
  const D = 1e-5;      // cm^2/s
  const t = 3600;      // s
  check('theta = 1 at the face for every t > 0', close(thetaHeld(0, D, t), 1, 1e-6));
  check('theta -> 0 deep inside', thetaHeld(50 * Math.sqrt(D * t), D, t) < 1e-12);
  // The collapse: theta depends on x and t only through eta.
  let worst = 0;
  for (const x of [0.02, 0.1, 0.3, 0.6]) {
    worst = Math.max(worst, Math.abs(thetaHeld(x, D, t) - thetaHeld(2 * x, D, 4 * t)));
  }
  check('similarity: theta(x, t) = theta(2x, 4t) exactly — one curve in eta',
    worst < 1e-12, String(worst));
  // The PDE, dtheta/dt = D d2theta/dx2, by central differences.
  {
    const x = 0.15;
    const dx = 1e-4;
    const dt = 1e-2;
    const lhs = (thetaHeld(x, D, t + dt) - thetaHeld(x, D, t - dt)) / (2 * dt);
    const rhs = (D * (thetaHeld(x + dx, D, t) - 2 * thetaHeld(x, D, t) + thetaHeld(x - dx, D, t))) / (dx * dx);
    // erfcx is a Chebyshev fit good to 1.2e-7 fractionally; a second
    // difference amplifies that to ~1e-5, so 1e-4 is the honest bound. A wrong
    // formula would be off by order one, not by this.
    check('satisfies dtheta/dt = D d2theta/dx2 (to the accuracy of the fit)', Math.abs(lhs - rhs) < 1e-4 * Math.abs(rhs),
      `${lhs} vs ${rhs}`);
  }
  // Flux at the face: -D dtheta/dx at x = 0 must equal sqrt(D/(pi t)).
  {
    const dx = 1e-6;
    const num = -D * (thetaHeld(dx, D, t) - thetaHeld(0, D, t)) / dx;
    check('face flux = sqrt(D / (pi t)) per unit (Cs - C0)',
      close(num, heldFluxPerUnit(D, t), 1e-3), `${num} vs ${heldFluxPerUnit(D, t)}`);
    check('...and falls as 1/sqrt(t): quadruple t, halve the flux',
      close(heldFluxPerUnit(D, 4 * t), heldFluxPerUnit(D, t) / 2, 1e-12));
  }
  // Amount delivered: the integral of theta over depth, and also the time
  // integral of the face flux. Two routes to one number.
  {
    const L = 20 * Math.sqrt(D * t);
    const N = 20000;
    let area = 0;
    for (let i = 0; i < N; i++) {
      const xm = ((i + 0.5) / N) * L;
      area += thetaHeld(xm, D, t) * (L / N);
    }
    check('M/A = 2 sqrt(Dt/pi): the area under the profile',
      close(area, heldAmountPerUnit(D, t), 1e-6), `${area} vs ${heldAmountPerUnit(D, t)}`);
    // Time integral of 1/sqrt(t) has an integrable singularity at 0; use the
    // substitution t = s^2 so the integrand is smooth.
    const S = Math.sqrt(t);
    let tint = 0;
    for (let i = 0; i < N; i++) {
      const s = ((i + 0.5) / N) * S;
      tint += heldFluxPerUnit(D, s * s) * 2 * s * (S / N);
    }
    check('...equals the time integral of the face flux',
      close(tint, heldAmountPerUnit(D, t), 1e-6), `${tint}`);
    check('M/A grows as sqrt(t): quadruple t, double the amount',
      close(heldAmountPerUnit(D, 4 * t), 2 * heldAmountPerUnit(D, t), 1e-12));
  }
  // Penetration depth to the 1 % criterion.
  {
    const th = thetaHeld(penetration(D, t), D, t);
    check('theta at delta = 3.65 sqrt(Dt) is the 1 % mark (0.010)',
      Math.abs(th - 0.01) < 0.0003, String(th));
    check('delta grows as sqrt(t), not t', close(penetration(D, 4 * t), 2 * penetration(D, t), 1e-12));
  }
}

console.log('\nSurface held, heat: a flux or an amount also needs k or rho cp');
{
  // Tissue-ish: k = 0.5, rho cp = 3.6e6 -> alpha = 1.389e-7 m^2/s.
  const k = 0.5;
  const rhoCp = 3.6e6;
  const alpha = k / rhoCp;
  const dT = 20;
  const t = 60;
  // Cross-library: lib/transient's semiInfFlux works in k, rho, c and the
  // falling convention; the magnitude must be identical.
  const ref = Math.abs(semiInfFlux({ k, rho: 1000, c: rhoCp / 1000, Ti: 37, Ts: 37 - dT }, t));
  check('heat face flux k dT / sqrt(pi alpha t) == lib/transient (cross-library)',
    close(heldHeatFlux(k, alpha, dT, t), ref, 1e-12), `${heldHeatFlux(k, alpha, dT, t)} vs ${ref}`);
  // E/A is J/m^2: integrate rho cp (T - T0) over depth.
  const L = 20 * Math.sqrt(alpha * t);
  const N = 20000;
  let E = 0;
  for (let i = 0; i < N; i++) {
    const xm = ((i + 0.5) / N) * L;
    E += rhoCp * dT * thetaHeld(xm, alpha, t) * (L / N);
  }
  check('E/A = 2 rho cp dT sqrt(alpha t / pi), in J/m^2',
    close(E, heldHeatEnergy(rhoCp, alpha, dT, t), 1e-6), `${E}`);
  // The sheet's HW3 audit note, as a number: D -> alpha alone in M/A gives
  // dT * 2 sqrt(alpha t/pi), which is K.m. Off by exactly rho cp.
  const naive = dT * heldAmountPerUnit(alpha, t);
  check('naive D -> alpha substitution is off by exactly rho cp (units K.m, not J/m^2)',
    close(heldHeatEnergy(rhoCp, alpha, dT, t) / naive, rhoCp, 1e-12));
}

console.log('\nSurface film: Robin, and why the collapse breaks');
{
  const D = 1e-5;
  const t = 3600;
  const kappa = D;     // mass: the flux law is -D dC/dx
  const h = 2e-4;      // cm/s
  // erfcx(0) is 1 + 3e-8 rather than exactly 1 (the fit's error at zero),
  // so these two routes agree to the fit's accuracy, not to round-off.
  check('face: theta(0, t) = 1 - erfcx(h sqrt(t/D))',
    close(thetaFilm(0, D, h, kappa, t), surfaceFilm(D, h, kappa, t), 1e-6));
  // The film fills on its own clock, D/h^2 (250 s here), not instantly.
  {
    const tf = D / (h * h);
    check('the face starts empty and creeps up on the film clock D/h^2',
      surfaceFilm(D, h, kappa, tf / 1e4) < 0.02 && surfaceFilm(D, h, kappa, 1e4 * tf) > 0.9
        && surfaceFilm(D, h, kappa, t) < surfaceFilm(D, h, kappa, 10 * t),
      String(surfaceFilm(D, h, kappa, tf / 1e4)));
  }
  // Limits.
  {
    let worst = 0;
    for (const x of [0, 0.05, 0.2, 0.5]) {
      worst = Math.max(worst, Math.abs(thetaFilm(x, D, 1e6, kappa, t) - thetaHeld(x, D, t)));
    }
    check('h -> infinity recovers the held surface, erfc(eta)', worst < 1e-5, String(worst));
    // As h -> 0 the intake goes to zero LINEARLY in h, not to a floor.
    check('h -> 0: nothing gets in, and the intake scales with h',
      thetaFilm(0.05, D, 1e-14, kappa, t) < 1e-8
        && close(thetaFilm(0.05, D, 1e-9, kappa, t) / thetaFilm(0.05, D, 1e-10, kappa, t), 10, 1e-3),
      String(thetaFilm(0.05, D, 1e-14, kappa, t)));
  }
  // The Robin condition itself: -D dtheta/dx|0 = h (1 - theta(0, t)).
  {
    const dx = 1e-7;
    const lhs = -D * (thetaFilm(dx, D, h, kappa, t) - thetaFilm(0, D, h, kappa, t)) / dx;
    const rhs = h * (1 - thetaFilm(0, D, h, kappa, t));
    check('satisfies -D dtheta/dx = h (1 - theta) at the face', close(lhs, rhs, 1e-3), `${lhs} vs ${rhs}`);
    check('film flux helper equals h (1 - theta_s), to the accuracy of the fit',
      close(filmFluxPerUnit(D, h, kappa, t), rhs, 1e-6));
  }
  // The PDE holds in the interior too.
  {
    const x = 0.12;
    const dx = 1e-4;
    const dt = 1e-2;
    const lhs = (thetaFilm(x, D, h, kappa, t + dt) - thetaFilm(x, D, h, kappa, t - dt)) / (2 * dt);
    const rhs = (D * (thetaFilm(x + dx, D, h, kappa, t) - 2 * thetaFilm(x, D, h, kappa, t)
      + thetaFilm(x - dx, D, h, kappa, t))) / (dx * dx);
    check('film solution satisfies the diffusion equation', Math.abs(lhs - rhs) < 1e-5 * Math.abs(rhs),
      `${lhs} vs ${rhs}`);
  }
  // Similarity is LOST: the film has its own length D/h.
  {
    const x = 0.1;
    const gap = Math.abs(thetaFilm(x, D, h, kappa, t) - thetaFilm(2 * x, D, h, kappa, 4 * t));
    check('similarity breaks with a film: theta(x,t) != theta(2x,4t)', gap > 1e-3, String(gap));
  }
  // The trap the erfcx form exists to dodge.
  {
    const strong = thetaFilm(0.01, D, 50, kappa, 1e7);
    check('a strong film at late time is finite, not Infinity * 0 = NaN',
      Number.isFinite(strong) && strong >= 0 && strong <= 1, String(strong));
    const ea = 0.01 / (2 * Math.sqrt(D * 1e7));
    const literal = Math.exp((50 * 0.01) / D + (50 * 50 * 1e7) / D)
      * erfcAcc(ea + (50 / D) * Math.sqrt(D * 1e7));
    check('...where the literal sheet form genuinely does blow up',
      !Number.isFinite(literal), String(literal));
  }
}
// ==========================================================================
// Bolus: the LINE release, and the one formula behind all three geometries
// ==========================================================================
console.log('\nBolus: plane, line, point — C = M_n/(4 pi D t)^{n/2} e^{-r^2/4Dt}');
{
  // --- Line release: conservation per unit length, <r^2> = 4Dt, the PDE.
  const D = 2e-6, t = 3600, MperL = 1e-9;
  const s1 = unsteadySigma(D, t);
  const h = (10 * s1) / 4000;
  let total = 0, num = 0;
  for (let i = 0; i < 4000; i++) {
    const r = h * (i + 0.5);
    const dA = 2 * Math.PI * r * h;
    total += concentrationLine(MperL, D, t, r) * dA;
    num += r * r * concentrationLine(MperL, D, t, r) * dA;
  }
  check('line release: integral of C over the cross-section = M/L', close(total, MperL, 1e-5), String(total));
  check('line: <r^2> integrates to 4Dt', close(num / MperL, 4 * D * t, 1e-4), `${num / MperL} vs ${4 * D * t}`);
  check('line: sigma_r^2 = 2 x sigma_planar^2 — 2Dt per axis, two axes',
    close(sigmaLine(D, t) ** 2, 2 * unsteadySigma(D, t) ** 2, 1e-12));
  check('line: peak falls as 1/t: C(0, 2t)/C(0, t) = 1/2',
    close(peakLine(MperL, D, 2 * t) / peakLine(MperL, D, t), 0.5, 1e-12));
  // Cylindrical diffusion equation: dC/dt = D (1/r) d/dr (r dC/dr).
  const r0 = 0.7 * s1, dr = 1e-4 * s1, dtn = 1e-4 * t;
  const lhs = (concentrationLine(MperL, D, t + dtn, r0) - concentrationLine(MperL, D, t - dtn, r0)) / (2 * dtn);
  const fl = (r: number) => r * ((concentrationLine(MperL, D, t, r + dr) - concentrationLine(MperL, D, t, r - dr)) / (2 * dr));
  const rhs = (D / r0) * ((fl(r0 + dr) - fl(r0 - dr)) / (2 * dr));
  check('line: satisfies the cylindrical diffusion equation', close(lhs, rhs, 1e-3), `${lhs} vs ${rhs}`);
}
{
  // --- The needle-track preset, worked by hand.
  // 1 nmol along 1 cm, D = 2e-6 cm^2/s, t = 3600 s.
  // sigma_r = sqrt(4 D t) = sqrt(0.0288) = 0.1697 cm.
  // C(0) = (M/L)/(4 pi D t) = 1e-9 / 0.090478 = 1.1052e-8 mol/cm^3.
  // 2 mm mark: t = L^2/(2 n D) = 0.04 / 8e-6 = 5000 s = 83 min.
  const needle = bolusPresets.find((q) => q.id === 'needle');
  check('needle preset exists and is a line release', !!needle && needle.release === 'line');
  if (needle) {
    const q = needle.params;
    check('needle: sigma_r = sqrt(4Dt) = 0.170 cm', close(sigmaLine(q.D, q.t), 0.16971, 1e-4), String(sigmaLine(q.D, q.t)));
    check('needle: C(0) = 1.105e-8 mol/cm^3',
      close(peakLine(releaseStrength(q, 'line'), q.D, q.t), 1.1052e-8, 1e-3),
      String(peakLine(releaseStrength(q, 'line'), q.D, q.t)));
    check('needle: 2 mm takes L^2/4D = 5000 s', close(diffusionTimeN(q.Lint, q.D, 2), 5000, 1e-12));
  }
  const still = bolusPresets.find((q) => q.id === 'stillwater');
  check('still water (point): L^2/6a = 117 s, L^2/2a = 350 s (prose: ~2 min, ~6 min)',
    !!still && close(diffusionTimeN(1, 1.43e-3, 3), 116.55, 1e-3) && close(diffusionTimeN(1, 1.43e-3, 1), 349.65, 1e-3));
}
{
  // --- The general form crosses off to each case exactly.
  const D = 3e-6, t = 250, M = 2e-9, A = 0.5, Lline = 1.5;
  const p: UnsteadyParams = { D, M, A, t, Lint: 0.1, Lline };
  let worst = 0;
  for (const r of [0, 0.01, 0.03, 0.06]) {
    worst = Math.max(worst,
      Math.abs(concentrationN(1, releaseStrength(p, 'plane'), D, t, r) / unsteadyC(p, r) - 1),
      Math.abs(concentrationN(2, releaseStrength(p, 'line'), D, t, r) / concentrationLine(M / Lline, D, t, r) - 1),
      Math.abs(concentrationN(3, releaseStrength(p, 'point'), D, t, r) / concentrationPoint(M, D, t, r) - 1));
  }
  check('general form, n = 1/2/3, equals the plane/line/point solutions', worst < 1e-12, String(worst));
  check('releaseDims: plane 1, line 2, point 3',
    releaseDims('plane') === 1 && releaseDims('line') === 2 && releaseDims('point') === 3);
  check('sigma_n = sqrt(2nDt) matches sigma, sigmaLine, sigmaPoint',
    close(sigmaN(1, D, t), unsteadySigma(D, t), 1e-12) && close(sigmaN(2, D, t), sigmaLine(D, t), 1e-12) &&
    close(sigmaN(3, D, t), sigmaPoint(D, t), 1e-12));
  check('peak decay exponents -1/2, -1, -3/2 (C(0,4t)/C(0,t) = 1/2, 1/4, 1/8)',
    [1, 2, 3].every((n) => close(concentrationN(n as 1 | 2 | 3, 1, D, 4 * t, 0) / concentrationN(n as 1 | 2 | 3, 1, D, t, 0), Math.pow(2, -n), 1e-12)));
  check('diffusion clock L^2/(2nD): n = 1 equals the classic L^2/2D',
    close(diffusionTimeN(0.01, 1e-6, 1), diffusionTime(0.01, 1e-6), 1e-12));
  check('diffusion clock: the time for sigma_n to reach L is L^2/(2nD)',
    [1, 2, 3].every((n) => close(sigmaN(n as 1 | 2 | 3, D, diffusionTimeN(0.07, D, n as 1 | 2 | 3)), 0.07, 1e-12)));
  const pr = profileN(2, M / Lline, D, t, 100);
  check('profileN: starts at the source with the line peak, ghosts higher at the center',
    pr[0].r === 0 && close(pr[0].C, peakLine(M / Lline, D, t), 1e-12) && pr[0].Cquarter > pr[0].Chalf && pr[0].Chalf > pr[0].C);
}

// --- Damköhler: reaction against diffusion ----------------------------------
// Bulk: D C'' - k1 C = 0 in a slab, C(0) = C_s, C'(L) = 0; Da = k1 L^2/D = phi^2.
// Surface: a film with -D C'(L) = k C(L); Da = kL/D, C(L)/C_0 = 1/(1 + Da).
console.log('\nDamköhler: the slab with a first-order sink');
{
  check('Da = k1 L^2 / D, and phi = sqrt(Da) = L/delta',
    close(damkohlerBulk(1e-2, 0.01, 1e-6), 1, 1e-12)
      && close(0.01 / daDelta(1e-6, 1e-2), thiele(1), 1e-12));
  // The worked values the lecture quotes: 0.76 at phi = 1, 0.48 at 2, 0.20 at 5.
  check('eta = 0.762 at phi = 1, 0.482 at 2, 0.200 at 5',
    close(effectiveness(1), 0.7616, 1e-3) && close(effectiveness(2), 0.4820, 1e-3)
      && close(effectiveness(5), 0.2000, 1e-3),
    [1, 2, 5].map((f) => effectiveness(f).toFixed(4)).join(' '));
  check('eta -> 1 as phi -> 0 (reaction-limited), smoothly through the series switch',
    close(effectiveness(1e-4), 1, 1e-8) && close(effectiveness(1e-6), effectiveness(1.0001e-6), 1e-9));
  check('eta -> 1/phi = delta/L as phi grows (diffusion-limited)', close(effectiveness(40) * 40, 1, 1e-9));
  let bcWorst = 0, odeWorst = 0;
  for (const phi of [0.3, 1, 3, 10]) {
    const h = 1e-4;
    bcWorst = Math.max(bcWorst, Math.abs(slabProfile(phi, 0) - 1),
      Math.abs((slabProfile(phi, 1) - slabProfile(phi, 1 - h)) / h) / phi);
    for (const xi of [0.2, 0.5, 0.8]) {
      const hh = 1e-3;
      const d2 = (slabProfile(phi, xi + hh) - 2 * slabProfile(phi, xi) + slabProfile(phi, xi - hh)) / (hh * hh);
      odeWorst = Math.max(odeWorst, Math.abs(d2 / (phi * phi * slabProfile(phi, xi)) - 1));
    }
  }
  check('both conditions hold: theta(0) = 1 and a sealed face, dtheta/dxi(1) = 0', bcWorst < 2e-3, String(bcWorst));
  check("the profile solves theta'' = Da theta", odeWorst < 1e-4, String(odeWorst));
  // What enters is what reacts: eta (from the flux in) equals the integral of theta.
  let balWorst = 0;
  for (const phi of [0.1, 1, 4, 20]) {
    let integral = 0; const N = 4000;
    for (let i = 0; i < N; i++) integral += slabProfile(phi, (i + 0.5) / N) / N;
    balWorst = Math.max(balWorst, Math.abs(integral / effectiveness(phi) - 1));
  }
  check('what enters is what reacts: eta = integral of C/C_s over the slab', balWorst < 1e-5, String(balWorst));
  check('the sealed face: theta(1) = 2e^-phi/(1 + e^-2phi), thin limit 1 - phi^2/2, thick 2e^-phi',
    close(sealedFace(1.3), slabProfile(1.3, 1), 1e-12) && close(sealedFace(0.05), 1 - 0.05 ** 2 / 2, 1e-5)
      && close(sealedFace(15), 2 * Math.exp(-15), 1e-9));
  check('j(0)/C_s = eta k1 L (the flux in per unit surface value)',
    close(slabFluxPerCs(0.1, 1e-6, 0.05), effectiveness(thiele(damkohlerBulk(0.1, 0.05, 1e-6))) * 0.1 * 0.05, 1e-12));
  check('stable at the extremes: phi = 1e3 is finite, no NaN anywhere',
    [0, 0.5, 1].every((xi) => Number.isFinite(slabProfile(1e3, xi))) && Number.isFinite(effectiveness(1e3)));
}

console.log('\nDamköhler: a reaction at the surface');
{
  check('Da = kL/D; C(L)/C_0 = 1/(1 + Da)', close(damkohlerSurface(1e-3, 0.01, 1e-5), 1, 1e-12) && close(wallValue(1), 0.5, 1e-12));
  check('the wall condition holds: -dtheta/dxi at the wall = Da theta(1)',
    [0.1, 1, 30].every((Da) => close(filmProfile(Da, 0) - filmProfile(Da, 1), Da * filmProfile(Da, 1), 1e-12)));
  check('two resistances in series: j/C_0 = k/(1 + Da) = 1/(L/D + 1/k)',
    close(surfaceFluxPerC0(0.02, 0.01, 1e-5), 1 / (0.01 / 1e-5 + 1 / 0.02), 1e-12));
  check('the sphere gives the same surface value: 1 - Da/(1 + Da) = 1/(1 + Da)',
    [0.05, 1, 20].every((Da) => close(1 - Da / (1 + Da), wallValue(Da), 1e-12)));
  check('the drop splits Da/(1 + Da) across the film, 1/(1 + Da) at the wall',
    close(filmShare(3) + wallValue(3), 1, 1e-12) && close(filmShare(3), 0.75, 1e-12));
}

console.log('\nDamköhler: every preset says what it computes');
{
  const P = (id: string) => DA_PRESETS.find((p) => p.id === id)!.params;
  const bulk = (id: string) => { const q = P(id); const Da = damkohlerBulk(q.k, q.L, q.D); return { Da, phi: thiele(Da), delta: daDelta(q.D, q.k) }; };
  const surf = (id: string) => { const q = P(id); return damkohlerSurface(q.k, q.L, q.D); };
  const a = bulk('layer');
  check('layer: Da = 0.1, delta = 316 um, eta = 0.97', close(a.Da, 0.1, 1e-9) && close(a.delta * 1e4, 316, 2e-3) && close(effectiveness(a.phi), 0.97, 3e-3));
  const m = bulk('matched');
  check('matched: Da = 1, delta = L = 100 um, eta = 0.76, sealed face 65%',
    close(m.Da, 1, 1e-9) && close(m.delta * 1e4, 100, 1e-9) && close(effectiveness(m.phi), 0.76, 3e-3) && close(sealedFace(m.phi), 0.65, 5e-3));
  const g = bulk('gel');
  check('gel: Da = 250, delta = 32 um, eta = 0.063 (about 6%)',
    close(g.Da, 250, 1e-9) && close(g.delta * 1e4, 32, 0.02) && close(effectiveness(g.phi), 0.063, 0.01));
  check('coated: Da = 0.01, the wall sees 99%', close(surf('coated'), 0.01, 1e-9) && close(wallValue(surf('coated')), 0.99, 1e-3));
  check('film: Da = 1, C(L) = C_0/2', close(surf('film'), 1, 1e-9) && close(wallValue(1), 0.5, 1e-12));
  const sd = surf('sensor');
  check('sensor: Da = 20, wall under 5%, rate 95% of D C_0/L', close(sd, 20, 1e-9) && wallValue(sd) < 0.05 && close(filmShare(sd), 0.952, 1e-3));
}

console.log('\nDamköhler: the walkers, which never see the profile, land on it');
{
  // The shipped step, run with a seeded generator so the check is repeatable.
  let seed = 20261209 >>> 0;
  const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => { let u = 0; while (u === 0) u = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand()); };
  const run = (b: ReactionBox, seconds: number) => {
    const h = 1 / 60;
    let ws = seedSteady(b, rand);
    let reacted = 0, inn = 0, t = 0;
    const sub = substeps(b, h);
    for (let i = 0; i < Math.round(seconds / h); i++) {
      for (let k = 0; k < sub; k++) {
        const r = reactStep(ws, b, h / sub, rand, gauss);
        ws = r.walkers;
        if (i > 600) { reacted += r.reacted.length; inn += r.netIn; }
      }
      if (i > 600) t += h;
    }
    return { rate: reacted / t, inRate: inn / t };
  };
  const box = (site: 'bulk' | 'surface', Da: number): ReactionBox => ({
    site, D: 600, Da, x0: 0, x1: 500, y0: 0, y1: 120, z0: 0, z1: 0, bath: 30, density: 0.02,
  });
  const bulk = box('bulk', 10);
  const rb = run(bulk, 160);
  check('bulk, Da = 10: counted reaction rate within 8% of eta k1 N', close(rb.rate, expectedRate(bulk), 0.08),
    rb.rate.toFixed(2) + ' vs ' + expectedRate(bulk).toFixed(2));
  check('bulk: what enters is what reacts (within 8%)', close(rb.inRate, rb.rate, 0.08), rb.inRate.toFixed(2) + ' vs ' + rb.rate.toFixed(2));
  // At large Da the zone where reactions happen is a few steps thick; the
  // sub-stepping keeps the walk from undercounting it (15% low at Da = 1000
  // with one step per frame, before the fix).
  const deep = box('bulk', 300);
  const rd = run(deep, 120);
  check('bulk, Da = 300: still within 5% when delta is a few px thick', close(rd.rate, expectedRate(deep), 0.05),
    rd.rate.toFixed(2) + ' vs ' + expectedRate(deep).toFixed(2));
  const sfc = box('surface', 3);
  const rs = run(sfc, 160);
  check('surface, Da = 3: counted wall rate within 8% of (D C_0/L) Da/(1 + Da)', close(rs.rate, expectedRate(sfc), 0.08),
    rs.rate.toFixed(2) + ' vs ' + expectedRate(sfc).toFixed(2));
  {
    let n = 0;
    for (let i = 0; i < 20; i++) n += seedSteady(bulk, rand).length / 20;
    check('seeding starts on the steady profile: eta N walkers inside (mean of 20, within 3%)',
      close(n, fullCount(bulk) * effectiveness(thiele(10)), 0.03), n.toFixed(1) + ' vs ' + (fullCount(bulk) * effectiveness(thiele(10))).toFixed(1));
  }
  check('the visual window pins Da at 0.01 .. 1000 (bulk) and 0.01 .. 300 (surface)',
    visualDa('bulk', 1e5) === DA_VIS.bulk.max && visualDa('surface', 1e5) === 300 && visualDa('bulk', 1e-9) === 0.01);
  check('time-lapse: 1 when reactions are frequent, up to 12 when rare',
    timeLapse(50) === 1 && timeLapse(1) === 5 && timeLapse(1e-6) === 12);
}

console.log('\nDamköhler: zero order, and the dead zone');
{
  check('Da0 = k0 L^2/(D C_s)', close(damkohlerZero(0.02, 0.03, 2e-5, 0.2), 4.5, 1e-12));
  let worst = 0;
  for (const Da0 of [0.5, 1.5, 4.5, 50]) {
    const h = 1e-4;
    for (const xi of [0.05, 0.2, 0.5]) {
      if (zeroProfile(Da0, xi) <= 1e-6) continue;
      const d2 = (zeroProfile(Da0, xi + h) - 2 * zeroProfile(Da0, xi) + zeroProfile(Da0, xi - h)) / (h * h);
      worst = Math.max(worst, Math.abs(d2 / Da0 - 1));
    }
  }
  check("the profile solves theta'' = Da0 wherever theta > 0", worst < 1e-4, String(worst));
  check('theta(0) = 1, and a sealed face while Da0 <= 2: theta(1) = 1 - Da0/2',
    [0.5, 1.5, 4.5, 50].every((d) => close(zeroProfile(d, 0), 1, 1e-12))
      && close(zeroSealedFace(1.5), 0.25, 1e-12) && close(zeroProfile(1.5, 1), 0.25, 1e-12));
  {
    const Da0 = 4.5, xs = zeroFront(Da0), h = 1e-6;
    check('past Da0 = 2 the front sits at xi* = sqrt(2/Da0), reached smoothly (theta and slope both 0)',
      close(xs, 2 / 3, 1e-12) && zeroProfile(Da0, xs) === 0
        && Math.abs((zeroProfile(Da0, xs - h) - zeroProfile(Da0, xs - 2 * h)) / h) < 1e-5);
  }
  check('continuous through Da0 = 2', Math.abs(zeroProfile(2, 0.7) - zeroProfile(2 + 1e-7, 0.7)) < 1e-6);
  let bal = 0;
  for (const Da0 of [1, 4.5, 50]) {
    const h = 1e-6;
    const slope = (zeroProfile(Da0, 0) - zeroProfile(Da0, h)) / h;
    bal = Math.max(bal, Math.abs(slope / (Da0 * zeroEffectiveness(Da0)) - 1));
  }
  check('what enters is what reacts: -theta\'(0) = Da0 times the reacting fraction', bal < 1e-4, String(bal));
}

console.log('\nDamköhler: Michaelis-Menten, by Newton on a grid');
{
  const g = damkohlerMM(0.1, 1, 1, 0.03, 1e-6);
  check('Da1 = Vmax L^2/(D Km), beta = C_s/Km, Da = Da1/(1 + beta)', close(g.Da1, 90, 1e-12) && g.beta === 1 && close(g.Da, 45, 1e-12));
  check('beta -> 0 recovers first order exactly (Da = 0.1, 10, 300)',
    [0.1, 10, 300].every((Da) => close(solveMM(Da, 1e-7).eta, effectiveness(thiele(Da)), 3e-4)));
  check('beta -> infinity recovers zero order, dead zone included (Da0 = 4.5)', (() => {
    const z = solveMM(4.5e4, 1e4);
    return close(z.eta, zeroEffectiveness(4.5), 2e-3) && [0.2, 0.5, 0.8].every((xi) => Math.abs(mmProfile(z, xi) - zeroProfile(4.5, xi)) < 2e-3);
  })());
  check('the far end of the C_s slider converges too: beta = 1e6 is zero order (Da0 = 4.5 and 100)',
    close(solveMM(4.5 * (1 + 1e6), 1e6).eta, zeroEffectiveness(4.5), 1e-3)
      && close(solveMM(100 * (1 + 1e6), 1e6).eta, zeroEffectiveness(100), 1e-3));
  check('the coarse grid of the chart (N = 400) holds within 0.5% across the plotted range',
    [1e-4, 1, 20, 1e5].every((be) => [0.03, 1, 30, 1000].every((Da) =>
      close(solveMM(Da * (1 + be), be, 400).eta, solveMM(Da * (1 + be), be, 4000).eta, 5e-3))));
  const a = solveMM(90, 1, 1000), b = solveMM(90, 1, 4000);
  check('converged on the grid: eta agrees at N = 1000 and 4000', close(a.eta, b.eta, 1e-5), a.eta + ' vs ' + b.eta);
  {
    const N = 4000; let worst = 0;
    for (const i of [400, 1200, 2400]) {
      const t = b.theta;
      worst = Math.max(worst, Math.abs(((t[i - 1] - 2 * t[i] + t[i + 1]) * N * N) / ((90 * t[i]) / (1 + t[i])) - 1));
    }
    check("the solution satisfies theta'' = Da1 theta/(1 + beta theta)", worst < 1e-6, String(worst));
    check('what enters is what reacts: the face slope matches the integrated reaction',
      close((b.theta[0] - b.theta[1]) * N, b.slope0, 6e-3));
  }
  {
    const beta = 3;
    const grid = solveMM(1990 * (1 + beta), beta, 6000), thin = solveMM(2010 * (1 + beta), beta);
    check('the hand-off to the thin-layer asymptote at Da = 2000 is seamless',
      thin.asymptotic && close(grid.eta * Math.sqrt(1990), thin.eta * Math.sqrt(2010), 5e-3));
  }
  check('more substrate, more of the gel at work: eta rises with C_s/Km at fixed Vmax, Km',
    solveMM(90, 0.05).eta < solveMM(90, 1).eta && solveMM(90, 1).eta < solveMM(90, 20).eta);
}

console.log('\nDamköhler: the zero-order and MM presets say what they compute');
{
  const P = (id: string) => DA_PRESETS.find((q) => q.id === id)!.params;
  const z = (id: string) => { const q = P(id); return damkohlerZero(q.k, q.L, q.D, q.Cs!); };
  check('fed: Da0 = 0.5, sealed face 75%, eta = 1', close(z('fed'), 0.5, 1e-9) && close(zeroSealedFace(0.5), 0.75, 1e-12) && zeroEffectiveness(0.5) === 1);
  {
    const q = P('critical');
    check('critical: Da0 = 2, at L = sqrt(2 D C_s/k0) = 200 um', close(z('critical'), 2, 1e-9) && close(Math.sqrt((2 * q.D * q.Cs!) / q.k) * 1e4, 200, 1e-9));
  }
  {
    const q = P('anoxic'); const Da0 = z('anoxic');
    check('anoxic: Da0 = 4.5, front at 200 um, eta = 0.67', close(Da0, 4.5, 1e-9) && close(zeroFront(Da0) * q.L * 1e4, 200, 1e-9) && close(zeroEffectiveness(Da0), 0.667, 1e-3));
  }
  const m = (id: string) => { const q = P(id); const gr = damkohlerMM(q.k, q.Km!, q.Cs!, q.L, q.D); return { ...gr, sol: solveMM(gr.Da1, gr.beta) }; };
  const dl = m('dilute');
  check('dilute: Da = 86, eta = 0.11, next to first order 0.105', close(dl.Da, 85.7, 1e-3) && close(dl.sol.eta, 0.109, 0.01) && close(effectiveness(thiele(dl.Da1)), 0.105, 0.01));
  const at = m('atkm');
  check('at Km: Da = 45, eta = 0.17', close(at.Da, 45, 1e-9) && close(at.sol.eta, 0.165, 0.01));
  const sa = m('saturated');
  check('saturated: Da = 4.3, eta = 0.64 near zero order 0.67, sealed face 0.5%',
    close(sa.Da, 4.286, 1e-3) && close(sa.sol.eta, 0.644, 0.01) && close(zeroEffectiveness(sa.Da1 / sa.beta), 0.667, 1e-3) && close(sa.sol.sealed, 0.0049, 0.05));
}

console.log('\nDamköhler: zero-order and MM walkers, reacting to their own local density');
{
  let seed = 4242 >>> 0;
  const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => { let u = 0; while (u === 0) u = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand()); };
  const runLaw = (b: ReactionBox, seconds: number) => {
    const prof = bulkProfileFn(b);
    let ws = seedSteady(b, rand, prof);
    const field = makeField(b, prof);
    const h = 1 / 60, sub = substeps(b, h);
    let reacted = 0, t = 0;
    for (let i = 0; i < Math.round(seconds / h); i++) {
      for (let k = 0; k < sub; k++) {
        const r = reactStep(ws, b, h / sub, rand, gauss, field);
        ws = r.walkers;
        if (i > 300) reacted += r.reacted.length;
      }
      if (i > 300) t += h;
    }
    return reacted / t;
  };
  const box = (law: 'zero' | 'mm', Da: number, beta = 0): ReactionBox => ({
    site: 'bulk', law, beta, D: 600, Da, x0: 0, x1: 500, y0: 0, y1: 120, z0: 0, z1: 0, bath: 30, density: 0.02,
  });
  const zb = box('zero', 4.5);
  const rz = runLaw(zb, 150);
  check('zero order, Da0 = 4.5 (a dead zone): counted rate within 8% of eta k0 V', close(rz, expectedRate(zb), 0.08),
    rz.toFixed(2) + ' vs ' + expectedRate(zb).toFixed(2));
  const mb = box('mm', 90, 1);
  const rm = runLaw(mb, 150);
  check('MM, Da1 = 90 and C_s = Km: counted rate within 8% of the solver', close(rm, expectedRate(mb), 0.08),
    rm.toFixed(2) + ' vs ' + expectedRate(mb).toFixed(2));
  check('fullRate carries the law: MM at beta = 1 is half the first-order rate at the same Da1',
    close(fullRate(mb), fullRate({ ...mb, law: 'first' }) / 2, 1e-12));
}

console.log(`\n${failures === 0 ? 'All checks passed.' : `${failures} FAILED`}`);
process.exit(failures === 0 ? 0 : 1);
