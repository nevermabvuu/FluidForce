import React, { useState, useMemo } from 'react';
import { Pump, SelectionInput, LiquidType } from '../types';
import { getViscousCorrections, getSlurryCorrections, getSlurryMixtureSG, evaluateQuadratic } from '../utils/math';
import { Filter, Check, AlertCircle, Droplets, RotateCw, HelpCircle, ChevronRight, Gauge, Zap, BarChart2 } from 'lucide-react';
import PumpChart from './PumpChart';

interface PumpSelectionProps {
  pumps: Pump[];
}

export default function PumpSelection({ pumps }: PumpSelectionProps) {
  // Configured inputs for search
  const [flow, setFlow] = useState<number>(75);
  const [head, setHead] = useState<number>(24);
  const [staticHead, setStaticHead] = useState<number>(8);
  const [npsha, setNpsha] = useState<number>(4.5);
  
  const [liquidType, setLiquidType] = useState<LiquidType>('water');
  
  // Viscous fluid params
  const [viscosity, setViscosity] = useState<number>(45);
  const [density, setDensity] = useState<number>(0.92);

  // Slurry params
  const [solidsSG, setSolidsSG] = useState<number>(2.65);
  const [concentrationWt, setConcentrationWt] = useState<number>(25);
  const [d50, setD50] = useState<number>(0.18);

  const [selectedPumpId, setSelectedPumpId] = useState<string | null>(null);

  // Calculate slurry mixture S.G. or viscosity density S.G.
  const activeLiquidSG = useMemo(() => {
    if (liquidType === 'water') return 1.0;
    if (liquidType === 'viscous') return density;
    return getSlurryMixtureSG(solidsSG, concentrationWt);
  }, [liquidType, density, solidsSG, concentrationWt]);

  // Compute Active Liquid Correction Factors
  const corrections = useMemo(() => {
    if (liquidType === 'water') {
      return { headFactor: 1.0, flowFactor: 1.0, effFactor: 1.0 };
    }
    if (liquidType === 'viscous') {
      return getViscousCorrections(viscosity, flow, head);
    }
    // Slurry
    return getSlurryCorrections(solidsSG, concentrationWt, d50);
  }, [liquidType, viscosity, solidsSG, concentrationWt, d50, flow, head]);

  // Match and analyze pumps
  const candidatesAnalysis = useMemo(() => {
    return pumps.map(pump => {
      // 1. Apply correction factors to pump curve parameters
      const ch = corrections.headFactor;
      const cq = corrections.flowFactor;
      const ce = corrections.effFactor;

      // Corrected Coefficients
      // H_corr = ch * H_nom(Q / cq) -> H_corr = ch * (a*(Q/cq)^2 + b*(Q/cq) + c)
      // H_corr = (ch*a / cq^2) * Q^2 + (ch*b / cq) * Q + ch*c
      const [ha, hb, hc] = pump.coeffHead;
      const corrA_H = (ch * ha) / (cq * cq);
      const corrB_H = (ch * hb) / cq;
      const corrC_H = ch * hc;

      // Same for efficiency
      const [ea, eb, ec] = pump.coeffEff;
      const corrA_E = (ce * ea) / (cq * cq);
      const corrB_E = (ce * eb) / cq;
      const corrC_E = ce * ec;

      // Standalone Power and NPSH
      const [pa, pb, pc] = pump.coeffPwr;
      const [na, nb, nc] = pump.coeffNpsh;

      // Calculate speed ratio s required to hit (flow, head)
      // Solve: c_H * s^2 + b_H * Q * s + a_H * Q^2 - H_req = 0
      // where a_H, b_H, c_H are de-rated coefficients
      const sA = corrC_H;
      const sB = corrB_H * flow;
      const sC = corrA_H * flow * flow - head;

      let speedRatioRequired = 0;
      let okSpeed = false;
      let hasRoot = false;

      // Solve quadratic equation in 's'
      if (Math.abs(sA) > 1e-6) {
        const disc = sB * sB - 4 * sA * sC;
        if (disc >= 0) {
          hasRoot = true;
          // Standard quadratic root selection. We require speed ratio s > 0
          const s1 = (-sB + Math.sqrt(disc)) / (2 * sA);
          const s2 = (-sB - Math.sqrt(disc)) / (2 * sA);
          
          const validRoots = [s1, s2].filter(r => r > 0.3 && r < 1.3);
          
          if (validRoots.length > 0) {
            // Find root closest to nominal speed 1.0, favoring safer operation
            speedRatioRequired = Math.min(...validRoots);
            okSpeed = speedRatioRequired >= 0.5 && speedRatioRequired <= 1.15;
          }
        }
      }

      // Check operating limits at this speed
      const s = speedRatioRequired;
      const flowLimitAtSpeed = pump.maxFlow * cq * s;
      const okLimits = flow <= flowLimitAtSpeed && flow >= (pump.minFlow * cq * s);

      // Performance at Duty point
      let opHead = 0;
      let opEff = 0;
      let opPower = 0;
      let opNpshr = 0;
      let opNpshOk = false;

      if (hasRoot && s > 0) {
        // Evaluate at equivalent nominal flow
        const qNom = flow / (cq * s);
        
        opHead = evaluateQuadratic([corrA_H, corrB_H, corrC_H], flow); // should equal head
        opEff = Math.max(1, evaluateQuadratic([corrA_E, corrB_E, corrC_E], flow));
        
        // Power (kW) = (Sm * Q_act * H_act) / (367 * (Eff_act/100))
        opPower = (activeLiquidSG * flow * head) / (367 * (opEff / 100) || 1);
        
        // NPSHR scales with s^2
        const npshNom = evaluateQuadratic([na, nb, nc], qNom);
        opNpshr = npshNom * s * s;
        opNpshOk = opNpshr <= npsha;
      }

      const score = opEff; // Rank by highest efficiency at duty point

      return {
        pump,
        hasRoot,
        speedRatio: s,
        speedPercent: Math.round(s * 100),
        operatingSpeedRPM: Math.round(pump.speed * s),
        isValid: hasRoot && okSpeed && okLimits,
        opEff,
        opPower,
        opNpshr,
        opNpshOk,
        score,
        limitsMsg: !okLimits ? 'Flow out of optimal range' : '',
        npshMsg: !opNpshOk ? 'NPSH Margin insufficient' : '',
        speedMsg: s > 1.15 ? 'Required speed exceeds limit' : s < 0.5 ? 'Required speed too low' : ''
      };
    }).sort((a, b) => {
      // Valid pumps first, then sort by lower power consumption
      if (a.isValid && !b.isValid) return -1;
      if (!a.isValid && b.isValid) return 1;
      return b.score - a.score;
    });
  }, [pumps, corrections, flow, head, npsha, activeLiquidSG]);

  // Find currently selected candidate details
  const selectedAnalysis = useMemo(() => {
    if (!selectedPumpId) return null;
    return candidatesAnalysis.find(c => c.pump.id === selectedPumpId) || null;
  }, [selectedPumpId, candidatesAnalysis]);

  // Generate system curve points
  const systemCurve = useMemo(() => {
    if (staticHead >= head) return [];
    
    const frictionHead = head - staticHead;
    const kFactor = frictionHead / (flow * flow || 1);

    const pts = [];
    const maxF = Math.ceil(flow * 1.35);
    for (let i = 0; i <= 50; i++) {
      const q = (maxF * i) / 50;
      const sysH = staticHead + kFactor * q * q;
      pts.push({ flow: q, systemHead: sysH, pumpHead: 0 });
    }
    return pts;
  }, [staticHead, head, flow]);

  const selectBestPump = () => {
    const bestY = candidatesAnalysis.find(c => c.isValid);
    if (bestY) {
      setSelectedPumpId(bestY.pump.id);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 font-sans">
      {/* Parameter Entry Column */}
      <div className="xl:col-span-4 space-y-6">
        <div className="bg-[#0d0d0d] p-6 rounded border border-white/5 space-y-5">
          <h3 className="text-sm font-serif italic text-amber-200 border-b border-amber-900/50 pb-2 flex items-center gap-2">
            <Filter className="h-4 w-4 text-amber-500" />
            Duty Parameters
          </h3>

          <div className="space-y-4">
            <div>
              <label className="block text-[10px] uppercase text-slate-500 tracking-wider mb-1">Required Flow Rate (Q)</label>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="5"
                  max="500"
                  value={flow}
                  onChange={(e) => {
                    const qVal = parseInt(e.target.value);
                    setFlow(qVal);
                    setSelectedPumpId(null);
                  }}
                  className="w-full accent-amber-500 h-1 bg-black rounded-lg"
                />
                <input
                  type="number"
                  value={flow}
                  onChange={(e) => {
                    setFlow(Math.max(1, parseInt(e.target.value) || 0));
                    setSelectedPumpId(null);
                  }}
                  className="w-16 text-center text-xs p-1.5 font-mono bg-black border border-white/10 text-white focus:border-amber-500 outline-none"
                />
                <span className="text-[10px] text-slate-500 uppercase font-mono font-bold">m³/h</span>
              </div>
            </div>

            <div>
              <label className="block text-[10px] uppercase text-slate-500 tracking-wider mb-1">Required Dynamic Head (H)</label>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="5"
                  max="100"
                  value={head}
                  onChange={(e) => {
                    const hVal = parseInt(e.target.value);
                    setHead(hVal);
                    if (staticHead >= hVal) {
                      setStaticHead(Math.max(0, hVal - 5));
                    }
                    setSelectedPumpId(null);
                  }}
                  className="w-full accent-amber-500 h-1 bg-black rounded-lg"
                />
                <input
                  type="number"
                  value={head}
                  onChange={(e) => {
                    const val = Math.max(1, parseInt(e.target.value) || 0);
                    setHead(val);
                    if (staticHead >= val) {
                      setStaticHead(Math.max(0, val - 3));
                    }
                    setSelectedPumpId(null);
                  }}
                  className="w-16 text-center text-xs p-1.5 font-mono bg-black border border-white/10 text-white focus:border-amber-500 outline-none"
                />
                <span className="text-[10px] text-slate-500 uppercase font-mono font-bold">m</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pb-3 border-b border-white/5">
              <div>
                <label className="block text-[10px] uppercase text-slate-500 tracking-wider mb-1" title="Static portion of system head">
                  Static Head (H_st)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    max={head - 2}
                    value={staticHead}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value) || 0;
                      setStaticHead(Math.min(head - 1, Math.max(0, v)));
                    }}
                    className="w-full text-xs p-2 bg-black border border-white/10 text-white font-mono focus:border-amber-500 outline-none"
                  />
                  <span className="text-[10px] text-slate-500 font-mono">m</span>
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase text-slate-500 tracking-wider mb-1" title="NPSH Available at pump inlet">
                  Req. NPSHa
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.1"
                    min="0.5"
                    value={npsha}
                    onChange={(e) => setNpsha(Math.max(0.1, parseFloat(e.target.value) || 1))}
                    className="w-full text-xs p-2 bg-black border border-white/10 text-white font-mono focus:border-amber-500 outline-none"
                  />
                  <span className="text-[10px] text-slate-500 font-mono">m</span>
                </div>
              </div>
            </div>

            {/* Liquid Selector */}
            <div className="space-y-3">
              <span className="block text-[10px] uppercase text-slate-500 tracking-wider font-bold">Liquid Medium Type</span>
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-black border border-white/10 rounded-sm">
                {(['water', 'viscous', 'slurry'] as LiquidType[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setLiquidType(t);
                      setSelectedPumpId(null);
                    }}
                    className={`py-1.5 rounded-xs text-[10px] font-sans font-bold uppercase tracking-wider text-center transition-all ${
                      liquidType === t
                        ? 'bg-amber-500 text-black'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t === 'water' ? 'Water' : t === 'viscous' ? 'Viscous' : 'Slurry'}
                  </button>
                ))}
              </div>

              {/* Viscous Panel fields */}
              {liquidType === 'viscous' && (
                <div className="bg-[#111111] p-4 rounded border border-white/10 space-y-3 animate-fadeIn">
                  <div className="flex items-center gap-1.5 text-slate-200 text-xs font-semibold">
                    <Droplets className="h-4 w-4 text-blue-400" />
                    <span>Viscosity Factors</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[10px] uppercase text-slate-500 mb-1">Viscosity (cSt)</label>
                      <input
                        type="number"
                        min="1"
                        value={viscosity}
                        onChange={(e) => setViscosity(Math.round(Math.max(1, parseFloat(e.target.value) || 1)))}
                        className="w-full p-2 bg-black border border-white/10 text-white font-mono focus:border-amber-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase text-slate-500 mb-1">Fluid S.G.</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.5"
                        max="2.0"
                        value={density}
                        onChange={(e) => setDensity(parseFloat(e.target.value) || 1)}
                        className="w-full p-2 bg-black border border-white/10 text-white font-mono focus:border-amber-500 outline-none"
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-amber-500/80 italic font-sans leading-relaxed">
                    HI Centrifugal standards applied: Viscous fluid friction reduces velocity indices and decreases design mechanical boundaries.
                  </p>
                </div>
              )}

              {/* Slurry Panel fields */}
              {liquidType === 'slurry' && (
                <div className="bg-[#111111] p-4 rounded border border-white/10 space-y-3 animate-fadeIn">
                  <div className="flex items-center gap-1.5 text-slate-200 text-xs font-semibold">
                    <Droplets className="h-4 w-4 text-amber-500" />
                    <span>Slurry Properties (Warman Cave)</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <label className="block text-[9px] uppercase text-slate-500 mb-1" title="Specific gravity of the solid particle">
                        Solids S.G.
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="1.0"
                        value={solidsSG}
                        onChange={(e) => setSolidsSG(parseFloat(e.target.value) || 2.65)}
                        className="w-full p-1.5 bg-black border border-white/10 text-white font-mono focus:border-amber-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] uppercase text-slate-500 mb-1" title="Percent solids by weight">
                        Conc C_w (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="65"
                        value={concentrationWt}
                        onChange={(e) => setConcentrationWt(parseInt(e.target.value) || 0)}
                        className="w-full p-1.5 bg-black border border-white/10 text-white font-mono focus:border-amber-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] uppercase text-slate-500 mb-1" title="Median solid particle diameter in mm">
                        d50 (mm)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={d50}
                        onChange={(e) => setD50(parseFloat(e.target.value) || 0.1)}
                        className="w-full p-1.5 bg-black border border-white/10 text-white font-mono focus:border-amber-500 outline-none"
                      />
                    </div>
                  </div>
                  <div className="text-[10px] text-amber-500 font-mono space-y-0.5 pt-1.5 border-t border-white/5">
                    <div>Calculated Mixture S.G.: <span className="font-bold text-white">{activeLiquidSG.toFixed(3)}</span></div>
                  </div>
                </div>
              )}
            </div>

            {/* Calculations Corrections summary */}
            <div className="bg-[#111111] p-3 rounded text-[10px] font-mono text-slate-400 space-y-1.5 border border-white/5">
              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-500 block">De-rating multipliers (HR, CQ, ER):</span>
              <div className="flex justify-between">
                <span>Head factor (HR):</span>
                <span className="font-bold text-white">{corrections.headFactor.toFixed(3)}</span>
              </div>
              <div className="flex justify-between">
                <span>Flow factor (CQ):</span>
                <span className="font-bold text-white">{corrections.flowFactor.toFixed(3)}</span>
              </div>
              <div className="flex justify-between">
                <span>Eff de-rating (ER):</span>
                <span className="font-bold text-white">{corrections.effFactor.toFixed(3)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Candidates List Column */}
      <div className="xl:col-span-8 space-y-6">
        <div className="bg-[#0b0b0b] p-6 rounded border border-white/5">
          <div className="flex items-center justify-between mb-4 border-b border-white/15 pb-3">
            <h3 className="text-sm font-serif italic text-amber-200">
              Compatible Centrifugal Models Grid ({candidatesAnalysis.filter(c => c.isValid).length} Results)
            </h3>
            
            {candidatesAnalysis.some(c => c.isValid) && (
              <button
                onClick={selectBestPump}
                className="text-[10px] bg-amber-600 hover:bg-amber-500 text-black font-bold uppercase tracking-wider px-3 py-1.5 rounded transition-colors"
              >
                Auto-Select Optimal BEP
              </button>
            )}
          </div>

          <div className="space-y-3 max-h-[310px] overflow-y-auto pr-1">
            {candidatesAnalysis.map(({ pump, isValid, speedPercent, operatingSpeedRPM, opEff, opPower, opNpshr, opNpshOk, limitsMsg, npshMsg, speedMsg }) => (
              <div
                key={pump.id}
                onClick={() => setSelectedPumpId(pump.id)}
                className={`p-4 rounded border transition-all cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  selectedPumpId === pump.id
                    ? 'border-amber-500 bg-amber-500/10'
                    : isValid
                    ? 'border-white/5 bg-[#101010] hover:border-slate-700 hover:bg-[#141414]'
                    : 'border-red-950/40 bg-red-950/5 opacity-60 hover:opacity-100'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-serif italic text-white text-sm leading-none">{pump.model}</h4>
                    {isValid ? (
                      <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider">
                        Compatible
                      </span>
                    ) : (
                      <span className="bg-red-500/10 text-red-400 border border-red-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider">
                        Excluded
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-sans">
                    <span>{pump.manufacturer}</span>
                    <span>•</span>
                    <span className="font-mono text-[10px] text-slate-400">{pump.category} metallurgy</span>
                  </div>
                </div>

                {isValid ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono">
                    <div className="text-center md:text-left">
                      <div className="text-slate-500 font-sans text-[9px] uppercase tracking-wider">Speed Required</div>
                      <div className="text-slate-200 font-bold mt-0.5">{speedPercent}% ({operatingSpeedRPM} RPM)</div>
                    </div>
                    <div className="text-center md:text-left">
                      <div className="text-slate-500 font-sans text-[9px] uppercase tracking-wider">Duty Eff</div>
                      <div className="text-emerald-400 font-bold mt-0.5">{opEff.toFixed(1)}%</div>
                    </div>
                    <div className="text-center md:text-left">
                      <div className="text-slate-500 font-sans text-[9px] uppercase tracking-wider">Shaft Power</div>
                      <div className="text-slate-200 font-bold mt-0.5">{opPower.toFixed(1)} kW</div>
                    </div>
                    <div className="text-center md:text-left">
                      <div className="text-slate-500 font-sans text-[9px] uppercase tracking-wider">NPSH Req</div>
                      <div className={`font-bold mt-0.5 ${opNpshOk ? 'text-slate-200' : 'text-red-400 font-black animate-pulse'}`}>
                        {opNpshr.toFixed(1)} m
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-red-400 font-mono text-[10px] leading-none flex items-center gap-1.5 bg-red-950/20 px-2.5 py-1.5 rounded border border-red-900/35">
                    <AlertCircle className="h-3.5 w-3.5 text-red-500 shrink-0" />
                    <span>{limitsMsg || npshMsg || speedMsg || 'Exceeds hydraulic boundaries'}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Selected Candidate Detailed Operating Stats */}
        {selectedAnalysis ? (
          <div className="bg-[#0b0b0b] p-6 rounded border border-white/5 space-y-6">
            <div className="border-b border-white/10 pb-3 flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-serif italic text-amber-200">
                Performance Dynamics: {selectedAnalysis.pump.model}
              </h4>
              <div className="text-[10px] text-slate-500 font-mono uppercase tracking-wide">
                Specification: {selectedAnalysis.pump.speed} RPM // {selectedAnalysis.pump.impellerDiameter}mm // {selectedAnalysis.pump.material || 'Hi-Chrome'}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-black p-4 rounded border border-white/5 flex items-center gap-3">
                <Gauge className="h-8 w-8 text-amber-500" />
                <div>
                  <div className="text-[9px] text-slate-500 uppercase tracking-widest font-bold">Operating Speed</div>
                  <div className="text-base font-mono font-bold text-slate-200 mt-0.5">
                    {selectedAnalysis.operatingSpeedRPM} <span className="text-[10px] text-slate-500 font-normal">RPM</span>
                  </div>
                  <div className="text-[10px] text-amber-500 font-mono mt-0.5">{selectedAnalysis.speedPercent}% of nominal</div>
                </div>
              </div>

              <div className="bg-black p-4 rounded border border-white/5 flex items-center gap-3">
                <Zap className="h-8 w-8 text-emerald-500" />
                <div>
                  <div className="text-[9px] text-slate-500 uppercase tracking-widest font-bold">Duty Efficiency</div>
                  <div className="text-base font-mono font-bold text-emerald-400 mt-0.5">
                    {selectedAnalysis.opEff.toFixed(1)} <span className="text-[10px] text-slate-500 font-normal">%</span>
                  </div>
                  <div className="text-[10px] text-emerald-500/80 font-mono mt-0.5">De-rated BEP: {(selectedAnalysis.pump.effPoints[1].value * corrections.effFactor).toFixed(1)}%</div>
                </div>
              </div>

              <div className="bg-black p-4 rounded border border-white/5 flex items-center gap-3">
                <BarChart2 className="h-8 w-8 text-blue-500" />
                <div>
                  <div className="text-[9px] text-slate-500 uppercase tracking-widest font-bold">Power Draw</div>
                  <div className="text-base font-mono font-bold text-slate-200 mt-0.5">
                    {selectedAnalysis.opPower.toFixed(1)} <span className="text-[10px] text-slate-500 font-normal">kW</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-sans mt-0.5">{activeLiquidSG.toFixed(2)} S.G. fluid load</div>
                </div>
              </div>
            </div>

            {/* Operating Point Curve Plot Frame */}
            <div className="space-y-3">
              <span className="block text-[10px] uppercase text-slate-500 tracking-widest font-bold">
                Duty vs System Operating Point Curve
              </span>
              <PumpChart
                pump={selectedAnalysis.pump}
                speedPercent={selectedAnalysis.speedPercent}
                systemCurve={systemCurve}
                operatingPoint={{
                  flow: flow,
                  head: head,
                  eff: selectedAnalysis.opEff,
                  power: selectedAnalysis.opPower,
                  npsh: selectedAnalysis.opNpshr
                }}
              />
            </div>
          </div>
        ) : (
          <div className="bg-black border border-dashed border-white/10 p-16 text-center rounded flex flex-col items-center justify-center space-y-3">
            <Gauge className="h-8 w-8 text-slate-700 animate-pulse" />
            <h3 className="font-serif italic text-slate-400 text-sm">Pump Performance Solver</h3>
            <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
              Click any candidate pump model on the matching grid above to visualize detailed hydraulic de-ratings, real-time power calculations, and dynamic operating point charts.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
