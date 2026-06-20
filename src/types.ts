export interface CurvePoint {
  flow: number;  // m³/h
  value: number; // Head (m), Efficiency (%), Power (kW), or NPSHR (m)
}

export type LiquidType = 'water' | 'viscous' | 'slurry';

export interface SlurryParams {
  solidsSG: number;      // Specific gravity of solids (e.g., 2.65 for silica sand)
  concentrationByWt: number; // Concentration of solids by weight (%)
  concentrationByVol: number; // Concentration of solids by volume (%)
  d50: number;           // Median particle size d50 (mm)
}

export interface ViscousParams {
  viscosity: number; // Kinematic viscosity in centistokes (cSt)
  density: number;   // Density in g/cm³ or kg/L
}

export interface LiquidOptions {
  type: LiquidType;
  slurry: SlurryParams;
  viscous: ViscousParams;
}

export interface SelectionInput {
  flow: number;       // Required design flow rate (m³/h)
  head: number;       // Required total head (m)
  staticHead: number; // Static portion of the system head (m)
  npsha: number;      // NPSH Available at the pump inlet (m)
  liquid: LiquidOptions;
}

export interface Pump {
  id: string;
  model: string;
  manufacturer: string;
  category: string; // 'Slurry' | 'Water' | 'Sewage' | 'Chemical'
  impellerDiameter: number; // mm
  speed: number; // RPM
  material: string;
  minFlow: number; // m³/h
  maxFlow: number; // m³/h
  headPoints: [CurvePoint, CurvePoint, CurvePoint];
  effPoints: [CurvePoint, CurvePoint, CurvePoint];
  pwrPoints: [CurvePoint, CurvePoint, CurvePoint];
  npshPoints: [CurvePoint, CurvePoint, CurvePoint];
  coeffHead: [number, number, number]; // [a, b, c] for a*Q^2 + b*Q + c
  coeffEff: [number, number, number];
  coeffPwr: [number, number, number];
  coeffNpsh: [number, number, number];
}

export interface SystemCurvePoint {
  flow: number;
  systemHead: number;
  pumpHead: number;
}
