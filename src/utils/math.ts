import { CurvePoint } from '../types';

export function fitQuadratic(points: [CurvePoint, CurvePoint, CurvePoint]): [number, number, number] {
  let [p1, p2, p3] = points;
  
  let x1 = p1.flow;
  let y1 = p1.value;
  let x2 = p2.flow;
  let y2 = p2.value;
  let x3 = p3.flow;
  let y3 = p3.value;

  // Add small jitter if flow points are identical to avoid division-by-zero
  if (Math.abs(x1 - x2) < 0.01) {
    x2 += 0.1;
  }
  if (Math.abs(x2 - x3) < 0.01) {
    x3 += 0.2;
  }
  if (Math.abs(x1 - x3) < 0.01) {
    x3 += 0.3;
  }

  const d1 = (x1 - x2) * (x1 - x3);
  const d2 = (x2 - x1) * (x2 - x3);
  const d3 = (x3 - x1) * (x3 - x2);

  if (Math.abs(d1) < 1e-9 || Math.abs(d2) < 1e-9 || Math.abs(d3) < 1e-9) {
    return [0, 0, (y1 + y2 + y3) / 3];
  }

  const a = y1 / d1 + y2 / d2 + y3 / d3;
  const b = -((y1 * (x2 + x3)) / d1 + (y2 * (x1 + x3)) / d2 + (y3 * (x1 + x2)) / d3);
  const c = (y1 * x2 * x3) / d1 + (y2 * x1 * x3) / d2 + (y3 * x1 * x2) / d3;

  return [a, b, c];
}

export function evaluateQuadratic(coeff: [number, number, number], x: number): number {
  const [a, b, c] = coeff;
  return a * x * x + b * x + c;
}

export interface Corrections {
  headFactor: number;
  flowFactor: number;
  effFactor: number;
}

/**
 * Calculates pump de-rating factors for viscous fluids
 * based on kinematic viscosity (cSt) and pump operating parameters.
 */
export function getViscousCorrections(viscosityCSt: number, flowM3H: number, headM: number): Corrections {
  if (viscosityCSt <= 1.0) {
    return { headFactor: 1.0, flowFactor: 1.0, effFactor: 1.0 };
  }

  const vL = Math.log10(viscosityCSt);
  const qL = Math.log10(Math.max(1, flowM3H));
  const hL = Math.log10(Math.max(1, headM));

  // Visual/Chart-matched regression equations for Hydraulic Institute Chart 14.3
  let effFactor = 1.0 - 0.09 * Math.pow(vL, 1.2) * Math.pow(qL + 0.5, -0.4);
  let headFactor = 1.0 - 0.02 * Math.pow(vL, 1.5) * Math.pow(hL + 0.5, -0.2);
  let flowFactor = 1.0 - 0.015 * Math.pow(vL, 1.6) * Math.pow(qL + 0.5, -0.15);

  return {
    headFactor: Math.max(0.4, Math.min(1.0, parseFloat(headFactor.toFixed(3)))),
    flowFactor: Math.max(0.5, Math.min(1.0, parseFloat(flowFactor.toFixed(3)))),
    effFactor: Math.max(0.2, Math.min(1.0, parseFloat(effFactor.toFixed(3))))
  };
}

/**
 * Calculates Slurry derating factors (HR - Head Ratio, ER - Efficiency Ratio)
 * based on Solids Specific Gravity, Concentration by Weight (%), and median particle size d50 (mm).
 * Using standard Warman Cave formula.
 */
export function getSlurryCorrections(solidsSG: number, concentrationWt: number, d50Mm: number): Corrections {
  if (concentrationWt <= 0) {
    return { headFactor: 1.0, flowFactor: 1.0, effFactor: 1.0 };
  }

  const S = Math.max(1.0, solidsSG);
  const Cw = concentrationWt / 100; // Convert to fraction [0, 1]

  // Calculate Sm (Specific Gravity of slurry mixture)
  // Sm = 1 + Cw*(S - 1) / (S - Cw*(S - 1))
  const Sm = 1 / (1 - Cw * (1 - 1 / S));

  // Warman Cave's formula de-rating factor K
  // K is based on d50 particle size in mm and solids SG.
  let K = 0.08;
  if (d50Mm <= 0.02) {
    // Clay / very fine silt
    K = 0.012 * (S - 1);
  } else if (d50Mm <= 0.2) {
    // Silt / fine sand
    K = 0.038 * (S - 1) * Math.sqrt(d50Mm / 0.2);
  } else if (d50Mm <= 1.0) {
    // Medium sand
    K = 0.085 * (S - 1) * Math.pow(d50Mm, 0.4);
  } else {
    // Coarse particles
    K = 0.12 * (S - 1) * Math.log10(d50Mm + 1);
  }

  // Head and Efficiency ratio (HR & ER) de-rating
  const hr = 1 - K * Cw;
  const er = 1 - K * Cw * 1.15; // Efficiency drops slightly faster in slurry slurries

  return {
    headFactor: Math.max(0.3, Math.min(1.0, parseFloat(hr.toFixed(3)))),
    flowFactor: 1.0, // Flow capacity does not change; head and efficiency are degraded
    effFactor: Math.max(0.25, Math.min(1.0, parseFloat(er.toFixed(3))))
  };
}

/**
 * Computes specific gravity of slurry mixture
 */
export function getSlurryMixtureSG(solidsSG: number, concentrationWt: number): number {
  if (concentrationWt <= 0) return 1.0;
  const Cw = concentrationWt / 100;
  return 1 / (1 - Cw * (1 - 1 / solidsSG));
}
