import React, { useState, useMemo, useRef } from 'react';
import { Pump, CurvePoint, SystemCurvePoint } from '../types';
import { evaluateQuadratic } from '../utils/math';
import { Maximize2, Layers, Grid3X3, Eye, Zap, Shield, Sparkles } from 'lucide-react';

interface PumpChartProps {
  pump: Pump;
  speedPercent?: number; // 50 to 110%
  showIsolines?: boolean;
  isolineType?: 'efficiency' | 'power' | 'npsh' | 'none';
  systemCurve?: SystemCurvePoint[];
  operatingPoint?: { flow: number; head: number; eff: number; power: number; npsh: number } | null;
}

export default function PumpChart({
  pump,
  speedPercent = 100,
  showIsolines = false,
  isolineType = 'efficiency',
  systemCurve,
  operatingPoint
}: PumpChartProps) {
  const [chartMode, setChartMode] = useState<'composite' | 'isoline' | 'standalone'>('composite');
  const [hoverFlow, setHoverFlow] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Speed ratio r
  const r = speedPercent / 100;

  // Flow range limits for plotting
  const maxFlowPlot = useMemo(() => {
    // Generate a reasonable X limit extending slightly past maxFlow
    return Math.ceil(pump.maxFlow * 1.15);
  }, [pump.maxFlow]);

  const maxHeadPlot = useMemo(() => {
    // Get head at shutoff, BEP, and max
    const h0 = evaluateQuadratic(pump.coeffHead, 0);
    const hMax = Math.max(h0, ...pump.headPoints.map(p => p.value));
    return Math.ceil(hMax * 1.2);
  }, [pump.coeffHead, pump.headPoints]);

  const maxPwrPlot = useMemo(() => {
    const p0 = evaluateQuadratic(pump.coeffPwr, 0);
    const pMax = Math.max(p0, ...pump.pwrPoints.map(p => p.value));
    return Math.ceil(pMax * 1.2);
  }, [pump.coeffPwr, pump.pwrPoints]);

  const maxNpshPlot = useMemo(() => {
    const nMax = Math.max(...pump.npshPoints.map(p => p.value));
    return Math.ceil(nMax * 1.3);
  }, [pump.npshPoints]);

  // Generate curves data points for active speed
  const activeCurves = useMemo(() => {
    const pointsCount = 100;
    const items = [];
    const maxF = pump.maxFlow * r * 1.1;
    
    for (let i = 0; i <= pointsCount; i++) {
      const qAct = (maxF * i) / pointsCount;
      // Map to nominal flow to evaluate quadratic equations
      const qNom = qAct / r;
      
      const headNom = Math.max(0, evaluateQuadratic(pump.coeffHead, qNom));
      const effNom = Math.max(0, evaluateQuadratic(pump.coeffEff, qNom));
      const pwrNom = Math.max(0, evaluateQuadratic(pump.coeffPwr, qNom));
      const npshNom = Math.max(0, evaluateQuadratic(pump.coeffNpsh, qNom));

      // Subject to affinity laws
      const headAct = headNom * r * r;
      const effAct = effNom; // Efficiency holds constant at equivalent nominal flow
      const pwrAct = pwrNom * r * r * r;
      const npshAct = npshNom * r * r;

      items.push({
        flow: qAct,
        head: headAct,
        efficiency: effAct,
        power: pwrAct,
        npsh: npshAct
      });
    }
    return items;
  }, [pump, r]);

  // Generate 5 speed steps curves for Isoline View
  const speedSteps = [0.6, 0.7, 0.8, 0.9, 1.0];

  const isolinesData = useMemo(() => {
    if (isolineType === 'none') return [];

    const lines = [];

    if (isolineType === 'efficiency') {
      // Draw efficiency isolines for: 40%, 50%, 60%, 70%, 75%, 80%, BEP
      const targetEfficiencies = [40, 50, 60, 65, 70, 75, 80, Math.floor(pump.effPoints[1].value)];
      const filteredEffs = targetEfficiencies.filter(e => e > 0 && e <= pump.effPoints[1].value + 1);

      for (const effTarget of filteredEffs) {
        // Solve A*q^2 + B*q + C = effTarget
        const [a, b, c] = pump.coeffEff;
        const C_adj = c - effTarget;
        const disc = b * b - 4 * a * C_adj;

        if (disc >= 0) {
          const qRoots = [];
          const r1 = (-b + Math.sqrt(disc)) / (2 * a);
          const r2 = (-b - Math.sqrt(disc)) / (2 * a);
          
          if (r1 >= 0 && r1 <= pump.maxFlow * 1.1) qRoots.push(r1);
          if (r2 >= 0 && r2 <= pump.maxFlow * 1.1 && Math.abs(r1 - r2) > 1) qRoots.push(r2);

          for (const qNom of qRoots) {
            // Find head at this nominal flow
            const hNom = evaluateQuadratic(pump.coeffHead, qNom);
            // This isoline traces H = (hNom / qNom^2) * Q^2
            // We'll calculate points for speed ratio going from 0.5 to 1.1
            const pts = [];
            const k = hNom / (qNom * qNom || 1);

            for (let s = 0.5; s <= 1.1; s += 0.05) {
              const qIsoline = s * qNom;
              const hIsoline = k * qIsoline * qIsoline;
              pts.push({ flow: qIsoline, head: hIsoline });
            }

            lines.push({
              label: `${effTarget}%`,
              points: pts,
              color: '#10b981', // Emerald
              value: effTarget
            });
          }
        }
      }
    } else if (isolineType === 'power') {
      // Draw constant power curves
      // P = (H_nom * Q_nom / eff) * r^3 -> we can solve or approximate power lines
      // Let's create lines of constant power: 5hp, 10hp, 20hp etc.
      const maxPNom = evaluateQuadratic(pump.coeffPwr, pump.effPoints[1].flow);
      const powers = [2, 5, 10, 15, 22, 30, 45, 55, 75, 90, 110, 132].filter(p => p < maxPNom * 1.5);

      for (const pTarget of powers) {
        const pts = [];
        // Map combinations of speed ratio and nominal flow that yield pTarget
        // Since P_act = P_nom * r^3 = pTarget -> r = (pTarget / P_nom)^(1/3)
        // Let's iterate over nominal flows from min to max
        for (let qNom = pump.minFlow * 0.5; qNom <= pump.maxFlow * 1.15; qNom += (pump.maxFlow / 40)) {
          const pNom = evaluateQuadratic(pump.coeffPwr, qNom);
          if (pNom > 0.1) {
            const speedRatio = Math.pow(pTarget / pNom, 1/3);
            if (speedRatio >= 0.5 && speedRatio <= 1.1) {
              const qIsoline = speedRatio * qNom;
              const hNom = evaluateQuadratic(pump.coeffHead, qNom);
              const hIsoline = hNom * speedRatio * speedRatio;
              pts.push({ flow: qIsoline, head: hIsoline });
            }
          }
        }

        // Sort by flow
        pts.sort((a, b) => a.flow - b.flow);

        if (pts.length > 2) {
          lines.push({
            label: `${pTarget} kW`,
            points: pts,
            color: '#3b82f6', // blue
            value: pTarget
          });
        }
      }
    } else if (isolineType === 'npsh') {
      // Constant NPSHR curves
      const targetNpshs = [2, 3, 4, 5, 6, 7, 8].filter(n => n <= maxNpshPlot);
      
      for (const nTarget of targetNpshs) {
        const pts = [];
        // NPSH_act = NPSH_nom * r^2 = nTarget -> r = Math.sqrt(nTarget / NPSH_nom)
        for (let qNom = pump.minFlow * 0.4; qNom <= pump.maxFlow * 1.15; qNom += (pump.maxFlow / 40)) {
          const nNom = evaluateQuadratic(pump.coeffNpsh, qNom);
          if (nNom > 0.1) {
            const speedRatio = Math.sqrt(nTarget / nNom);
            if (speedRatio >= 0.5 && speedRatio <= 1.1) {
              const qIsoline = speedRatio * qNom;
              const hNom = evaluateQuadratic(pump.coeffHead, qNom);
              const hIsoline = hNom * speedRatio * speedRatio;
              pts.push({ flow: qIsoline, head: hIsoline });
            }
          }
        }
        pts.sort((a, b) => a.flow - b.flow);
        if (pts.length > 2) {
          lines.push({
            label: `${nTarget} m`,
            points: pts,
            color: '#f59e0b', // amber
            value: nTarget
          });
        }
      }
    }

    return lines;
  }, [pump, isolineType, maxNpshPlot]);

  // Handle Chart Canvas Dimensions
  const padding = { top: 30, right: 60, bottom: 50, left: 60 };
  const width = 640;
  const height = 400;

  const chartX = (val: number) => {
    return padding.left + (val / maxFlowPlot) * (width - padding.left - padding.right);
  };

  const chartYLeft = (val: number, maxVal = maxHeadPlot) => {
    return height - padding.bottom - (val / maxVal) * (height - padding.top - padding.bottom);
  };

  const chartYRight = (val: number, maxVal = 100) => {
    return height - padding.bottom - (val / maxVal) * (height - padding.top - padding.bottom);
  };

  // Safe coordinate parse
  const getCoordinatesStr = (pts: { flow: number; head: number }[]) => {
    return pts
      .map(p => `${chartX(p.flow)},${chartYLeft(p.head)}`)
      .filter(coord => !coord.includes('NaN'))
      .join(' ');
  };

  // Get active curves hover properties
  const hoverStats = useMemo(() => {
    if (hoverFlow === null) return null;
    const qNom = hoverFlow / r;
    const headNom = Math.max(0, evaluateQuadratic(pump.coeffHead, qNom));
    const effNom = Math.max(0, evaluateQuadratic(pump.coeffEff, qNom));
    const pwrNom = Math.max(0, evaluateQuadratic(pump.coeffPwr, qNom));
    const npshNom = Math.max(0, evaluateQuadratic(pump.coeffNpsh, qNom));

    return {
      flow: hoverFlow,
      head: headNom * r * r,
      efficiency: effNom,
      power: pwrNom * r * r * r,
      npsh: npshNom * r * r
    };
  }, [hoverFlow, pump, r]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement, MouseEvent>) => {
    if (!containerRef.current) return;
    const svgRect = e.currentTarget.getBoundingClientRect();
    const mouseX = e.clientX - svgRect.left;
    
    // Reverse math for flow value
    const chartAreaWidth = width - padding.left - padding.right;
    const relativeX = mouseX - padding.left;
    
    if (relativeX >= 0 && relativeX <= chartAreaWidth) {
      const q = (relativeX / chartAreaWidth) * maxFlowPlot;
      setHoverFlow(q);
    } else {
      setHoverFlow(null);
    }
  };

  const handleMouseLeave = () => {
    setHoverFlow(null);
  };

  return (
    <div ref={containerRef} className="space-y-4">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0d0d0d] p-3 rounded-lg border border-white/10">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-slate-500 font-semibold tracking-wider uppercase">Chart Mode:</span>
          <div className="inline-flex rounded border border-white/10 p-0.5 bg-black shadow-inner">
            <button
              onClick={() => setChartMode('composite')}
              className={`flex items-center gap-1 px-2.5 py-1 text-[9px] uppercase tracking-wider transition-all rounded-sm font-sans font-bold ${
                chartMode === 'composite'
                  ? 'bg-amber-500 text-black'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="h-3 w-3" />
              Composite (Warman)
            </button>
            <button
              onClick={() => setChartMode('isoline')}
              className={`flex items-center gap-1 px-2.5 py-1 text-[9px] uppercase tracking-wider transition-all rounded-sm font-sans font-bold ${
                chartMode === 'isoline'
                  ? 'bg-amber-500 text-black'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Grid3X3 className="h-3 w-3" />
              Isoline Overlay
            </button>
            <button
              onClick={() => setChartMode('standalone')}
              className={`flex items-center gap-1 px-2.5 py-1 text-[9px] uppercase tracking-wider transition-all rounded-sm font-sans font-bold ${
                chartMode === 'standalone'
                  ? 'bg-amber-500 text-black'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Maximize2 className="h-3 w-3" />
              Standalone Grid
            </button>
          </div>
        </div>

        {/* Dynamic Legend / Mode info */}
        <div className="flex flex-wrap items-center gap-4 text-[10px] font-mono text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-3 rounded-xs bg-amber-500 block" />
            <span>HQ Flow-Head ({speedPercent}%)</span>
          </div>

          {chartMode === 'composite' && (
            <>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-3 rounded-xs bg-emerald-500 block border-b border-dashed" />
                <span>Eff (%)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-3 rounded-xs bg-blue-500 block" />
                <span>Power (kW)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-3 rounded-xs bg-purple-500 block" />
                <span>NPSHR (m)</span>
              </div>
            </>
          )}
        </div>
      </div>

      {chartMode === 'composite' && (
        <div className="bg-[#0b0b0b] p-5 rounded-lg border border-white/5 relative overflow-x-auto shadow-2xl">
          {/* Main SVG Composite Plot */}
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto min-w-[550px] overflow-visible"
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
          >
            {/* Grid Lines */}
            {Array.from({ length: 6 }).map((_, i) => {
              const xVal = (maxFlowPlot * i) / 5;
              const yPct = i / 5;
              const xCoord = chartX(xVal);
              const yCoord = padding.top + yPct * (height - padding.top - padding.bottom);
              return (
                <g key={`grid-${i}`}>
                  {/* Vertical lines */}
                  <line
                    x1={xCoord}
                    y1={padding.top}
                    x2={xCoord}
                    y2={height - padding.bottom}
                    stroke="rgba(255, 255, 255, 0.06)"
                    strokeDasharray="2 2"
                    strokeWidth="0.7"
                  />
                  {/* Horizontal lines */}
                  <line
                    x1={padding.left}
                    y1={yCoord}
                    x2={width - padding.right}
                    y2={yCoord}
                    stroke="rgba(255, 255, 255, 0.06)"
                    strokeDasharray="2 2"
                    strokeWidth="0.7"
                  />
                </g>
              );
            })}

            {/* X Axis (Flow) */}
            <line
              x1={padding.left}
              y1={height - padding.bottom}
              x2={width - padding.right}
              y2={height - padding.bottom}
              stroke="rgba(255, 255, 255, 0.2)"
              strokeWidth="1.2"
            />
            {/* Left Y Axis (Head) */}
            <line
              x1={padding.left}
              y1={padding.top}
              x2={padding.left}
              y2={height - padding.bottom}
              stroke="rgba(255, 255, 255, 0.2)"
              strokeWidth="1.2"
            />
            {/* Right Y-Axis (Efficiency & Power scale) */}
            <line
              x1={width - padding.right}
              y1={padding.top}
              x2={width - padding.right}
              y2={height - padding.bottom}
              stroke="rgba(255, 255, 255, 0.2)"
              strokeWidth="1.2"
            />

            {/* Labels and ticks */}
            {/* X-Ticks */}
            {Array.from({ length: 6 }).map((_, i) => {
              const val = (maxFlowPlot * i) / 5;
              return (
                <text
                  key={`xt-${i}`}
                  x={chartX(val)}
                  y={height - padding.bottom + 18}
                  textAnchor="middle"
                  className="fill-slate-500 font-mono text-[9px] font-bold"
                >
                  {val.toFixed(0)}
                </text>
              );
            })}
            <text
              x={(width + padding.left - padding.right) / 2}
              y={height - 10}
              className="fill-slate-400 font-sans font-semibold text-[10px] uppercase tracking-wider"
              textAnchor="middle"
            >
              Flow Rate (Q) — m³/h
            </text>

            {/* Left Y-Ticks (Head) */}
            {Array.from({ length: 6 }).map((_, i) => {
              const val = (maxHeadPlot * (5 - i)) / 5;
              return (
                <text
                  key={`yl-${i}`}
                  x={padding.left - 8}
                  y={padding.top + (i / 5) * (height - padding.top - padding.bottom) + 3}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[9px]"
                >
                  {val.toFixed(1)}
                </text>
              );
            })}
            
            <text
              x={15}
              y={(height + padding.top - padding.bottom) / 2}
              transform={`rotate(-90 15 ${(height + padding.top - padding.bottom) / 2})`}
              className="fill-slate-400 font-sans font-semibold text-[10px] uppercase tracking-wider"
              textAnchor="middle"
            >
              Total Dynamic Head (H) — meters
            </text>

            {/* Right Y-Ticks (Efficiency, Power, NPSH mixed) */}
            {/* Efficiency is 0-100% on right axis */}
            {Array.from({ length: 6 }).map((_, i) => {
              const val = 100 - i * 20;
              return (
                <g key={`yr-${i}`}>
                   <text
                    x={width - padding.right + 8}
                    y={padding.top + (i / 5) * (height - padding.top - padding.bottom) + 3}
                    textAnchor="start"
                    className="fill-slate-400 font-mono text-[9px]"
                  >
                    {val}%
                  </text>
                </g>
              );
            })}
            <text
              x={width - 15}
              y={(height + padding.top - padding.bottom) / 2}
              transform={`rotate(90 ${width - 15} ${(height + padding.top - padding.bottom) / 2})`}
              className="fill-slate-400 font-sans font-semibold text-[10px] uppercase tracking-wider"
              textAnchor="middle"
            >
              Efficiency / Power / NPSH Scale
            </text>

            {/* Curves */}
            {/* 1. Head Curve (Amber Theme) */}
            <path
              d={`M ${activeCurves.map(c => `${chartX(c.flow)},${chartYLeft(c.head)}`).join(' L ')}`}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* 2. Efficiency Curve (Emerald) */}
            <path
              d={`M ${activeCurves.map(c => `${chartX(c.flow)},${chartYRight(c.efficiency)}`).join(' L ')}`}
              fill="none"
              stroke="#10b981"
              strokeWidth="2"
              strokeDasharray="4 4"
            />

            {/* 3. Power Curve (Blue) */}
            <path
              d={`M ${activeCurves.map(c => `${chartX(c.flow)},${chartYRight((c.power / maxPwrPlot) * 100)}`).join(' L ')}`}
              fill="none"
              stroke="#3b82f6"
              strokeWidth="2"
            />

            {/* 4. NPSH Curve (Purple) */}
            <path
              d={`M ${activeCurves.map(c => `${chartX(c.flow)},${chartYRight((c.npsh / maxNpshPlot) * 100)}`).join(' L ')}`}
              fill="none"
              stroke="#a855f7"
              strokeWidth="2"
            />

            {/* System Curve Overlay */}
            {systemCurve && systemCurve.length > 0 && (
              <path
                d={`M ${systemCurve.map(c => `${chartX(c.flow)},${chartYLeft(c.systemHead)}`).join(' L ')}`}
                fill="none"
                stroke="#ec4899"
                strokeWidth="2.5"
                strokeDasharray="3 3"
              />
            )}

            {/* Operating Point */}
            {operatingPoint && (
              <g>
                <circle
                  cx={chartX(operatingPoint.flow)}
                  cy={chartYLeft(operatingPoint.head)}
                  r="8"
                  className="fill-rose-500 stroke-white stroke-2 animate-ping opacity-30"
                />
                <circle
                  cx={chartX(operatingPoint.flow)}
                  cy={chartYLeft(operatingPoint.head)}
                  r="6"
                  className="fill-rose-500 stroke-[#0a0a0a] stroke-2 shadow-sm"
                />
                
                {/* Lines to axes */}
                <line
                  x1={chartX(operatingPoint.flow)}
                  y1={chartYLeft(operatingPoint.head)}
                  x2={padding.left}
                  y2={chartYLeft(operatingPoint.head)}
                  stroke="#ec4899"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                  opacity="0.8"
                />
                <line
                  x1={chartX(operatingPoint.flow)}
                  y1={chartYLeft(operatingPoint.head)}
                  x2={chartX(operatingPoint.flow)}
                  y2={height - padding.bottom}
                  stroke="#ec4899"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                  opacity="0.8"
                />

                {/* Operating Point Labels */}
                <g transform={`translate(${chartX(operatingPoint.flow) + 12 > width - 130 ? chartX(operatingPoint.flow) - 122 : chartX(operatingPoint.flow) + 12}, ${chartYLeft(operatingPoint.head) - 12})`}>
                  <rect
                    width="115"
                    height="45"
                    rx="4"
                    fill="#000000"
                    stroke="#ffffff1c"
                    strokeWidth="1"
                    className="shadow-2xl"
                  />
                  <text x="8" y="15" className="fill-slate-300 font-sans font-bold text-[9px] uppercase tracking-wide">
                    Operating Duty:
                  </text>
                  <text x="8" y="27" className="fill-amber-400 font-mono font-bold text-[9px]">
                    Q: {operatingPoint.flow.toFixed(1)} m³/h
                  </text>
                  <text x="8" y="37" className="fill-amber-400 font-mono font-bold text-[9px]">
                    H: {operatingPoint.head.toFixed(1)} m
                  </text>
                </g>
              </g>
            )}

            {/* Hover Line details */}
            {hoverFlow !== null && hoverStats && (
              <g>
                {/* vertical scanner */}
                <line
                  x1={chartX(hoverFlow)}
                  y1={padding.top}
                  x2={chartX(hoverFlow)}
                  y2={height - padding.bottom}
                  stroke="rgba(255,255,255,0.25)"
                  strokeWidth="1"
                />

                {/* Dynamic values circles */}
                <circle cx={chartX(hoverStats.flow)} cy={chartYLeft(hoverStats.head)} r="4" className="fill-amber-500 stroke-black stroke-2" />
                <circle cx={chartX(hoverStats.flow)} cy={chartYRight(hoverStats.efficiency)} r="4" className="fill-emerald-500 stroke-black stroke-2" />
                <circle cx={chartX(hoverStats.flow)} cy={chartYRight((hoverStats.power / maxPwrPlot) * 100)} r="4" className="fill-blue-500 stroke-black stroke-2" />
                <circle cx={chartX(hoverStats.flow)} cy={chartYRight((hoverStats.npsh / maxNpshPlot) * 100)} r="4" className="fill-purple-500 stroke-black stroke-2" />

                {/* Floating Tooltips box */}
                <g transform={`translate(${(chartX(hoverFlow) > width - 180) ? chartX(hoverFlow) - 170 : chartX(hoverFlow) + 10}, ${padding.top + 10})`}>
                  <rect
                    width="160"
                    height="125"
                    rx="4"
                    fill="#050505"
                    stroke="rgba(255,255,255,0.15)"
                    strokeWidth="1.2"
                    className="shadow-2xl"
                  />
                  <text x="12" y="20" className="fill-white font-sans font-bold text-[10px] uppercase tracking-wider">
                    Flow: {hoverFlow.toFixed(1)} m³/h
                  </text>
                  <line x1="12" y1="26" x2="148" y2="26" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                  
                  {/* HQ */}
                  <text x="12" y="42" className="fill-slate-400 font-sans text-[11px]">Head:</text>
                  <text x="148" y="42" textAnchor="end" className="fill-amber-400 font-mono text-[11px] font-bold">{hoverStats.head.toFixed(1)} m</text>
                  
                  {/* Efficiency */}
                  <text x="12" y="62" className="fill-emerald-400 font-sans text-[11px] font-medium">Efficiency:</text>
                  <text x="148" y="62" textAnchor="end" className="fill-emerald-300 font-mono text-[11px] font-semibold">{hoverStats.efficiency.toFixed(1)} %</text>
                  
                  {/* Power */}
                  <text x="12" y="82" className="fill-blue-400 font-sans text-[11px] font-medium">Shaft Power:</text>
                  <text x="148" y="82" textAnchor="end" className="fill-blue-300 font-mono text-[11px] font-semibold">{hoverStats.power.toFixed(1)} kW</text>
                  
                  {/* NPSHR */}
                  <text x="12" y="102" className="fill-purple-400 font-sans text-[11px] font-medium">NPSH Req:</text>
                  <text x="148" y="102" textAnchor="end" className="fill-purple-300 font-mono text-[11px] font-semibold">{hoverStats.npsh.toFixed(1)} m</text>
                </g>
              </g>
            )}
          </svg>
        </div>
      )}

      {chartMode === 'isoline' && (
        <div className="bg-[#0b0b0b] p-5 rounded-lg border border-white/5 relative overflow-x-auto shadow-2xl space-y-4">
          {/* Isoline Control Options */}
          <div className="flex flex-col sm:flex-row items-center justify-between bg-black/40 border border-white/10 p-2.5 rounded text-xs gap-3">
            <div className="font-medium text-slate-400 flex items-center gap-1.5 font-sans">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <span className="uppercase tracking-wider text-[10px] font-bold">Configure Overlay Isolines:</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className={`px-2.5 py-1 rounded font-mono font-bold text-[9px] uppercase tracking-wider ${
                isolineType === 'efficiency' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' : 'text-slate-500'
              }`}>
                Efficiency (Emerald)
              </span>
              <span className={`px-2.5 py-1 rounded font-mono font-bold text-[9px] uppercase tracking-wider ${
                isolineType === 'power' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30' : 'text-slate-500'
              }`}>
                Power (Blue)
              </span>
              <span className={`px-2.5 py-1 rounded font-mono font-bold text-[9px] uppercase tracking-wider ${
                isolineType === 'npsh' ? 'bg-purple-500/10 text-purple-400 border border-purple-500/30' : 'text-slate-500'
              }`}>
                NPSH (Purple)
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto min-w-[550px] overflow-visible">
            {/* Background grid */}
            {Array.from({ length: 6 }).map((_, i) => {
              const xVal = (maxFlowPlot * i) / 5;
              const yVal = (maxHeadPlot * i) / 5;
              return (
                <g key={`isoline-grid-${i}`}>
                  <line x1={chartX(xVal)} y1={padding.top} x2={chartX(xVal)} y2={height - padding.bottom} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                  <line x1={padding.left} y1={chartYLeft(yVal)} x2={width - padding.right} y2={chartYLeft(yVal)} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                </g>
              );
            })}

            {/* Axes */}
            <line x1={padding.left} y1={height - padding.bottom} x2={width - padding.right} y2={height - padding.bottom} stroke="rgba(255, 255, 255, 0.2)" strokeWidth="1.2" />
            <line x1={padding.left} y1={padding.top} x2={padding.left} y2={height - padding.bottom} stroke="rgba(255, 255, 255, 0.2)" strokeWidth="1.2" />

            {/* Labels */}
            {Array.from({ length: 6 }).map((_, i) => {
              const val = (maxFlowPlot * i) / 5;
              return (
                <text key={`x-t-${i}`} x={chartX(val)} y={height - padding.bottom + 18} textAnchor="middle" className="fill-slate-500 font-mono text-[9px] font-bold">
                  {val.toFixed(0)}
                </text>
              );
            })}
            {Array.from({ length: 6 }).map((_, i) => {
              const val = (maxHeadPlot * (5 - i)) / 5;
              return (
                <text key={`y-t-${i}`} x={padding.left - 8} y={padding.top + (i / 5) * (height - padding.top - padding.bottom) + 3} textAnchor="end" className="fill-slate-400 font-mono text-[9px]">
                  {val.toFixed(1)}
                </text>
              );
            })}

            {/* Labels of axis */}
            <text x={(width + padding.left - padding.right) / 2} y={height - 10} className="fill-slate-400 font-sans font-bold text-[10px] uppercase tracking-wider" textAnchor="middle">
              Flow Rate (Q) — m³/h
            </text>
            <text x={15} y={(height + padding.top - padding.bottom) / 2} transform={`rotate(-90 15 ${(height + padding.top - padding.bottom) / 2})`} className="fill-slate-400 font-sans font-bold text-[10px] uppercase tracking-wider" textAnchor="middle">
              Total dynamic Head (H) — meters
            </text>

            {/* Draw 5 Multi-speed Flow-Head Steps Curves (Affinity Laws) */}
            {speedSteps.map((spd, spdIdx) => {
              const spdPoints = [];
              const maxF = pump.maxFlow * spd * 1.15;
              for (let i = 0; i <= 60; i++) {
                const qAct = (maxF * i) / 60;
                const qNom = qAct / spd;
                const hNom = Math.max(0, evaluateQuadratic(pump.coeffHead, qNom));
                const hAct = hNom * spd * spd;
                spdPoints.push({ flow: qAct, head: hAct });
              }

              return (
                <g key={`speed-curve-${spd}`}>
                  <path
                    d={`M ${spdPoints.map(p => `${chartX(p.flow)},${chartYLeft(p.head)}`).join(' L ')}`}
                    fill="none"
                    stroke={spd === 1.0 ? "#f59e0b" : "#ffffff"}
                    strokeWidth={spd === 1.0 ? "2.5" : "1"}
                    opacity={spd === 1.0 ? "0.95" : "0.35"}
                    strokeDasharray={spd !== 1.0 ? "2 2" : undefined}
                  />
                  {/* Label speed */}
                  <text
                    x={chartX(spdPoints[spdPoints.length - 12].flow) + 5}
                    y={chartYLeft(spdPoints[spdPoints.length - 12].head) - 4}
                    className="fill-slate-400 font-mono font-bold text-[8.5px]"
                  >
                    {Math.round(spd * 100)}% ({Math.round(pump.speed * spd)} RPM)
                  </text>
                </g>
              );
            })}

            {/* Draw The Isolines Crossways! */}
            {isolinesData.map((iso, isoIdx) => {
              const ptsStr = getCoordinatesStr(iso.points);
              if (!ptsStr) return null;

              // Placement for label: mid of points array
              const midIdx = Math.floor(iso.points.length / 2);
              const labelPt = iso.points[midIdx];

              let currentIsolineColor = iso.color;
              if (isolineType === 'npsh') currentIsolineColor = '#a855f7'; // replace amber so it doesn't conflict with main head curve amber

              return (
                <g key={`isoline-line-${isoIdx}`}>
                  <path
                    d={`M ${ptsStr}`}
                    fill="none"
                    stroke={currentIsolineColor}
                    strokeWidth="1.8"
                    strokeDasharray="4 4"
                    opacity="0.9"
                  />
                  {labelPt && (
                    <g transform={`translate(${chartX(labelPt.flow)}, ${chartYLeft(labelPt.head)})`}>
                      <rect x="-24" y="-8" width="48" height="15" rx="2" fill="#000000" stroke="rgba(255,255,255,0.15)" strokeWidth="0.8" />
                      <text
                        textAnchor="middle"
                        y="3"
                        className="font-mono font-bold text-[8.5px]"
                        fill={currentIsolineColor}
                      >
                        {iso.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {chartMode === 'standalone' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Sub-curves standalones */}
          {[
            { title: "Flow-Head Curve", color: "#f59e0b", field: "head", maxV: maxHeadPlot, labelY: "Head (m)", dec: 1 },
            { title: "Flow-Efficiency Curve", color: "#10b981", field: "efficiency", maxV: 100, labelY: "Eff (%)", dec: 0 },
            { title: "Flow-Power Curve", color: "#3b82f6", field: "power", maxV: maxPwrPlot, labelY: "Power (kW)", dec: 1 },
            { title: "Flow-NPSH Curve", color: "#a855f7", field: "npsh", maxV: maxNpshPlot, labelY: "NPSH (m)", dec: 1 }
          ].map((plot, plIdx) => (
            <div key={`stand-${plIdx}`} className="bg-[#0b0b0b] p-4 rounded-lg border border-white/5 shadow-2xl">
              <h4 className="text-[10px] uppercase font-mono tracking-wider text-slate-400 mb-3 flex items-center justify-between">
                <span>{plot.title}</span>
                <span className="text-slate-500 font-normal">at {speedPercent}% Speed</span>
              </h4>
              <svg viewBox="0 0 320 200" className="w-full h-auto overflow-visible">
                {/* Clean axes */}
                <line x1="40" y1="160" x2="290" y2="160" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
                <line x1="40" y1="20" x2="40" y2="160" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />

                {/* X labels */}
                {[0, 50, 100].map(pct => {
                  const val = (maxFlowPlot * pct) / 100;
                  const x = 40 + (pct / 100) * 250;
                  return (
                    <text key={`x-${pct}`} x={x} y="172" className="fill-slate-500 font-mono text-[8px]" textAnchor="middle">
                      {val.toFixed(0)}
                    </text>
                  );
                })}

                {/* Y labels */}
                {[0, 50, 100].map(pct => {
                  const val = (plot.maxV * pct) / 100;
                  const y = 160 - (pct / 100) * 140;
                  return (
                    <text key={`y-${pct}`} x="32" y={y + 3} className="fill-slate-500 font-mono text-[8px]" textAnchor="end">
                      {val.toFixed(plot.dec)}
                    </text>
                  );
                })}

                {/* Chart Line */}
                <path
                  d={`M ${activeCurves.map(c => {
                    const x = 40 + (c.flow / maxFlowPlot) * 250;
                    // @ts-ignore
                    const y = 160 - (c[plot.field] / plot.maxV) * 140;
                    return `${x},${y}`;
                  }).join(' L ')}`}
                  fill="none"
                  stroke={plot.color}
                  strokeWidth="2"
                />
              </svg>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
