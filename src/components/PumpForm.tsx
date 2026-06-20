import React, { useState, useMemo } from 'react';
import { Pump, CurvePoint } from '../types';
import { Plus, Edit3, Trash2, CheckCircle2, AlertTriangle, RefreshCw, Layers } from 'lucide-react';
import PumpChart from './PumpChart';

interface PumpFormProps {
  pumps: Pump[];
  onRefresh: () => void;
  onSelectPump: (pump: Pump) => void;
  selectedPump: Pump | null;
}

export default function PumpForm({ pumps, onRefresh, onSelectPump, selectedPump }: PumpFormProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isNew, setIsNew] = useState(false);
  
  // Form State
  const [model, setModel] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [category, setCategory] = useState('Slurry');
  const [material, setMaterial] = useState('');
  const [impellerDiameter, setImpellerDiameter] = useState<number>(250);
  const [speed, setSpeed] = useState<number>(1450);
  const [minFlow, setMinFlow] = useState<number>(10);
  const [maxFlow, setMaxFlow] = useState<number>(100);

  // Points (Default sets)
  const [headPoints, setHeadPoints] = useState<[CurvePoint, CurvePoint, CurvePoint]>([
    { flow: 0, value: 30 },
    { flow: 50, value: 24 },
    { flow: 100, value: 10 }
  ]);
  const [effPoints, setEffPoints] = useState<[CurvePoint, CurvePoint, CurvePoint]>([
    { flow: 0, value: 0 },
    { flow: 50, value: 75 },
    { flow: 100, value: 50 }
  ]);
  const [pwrPoints, setPwrPoints] = useState<[CurvePoint, CurvePoint, CurvePoint]>([
    { flow: 0, value: 4 },
    { flow: 50, value: 9 },
    { flow: 100, value: 12 }
  ]);
  const [npshPoints, setNpshPoints] = useState<[CurvePoint, CurvePoint, CurvePoint]>([
    { flow: 10, value: 1.5 },
    { flow: 50, value: 3.0 },
    { flow: 100, value: 6.5 }
  ]);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const startAddNew = () => {
    setModel('');
    setManufacturer('');
    setCategory('Slurry');
    setMaterial('');
    setImpellerDiameter(250);
    setSpeed(1450);
    setMinFlow(10);
    setMaxFlow(100);

    setHeadPoints([
      { flow: 0, value: 30 },
      { flow: 50, value: 24 },
      { flow: 100, value: 10 }
    ]);
    setEffPoints([
      { flow: 0, value: 0 },
      { flow: 50, value: 75 },
      { flow: 100, value: 50 }
    ]);
    setPwrPoints([
      { flow: 0, value: 4 },
      { flow: 50, value: 9 },
      { flow: 100, value: 12 }
    ]);
    setNpshPoints([
      { flow: 10, value: 1.5 },
      { flow: 50, value: 3.0 },
      { flow: 100, value: 6.5 }
    ]);

    setIsNew(true);
    setIsEditing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const startEditExisting = (pump: Pump) => {
    setModel(pump.model);
    setManufacturer(pump.manufacturer);
    setCategory(pump.category);
    setMaterial(pump.material);
    setImpellerDiameter(pump.impellerDiameter);
    setSpeed(pump.speed);
    setMinFlow(pump.minFlow);
    setMaxFlow(pump.maxFlow);
    setHeadPoints([...pump.headPoints] as [CurvePoint, CurvePoint, CurvePoint]);
    setEffPoints([...pump.effPoints] as [CurvePoint, CurvePoint, CurvePoint]);
    setPwrPoints([...pump.pwrPoints] as [CurvePoint, CurvePoint, CurvePoint]);
    setNpshPoints([...pump.npshPoints] as [CurvePoint, CurvePoint, CurvePoint]);

    setIsNew(false);
    setIsEditing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handlePointChange = (
    curve: 'head' | 'eff' | 'pwr' | 'npsh',
    index: number,
    field: 'flow' | 'value',
    val: number
  ) => {
    const update = (prev: [CurvePoint, CurvePoint, CurvePoint]) => {
      const copy = [...prev] as [CurvePoint, CurvePoint, CurvePoint];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    };

    if (curve === 'head') setHeadPoints(update);
    else if (curve === 'eff') setEffPoints(update);
    else if (curve === 'pwr') setPwrPoints(update);
    else if (curve === 'npsh') setNpshPoints(update);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload = {
      model,
      manufacturer,
      category,
      material,
      impellerDiameter,
      speed,
      minFlow,
      maxFlow,
      headPoints,
      effPoints,
      pwrPoints,
      npshPoints
    };

    try {
      const url = isNew ? '/api/pumps' : `/api/pumps/${selectedPump?.id}`;
      const method = isNew ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Server error saving pump');
      }

      setSuccessMsg(isNew ? 'Pump added successfully!' : 'Pump updated successfully!');
      setIsEditing(false);
      onRefresh();
      onSelectPump(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error occurred while saving');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (pumpId: string) => {
    if (!window.confirm('Are you sure you want to delete this pump from the database?')) return;
    
    try {
      const res = await fetch(`/api/pumps/${pumpId}`, { method: 'DELETE' });
      if (res.ok) {
        onRefresh();
        onSelectPump(null);
        setSuccessMsg('Pump deleted successfully.');
      } else {
        const d = await res.json();
        alert(d.error || 'Delete failed');
      }
    } catch (e: any) {
      alert(e.message || 'Error deleting');
    }
  };

  // Temp local preview of curves before saving
  const previewPump = useMemo<Pump | null>(() => {
    if (!isEditing || !model) return null;
    return {
      id: 'preview',
      model,
      manufacturer,
      category,
      material,
      impellerDiameter,
      speed,
      minFlow,
      maxFlow,
      headPoints,
      effPoints,
      pwrPoints,
      npshPoints,
      coeffHead: [0, 0, 0], 
      coeffEff: [0, 0, 0],
      coeffPwr: [0, 0, 0],
      coeffNpsh: [0, 0, 0]
    };
  }, [
    isEditing, model, manufacturer, category, material,
    impellerDiameter, speed, minFlow, maxFlow,
    headPoints, effPoints, pwrPoints, npshPoints
  ]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 font-sans">
      {/* List Column */}
      <div className="lg:col-span-4 space-y-6">
        <div className="bg-[#0d0d0d] p-5 rounded border border-white/5 shadow-2xl">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/5">
            <h3 className="text-sm font-serif italic text-amber-200 flex items-center gap-2">
              <Layers className="h-4 w-4 text-amber-500" />
              Pump Catalogue Database
            </h3>
            <button
              onClick={startAddNew}
              className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-black font-bold text-[10px] uppercase tracking-wider px-3 py-1.5 rounded transition-all shadow-md cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Add Model
            </button>
          </div>

          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {pumps.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-xs border border-dashed border-white/10 rounded">
                No custom curves in database. Click Add Model to register.
              </div>
            ) : (
              pumps.map((p) => (
                <div
                  key={p.id}
                  onClick={() => {
                    setIsEditing(false);
                    onSelectPump(p);
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`group relative p-3.5 rounded border transition-all cursor-pointer ${
                    selectedPump?.id === p.id && !isEditing
                      ? 'border-amber-500 bg-amber-500/5'
                      : 'border-white/5 bg-black/40 hover:border-white/20 hover:bg-[#121212]'
                  }`}
                >
                  <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        startEditExisting(p);
                        onSelectPump(p);
                      }}
                      className="p-1 rounded bg-[#161616] hover:bg-[#202020] text-amber-400 border border-white/10 cursor-pointer"
                      title="Edit specifications"
                    >
                      <Edit3 className="h-3 w-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(p.id);
                      }}
                      className="p-1 rounded bg-[#161616] hover:bg-red-950/40 text-red-400 border border-white/10 cursor-pointer"
                      title="Delete model"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  <h4 className="font-serif italic text-slate-200 text-sm truncate mr-12 group-hover:text-amber-200">
                    {p.model}
                  </h4>
                  <div className="flex items-center gap-2 mt-1.5 text-xs text-slate-500">
                    <span className="font-mono text-slate-400">{p.manufacturer}</span>
                    <span>•</span>
                    <span className="bg-black text-[10px] text-amber-500 border border-amber-900/30 px-1.5 py-0.5 rounded font-mono">
                      {p.category}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-white/5 text-[10px] font-mono text-slate-400">
                    <div>Speed: <span className="font-bold text-slate-300">{p.speed} RPM</span></div>
                    <div>Impeller: <span className="font-bold text-slate-300">{p.impellerDiameter} mm</span></div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Status Messages */}
        {successMsg && (
          <div className="flex items-start gap-2 bg-emerald-950/20 text-emerald-400 p-4 rounded border border-emerald-500/20 text-xs font-mono">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 bg-red-950/20 text-red-400 p-4 rounded border border-red-500/20 text-xs font-mono">
            <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Detail / Edit Column */}
      <div className="lg:col-span-8">
        {isEditing ? (
          <form onSubmit={handleSave} className="bg-[#0d0d0d] p-6 rounded border border-white/5 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <h3 className="text-base font-serif italic text-amber-200">
                {isNew ? 'New Custom Hydraulic Profile' : `Modify Characteristics — ${model}`}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-3.5 py-1.5 border border-white/10 bg-black/40 hover:bg-[#161616] text-slate-400 hover:text-white rounded text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-black rounded text-xs font-bold uppercase tracking-wider flex items-center gap-1 shadow-md cursor-pointer"
                >
                  {saving && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                  Save Profile
                </button>
              </div>
            </div>

            {/* Basic Info Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 tracking-wider mb-1">Model Name</label>
                <input
                  type="text"
                  required
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="e.g. Warman 3/2"
                  className="w-full text-xs p-2.5 rounded bg-black border border-white/10 text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 tracking-wider mb-1">Manufacturer</label>
                <input
                  type="text"
                  required
                  value={manufacturer}
                  onChange={(e) => setManufacturer(e.target.value)}
                  placeholder="e.g. Warman"
                  className="w-full text-xs p-2.5 rounded bg-black border border-white/10 text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 tracking-wider mb-1">Material Composition</label>
                <input
                  type="text"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="e.g. Chrome A05"
                  className="w-full text-xs p-2.5 rounded bg-black border border-white/10 text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 tracking-wider mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full text-xs p-2.5 rounded bg-black border border-white/10 text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                >
                  <option value="Slurry">Slurry Pump</option>
                  <option value="Water">Clean Water</option>
                  <option value="Sewage">Sewage & Wastewater</option>
                  <option value="Chemical">Chemical Process</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 tracking-wider mb-1">Impeller Size (mm)</label>
                <input
                  type="number"
                  required
                  value={impellerDiameter}
                  onChange={(e) => setImpellerDiameter(parseInt(e.target.value) || 0)}
                  className="w-full text-xs p-2.5 rounded bg-black border border-white/10 text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 tracking-wider mb-1">Design Speed (RPM)</label>
                <input
                  type="number"
                  required
                  value={speed}
                  onChange={(e) => setSpeed(parseInt(e.target.value) || 0)}
                  className="w-full text-xs p-2.5 rounded bg-black border border-white/10 text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 tracking-wider mb-1">Min Flow (m³/h)</label>
                <input
                  type="number"
                  required
                  value={minFlow}
                  onChange={(e) => setMinFlow(parseFloat(e.target.value) || 0)}
                  className="w-full text-xs p-2.5 rounded bg-black border border-white/10 text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 tracking-wider mb-1">Max Flow (m³/h)</label>
                <input
                  type="number"
                  required
                  value={maxFlow}
                  onChange={(e) => setMaxFlow(parseFloat(e.target.value) || 0)}
                  className="w-full text-xs p-2.5 rounded bg-black border border-white/10 text-slate-200 focus:outline-none focus:border-amber-500 font-mono"
                />
              </div>
            </div>

            {/* Test Points Curve Solver Input */}
            <div className="border-t border-white/5 pt-6">
              <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 font-mono">
                REGRESSION SPLINE POINT COORDINATES (Q, Y)
              </h4>
              <p className="text-xs text-slate-500 mb-5 leading-relaxed font-sans">
                Verify coordinate test points (Typically at Shutoff flow, Best Efficiency Point, and End-of-Run). Continuous curves are fit in the database using second-order polynomial equations.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* HEAD & EFFICIENCY */}
                <div className="space-y-4">
                  {/* Flow vs Head */}
                  <div className="bg-black/60 p-4 rounded border border-white/5">
                    <h5 className="text-xs font-serif italic text-amber-200 mb-3">Head Curve Spline Coordinates</h5>
                    <div className="space-y-2">
                      {headPoints.map((pt, i) => (
                        <div key={`h-pt-${i}`} className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="font-mono text-[11px] text-slate-500">Point {i+1}:</span>
                          <div className="flex items-center gap-1.5 font-mono">
                            <span>Q:</span>
                            <input
                              type="number"
                              disabled={i === 0} // Shutoff is always 0 flow
                              value={pt.flow}
                              onChange={(e) => handlePointChange('head', i, 'flow', parseFloat(e.target.value) || 0)}
                              className="w-16 p-1 bg-black border border-white/15 text-center text-slate-200 rounded focus:border-amber-500 disabled:opacity-40"
                            />
                            <span>m³/h</span>
                          </div>
                          <div className="flex items-center gap-1.5 font-mono">
                            <span>H:</span>
                            <input
                              type="number"
                              step="0.1"
                              value={pt.value}
                              onChange={(e) => handlePointChange('head', i, 'value', parseFloat(e.target.value) || 0)}
                              className="w-16 p-1 bg-black border border-white/15 text-center text-slate-200 rounded focus:border-amber-500"
                            />
                            <span>m</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Flow vs Efficiency */}
                  <div className="bg-black/60 p-4 rounded border border-white/5">
                    <h5 className="text-xs font-serif italic text-amber-200 mb-3">Efficiency Curve Coordinates (%)</h5>
                    <div className="space-y-2">
                      {effPoints.map((pt, i) => (
                        <div key={`e-pt-${i}`} className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="font-mono text-[11px] text-slate-500">Point {i+1}:</span>
                          <div className="flex items-center gap-1.5 font-mono">
                            <span>Q:</span>
                            <input
                              type="number"
                              disabled={i === 0}
                              value={pt.flow}
                              onChange={(e) => handlePointChange('eff', i, 'flow', parseFloat(e.target.value) || 0)}
                              className="w-16 p-1 bg-black border border-white/15 text-center text-slate-200 rounded focus:border-amber-500 disabled:opacity-40"
                            />
                            <span>m³/h</span>
                          </div>
                          <div className="flex items-center gap-1.5 font-mono">
                            <span>Eff:</span>
                            <input
                              type="number"
                              step="0.5"
                              disabled={i === 0} // Always 0% eff at 0 flow
                              value={pt.value}
                              onChange={(e) => handlePointChange('eff', i, 'value', parseFloat(e.target.value) || 0)}
                              className="w-16 p-1 bg-black border border-white/15 text-center text-slate-200 rounded focus:border-amber-500 disabled:opacity-40"
                            />
                            <span>%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* POWER & NPSH */}
                <div className="space-y-4">
                  {/* Flow vs Power */}
                  <div className="bg-black/60 p-4 rounded border border-white/5">
                    <h5 className="text-xs font-serif italic text-amber-200 mb-3">Shaft Power Curve Spline (kW)</h5>
                    <div className="space-y-2">
                      {pwrPoints.map((pt, i) => (
                        <div key={`p-pt-${i}`} className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="font-mono text-[11px] text-slate-500">Point {i+1}:</span>
                          <div className="flex items-center gap-1.5 font-mono">
                            <span>Q:</span>
                            <input
                              type="number"
                              disabled={i === 0}
                              value={pt.flow}
                              onChange={(e) => handlePointChange('pwr', i, 'flow', parseFloat(e.target.value) || 0)}
                              className="w-16 p-1 bg-black border border-white/15 text-center text-slate-200 rounded focus:border-amber-500 disabled:opacity-40"
                            />
                            <span>m³/h</span>
                          </div>
                          <div className="flex items-center gap-1.5 font-mono">
                            <span>Pwr:</span>
                            <input
                              type="number"
                              step="0.1"
                              value={pt.value}
                              onChange={(e) => handlePointChange('pwr', i, 'value', parseFloat(e.target.value) || 0)}
                              className="w-16 p-1 bg-black border border-white/15 text-center text-slate-200 rounded focus:border-amber-500"
                            />
                            <span>kW</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Flow vs NPSHR */}
                  <div className="bg-black/60 p-4 rounded border border-white/5">
                    <h5 className="text-xs font-serif italic text-amber-200 mb-3">NPSH Required Coordinates (m)</h5>
                    <div className="space-y-2">
                      {npshPoints.map((pt, i) => (
                        <div key={`n-pt-${i}`} className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="font-mono text-[11px] text-slate-500">Point {i+1}:</span>
                          <div className="flex items-center gap-1.5 font-mono">
                            <span>Q:</span>
                            <input
                              type="number"
                              value={pt.flow}
                              onChange={(e) => handlePointChange('npsh', i, 'flow', parseFloat(e.target.value) || 0)}
                              className="w-16 p-1 bg-black border border-white/15 text-center text-slate-200 rounded focus:border-amber-500"
                            />
                            <span>m³/h</span>
                          </div>
                          <div className="flex items-center gap-1.5 font-mono">
                            <span>NPSH:</span>
                            <input
                              type="number"
                              step="0.1"
                              value={pt.value}
                              onChange={(e) => handlePointChange('npsh', i, 'value', parseFloat(e.target.value) || 0)}
                              className="w-16 p-1 bg-black border border-white/15 text-center text-slate-200 rounded focus:border-amber-500"
                            />
                            <span>m</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </form>
        ) : selectedPump ? (
          <div className="space-y-6">
            <div className="bg-[#0d0d0d] p-6 rounded border border-white/5 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/5 pb-4 mb-5">
                <div>
                  <h3 className="text-lg font-serif italic text-amber-200">{selectedPump.model}</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Manufactured and registered under <span className="font-mono text-slate-400">{selectedPump.manufacturer}</span>
                  </p>
                </div>
                
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => startEditExisting(selectedPump)}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#121212] hover:bg-[#161616] border border-white/10 text-amber-400 hover:text-amber-300 rounded text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                  >
                    <Edit3 className="h-4.5 w-4.5 text-amber-500" />
                    Modify Specs
                  </button>
                </div>
              </div>

              {/* Specs grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono">
                <div className="bg-[#030303] p-3 rounded border border-white/5">
                  <div className="text-slate-500 text-[9px] uppercase tracking-wider font-bold">Design Speed</div>
                  <div className="text-slate-200 font-bold text-sm mt-0.5">{selectedPump.speed} <span className="text-xs text-slate-500">RPM</span></div>
                </div>
                <div className="bg-[#030303] p-3 rounded border border-white/5">
                  <div className="text-slate-500 text-[9px] uppercase tracking-wider font-bold">Impeller Diam.</div>
                  <div className="text-slate-200 font-bold text-sm mt-0.5">{selectedPump.impellerDiameter} <span className="text-xs text-slate-500">mm</span></div>
                </div>
                <div className="bg-[#030303] p-3 rounded border border-white/5">
                  <div className="text-slate-500 text-[9px] uppercase tracking-wider font-bold">Flow Limits</div>
                  <div className="text-slate-200 font-bold text-xs mt-0.5 leading-none pt-1">
                    {selectedPump.minFlow} - {selectedPump.maxFlow} <span className="text-[10px] text-slate-500">m³/h</span>
                  </div>
                </div>
                <div className="bg-[#030303] p-3 rounded border border-white/5">
                  <div className="text-slate-500 text-[9px] uppercase tracking-wider font-bold">Metallurgy</div>
                  <div className="text-slate-200 font-sans font-semibold text-xs truncate mt-1" title={selectedPump.material}>
                    {selectedPump.material || 'Cast Iron'}
                  </div>
                </div>
              </div>
            </div>

            {/* Visualizer Frame */}
            <div className="bg-[#0d0d0d] p-6 rounded border border-white/5 shadow-2xl space-y-4">
              <h4 className="text-sm font-serif italic text-amber-200">Catalog Performance Curves Visualizer</h4>
              <PumpChart pump={selectedPump} />
            </div>
          </div>
        ) : (
          <div className="bg-black border border-dashed border-white/10 p-16 text-center rounded flex flex-col items-center justify-center space-y-3">
            <Layers className="h-8 w-8 text-slate-700 animate-pulse" />
            <h3 className="font-serif italic text-slate-400 text-sm">Industrial Catalog Explorer</h3>
            <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
              Select or modify an engineering pump curve template from the list on the left, or input dynamic design points to solve regressions in real-time.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
