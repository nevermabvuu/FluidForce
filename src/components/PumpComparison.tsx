import React, { useState, useMemo } from 'react';
import { Pump } from '../types';
import { evaluateQuadratic } from '../utils/math';
import { Columns, ArrowRightLeft } from 'lucide-react';

interface PumpComparisonProps {
  pumps: Pump[];
}

export default function PumpComparison({ pumps }: PumpComparisonProps) {
  // Store up to 3 pump IDs to compare
  const [comparedIds, setComparedIds] = useState<string[]>([]);

  const togglePumpSelection = (id: string) => {
    if (comparedIds.includes(id)) {
      setComparedIds(comparedIds.filter(x => x !== id));
    } else {
      if (comparedIds.length >= 3) {
        alert('You can compare a maximum of 3 pumps side-by-side.');
        return;
      }
      setComparedIds([...comparedIds, id]);
    }
  };

  const comparedPumps = useMemo(() => {
    return pumps.filter(p => comparedIds.includes(p.id));
  }, [pumps, comparedIds]);

  // Overall limits for comparison plotting
  const graphLimits = useMemo(() => {
    if (comparedPumps.length === 0) return { maxFlow: 100, maxHead: 50 };
    
    const maxFlow = Math.max(...comparedPumps.map(p => p.maxFlow)) * 1.15;
    const maxHead = Math.max(...comparedPumps.map(p => {
      const h0 = evaluateQuadratic(p.coeffHead, 0);
      return Math.max(h0, ...p.headPoints.map(pt => pt.value));
    })) * 1.15;

    return {
      maxFlow: Math.ceil(maxFlow),
      maxHead: Math.ceil(maxHead)
    };
  }, [comparedPumps]);

  // Premium colors configured to pop on deep dark slate panels
  const colors = ['#ea580c', '#3b82f6', '#10b981']; // Amber-Orange, Royal Blue, Emerald Green

  // Generate curves arrays
  const comparedCurves = useMemo(() => {
    return comparedPumps.map((pump, idx) => {
      const pointsCount = 60;
      const pts = [];
      const fLimit = pump.maxFlow * 1.1;
      
      for (let i = 0; i <= pointsCount; i++) {
        const q = (fLimit * i) / pointsCount;
        const qNom = q; // At nominal speed (100%)
        const h = Math.max(0, evaluateQuadratic(pump.coeffHead, qNom));
        const eff = Math.max(0, evaluateQuadratic(pump.coeffEff, qNom));
        const pwr = Math.max(0, evaluateQuadratic(pump.coeffPwr, qNom));
        pts.push({ flow: q, head: h, eff, pwr });
      }

      return {
        pump,
        points: pts,
        color: colors[idx]
      };
    });
  }, [comparedPumps]);

  // Dimensions
  const padding = { top: 20, right: 30, bottom: 40, left: 50 };
  const width = 600;
  const height = 300;

  const chartX = (val: number) => {
    return padding.left + (val / graphLimits.maxFlow) * (width - padding.left - padding.right);
  };

  const chartY = (val: number) => {
    return height - padding.bottom - (val / graphLimits.maxHead) * (height - padding.top - padding.bottom);
  };

  return (
    <div className="space-y-6 animate-fadeIn font-sans">
      {/* Selection row */}
      <div className="bg-[#0d0d0d] p-6 rounded border border-white/5 space-y-4">
        <h3 className="text-sm font-serif italic text-amber-200 border-b border-amber-900/50 pb-2 flex items-center gap-2">
          <Columns className="h-4 w-4 text-amber-500" />
          Select Pumps in Database to Compare Side-by-Side (Max 3)
        </h3>

        <div className="flex flex-wrap gap-2">
          {pumps.map((p) => {
            const isSel = comparedIds.includes(p.id);
            const indexInSelection = comparedIds.indexOf(p.id);
            return (
              <button
                key={p.id}
                onClick={() => togglePumpSelection(p.id)}
                className={`px-3 py-2 rounded text-[11px] font-bold uppercase tracking-wider border transition-all flex items-center gap-2 ${
                  isSel
                    ? 'border-amber-500 bg-amber-500/10 text-amber-400 shadow-sm'
                    : 'border-white/5 hover:border-white/10 bg-[#121212] hover:bg-[#161616] text-slate-400 hover:text-white'
                }`}
              >
                {isSel && (
                  <span
                    className="h-2 w-2 rounded-full block animate-pulse"
                    style={{ backgroundColor: colors[indexInSelection] }}
                  />
                )}
                {p.model}
                <span className="font-mono text-[9px] text-slate-400 bg-black border border-white/10 px-1 py-0.5 rounded">
                  {p.category}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {comparedPumps.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Table Specs comparison */}
          <div className="lg:col-span-6 bg-[#0d0d0d] p-6 rounded border border-white/5 overflow-x-auto shadow-2xl">
            <h4 className="text-sm font-serif italic text-amber-200 mb-4 border-b border-white/5 pb-2">Specs Comparison Grid</h4>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-slate-500 font-bold py-2.5">
                  <th className="py-2 text-[10px] uppercase tracking-wider">Specification</th>
                  {comparedCurves.map((cc, i) => (
                    <th key={`th-${cc.pump.id}`} className="py-2 px-3 text-[11px] font-serif italic" style={{ color: cc.color }}>
                      {cc.pump.model}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-sans">
                <tr className="hover:bg-white/5">
                  <td className="py-3 font-medium text-slate-500">Manufacturer</td>
                  {comparedPumps.map((p) => (
                    <td key={`v1-${p.id}`} className="py-3 px-3 font-semibold text-slate-200">
                      {p.manufacturer}
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-white/5">
                  <td className="py-3 font-medium text-slate-500">Fluid Category</td>
                  {comparedPumps.map((p) => (
                    <td key={`v2-${p.id}`} className="py-3 px-3 font-mono text-slate-300">
                      {p.category}
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-white/5">
                  <td className="py-3 font-medium text-slate-500">Lining / Metallurgy</td>
                  {comparedPumps.map((p) => (
                    <td key={`v3-${p.id}`} className="py-3 px-3 text-slate-300 truncate max-w-[120px]" title={p.material}>
                      {p.material || 'Cast Iron'}
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-white/5">
                  <td className="py-3 font-medium text-slate-500">Design speed</td>
                  {comparedPumps.map((p) => (
                    <td key={`v4-${p.id}`} className="py-3 px-3 font-mono text-slate-300">
                      {p.speed} RPM
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-white/5">
                  <td className="py-3 font-medium text-slate-500">Impeller Diameter</td>
                  {comparedPumps.map((p) => (
                    <td key={`v5-${p.id}`} className="py-3 px-3 font-mono text-slate-300">
                      {p.impellerDiameter} mm
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-white/5">
                  <td className="py-3 font-medium text-slate-500">HQ Envelope</td>
                  {comparedPumps.map((p) => (
                    <td key={`v6-${p.id}`} className="py-3 px-3 font-mono text-slate-300">
                      {p.minFlow} - {p.maxFlow} m³/h
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-white/5">
                  <td className="py-3 font-medium text-slate-500">Shutoff Head</td>
                  {comparedPumps.map((p) => (
                    <td key={`v7-${p.id}`} className="py-3 px-3 font-mono font-bold text-amber-500">
                      {evaluateQuadratic(p.coeffHead, 0).toFixed(1)} m
                    </td>
                  ))}
                </tr>
                <tr className="hover:bg-white/5">
                  <td className="py-3 font-medium text-slate-500">BEP (Water)</td>
                  {comparedPumps.map((p) => {
                    const bQ = p.headPoints[1].flow;
                    const bH = p.headPoints[1].value;
                    const bE = p.effPoints[1].value;
                    return (
                      <td key={`v8-${p.id}`} className="py-3 px-3 font-mono text-slate-300">
                        <div className="font-bold text-[#10b981]">{bE.toFixed(0)}% Eff</div>
                        <div className="text-[10px] text-slate-500">at {bQ} m³/h @ {bH}m</div>
                      </td>
                    );
                  })}
                </tr>
                <tr className="hover:bg-white/5">
                  <td className="py-3 font-medium text-slate-500">Power at BEP</td>
                  {comparedPumps.map((p) => {
                    const bQ = p.headPoints[1].flow;
                    const bP = evaluateQuadratic(p.coeffPwr, bQ);
                    return (
                      <td key={`v9-${p.id}`} className="py-3 px-3 font-mono text-slate-200 font-semibold">
                        {bP.toFixed(1)} kW
                      </td>
                    );
                  })}
                </tr>
                <tr className="hover:bg-white/5">
                  <td className="py-3 font-medium text-slate-500">NPSH Req (BEP)</td>
                  {comparedPumps.map((p) => {
                    const bQ = p.headPoints[1].flow;
                    const bN = evaluateQuadratic(p.coeffNpsh, bQ);
                    return (
                      <td key={`v10-${p.id}`} className="py-3 px-3 font-mono text-purple-400 font-semibold">
                        {bN.toFixed(1)} m
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Graphical Comparison */}
          <div className="lg:col-span-6 bg-[#0d0d0d] p-6 rounded border border-white/5 space-y-4 shadow-2xl">
            <h4 className="text-sm font-serif italic text-amber-200">Overlaid Catalog Performance Head-curves</h4>
            
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
              {/* Axes lines */}
              <line x1={padding.left} y1={height - padding.bottom} x2={width - padding.right} y2={height - padding.bottom} stroke="rgba(255, 255, 255, 0.2)" strokeWidth="1.2" />
              <line x1={padding.left} y1={padding.top} x2={padding.left} y2={height - padding.bottom} stroke="rgba(255, 255, 255, 0.2)" strokeWidth="1.2" />

              {/* Grid lines */}
              {Array.from({ length: 5 }).map((_, i) => {
                const xVal = (graphLimits.maxFlow * i) / 4;
                const yVal = (graphLimits.maxHead * i) / 4;
                return (
                  <g key={`comp-grid-${i}`}>
                    <line x1={chartX(xVal)} y1={padding.top} x2={chartX(xVal)} y2={height - padding.bottom} stroke="rgba(255,255,255,0.06)" strokeWidth="0.7" strokeDasharray="2 2" />
                    <line x1={padding.left} y1={chartY(yVal)} x2={width - padding.right} y2={chartY(yVal)} stroke="rgba(255,255,255,0.06)" strokeWidth="0.7" strokeDasharray="2 2" />
                  </g>
                );
              })}

              {/* Ticks X */}
              {Array.from({ length: 5 }).map((_, i) => {
                const val = (graphLimits.maxFlow * i) / 4;
                return (
                  <text key={`cx-${i}`} x={chartX(val)} y={height - padding.bottom + 15} textAnchor="middle" className="fill-slate-500 font-mono text-[9px] font-bold">
                    {val.toFixed(0)}
                  </text>
                );
              })}
              <text x={(width + padding.left - padding.right) / 2} y={height - 5} className="fill-slate-400 font-sans font-bold text-[10px] uppercase tracking-wider" textAnchor="middle">
                Flow Rate Rate (Q) — m³/h
              </text>

              {/* Ticks Y */}
              {Array.from({ length: 5 }).map((_, i) => {
                const val = (graphLimits.maxHead * i) / 4;
                return (
                  <text key={`cy-${i}`} x={padding.left - 8} y={chartY(val) + 3} textAnchor="end" className="fill-slate-400 font-mono text-[9px]">
                    {val.toFixed(0)}
                  </text>
                );
              })}
              <text x={12} y={(height + padding.top - padding.bottom) / 2} transform={`rotate(-90 12 ${(height + padding.top - padding.bottom) / 2})`} className="fill-slate-400 font-sans font-bold text-[10px] uppercase tracking-wider" textAnchor="middle">
                Total Dynamic Head (H) — meters
              </text>

              {/* Overlaid Head curves */}
              {comparedCurves.map((cc, i) => (
                <path
                  key={`cur-${cc.pump.id}`}
                  d={`M ${cc.points.map(p => `${chartX(p.flow)},${chartY(p.head)}`).join(' L ')}`}
                  fill="none"
                  stroke={cc.color}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              ))}
            </svg>

            {/* Custom Legend */}
            <div className="flex flex-wrap items-center justify-center gap-4 text-[10px] font-mono uppercase pb-2 border-t border-white/5">
              {comparedCurves.map((cc, idx) => (
                <div key={`leg-${cc.pump.id}`} className="flex items-center gap-1.5 bg-black/40 px-2.5 py-1 rounded border border-white/10">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cc.color }} />
                  <span style={{ color: cc.color }} className="font-bold">{cc.pump.model}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-black border border-dashed border-white/10 py-16 text-center rounded flex flex-col items-center justify-center space-y-3">
          <ArrowRightLeft className="h-10 w-10 text-slate-700 animate-pulse" />
          <h3 className="font-serif italic text-slate-400 text-sm">Pump Comparison Matrix</h3>
          <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
            Select catalog stage models in the checkbox selector list above to overlay high-res Head-vs-Flow charts, motor power limits, and BEP specifications side-by-side.
          </p>
        </div>
      )}
    </div>
  );
}
