import React, { useState, useEffect } from 'react';
import { Pump } from './types';
import PumpForm from './components/PumpForm';
import PumpSelection from './components/PumpSelection';
import PumpComparison from './components/PumpComparison';
import { Layers, HelpCircle, ArrowRightLeft, Cpu, Activity, Lightbulb, BookOpen } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<'catalog' | 'selection' | 'comparison'>('catalog');
  const [pumps, setPumps] = useState<Pump[]>([]);
  const [selectedPump, setSelectedPump] = useState<Pump | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Load pumps from the backend Express database
  const loadPumps = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch('/api/pumps');
      if (!res.ok) {
        throw new Error('Could not retrieve pumps catalog');
      }
      const data = await res.json();
      setPumps(data);
      if (data.length > 0 && !selectedPump) {
        setSelectedPump(data[0]); // Select first pump by default
      }
    } catch (err: any) {
      setFetchError(err.message || 'An error occurred loading pump databases');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPumps();
  }, []);

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-slate-300 font-sans selection:bg-amber-500 selection:text-black">
      {/* Engineering Header */}
      <header className="sticky top-0 z-40 bg-[#0f0f0f] border-b border-white/10 px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-amber-500 flex items-center justify-center rounded-sm rotate-45 shrink-0 shadow-lg shadow-amber-500/10">
            <div className="w-5 h-5 border-2 border-black rotate-45"></div>
          </div>
          <div>
            <h1 className="text-xl font-serif text-white tracking-wide">
              FLUIDFORCE <span className="text-amber-500 italic">Elite</span>
            </h1>
            <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500 font-semibold leading-none mt-1">
              Advanced Pump Selection & Dynamics
            </p>
          </div>
        </div>

        {/* Persistent tab routing */}
        <div className="inline-flex rounded border border-white/10 p-0.5 bg-[#0d0d0d] shadow-sm">
          <button
            onClick={() => setActiveTab('catalog')}
            className={`flex items-center gap-1.5 px-4 py-2 text-[10px] font-sans uppercase tracking-wider transition-all rounded-sm ${
              activeTab === 'catalog'
                ? 'bg-amber-500 text-black font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Pump Catalogue
          </button>
          
          <button
            onClick={() => setActiveTab('selection')}
            className={`flex items-center gap-1.5 px-4 py-2 text-[10px] font-sans uppercase tracking-wider transition-all rounded-sm ${
              activeTab === 'selection'
                ? 'bg-amber-500 text-black font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            Hydraulic Selection
          </button>

          <button
            onClick={() => setActiveTab('comparison')}
            className={`flex items-center gap-1.5 px-4 py-2 text-[10px] font-sans uppercase tracking-wider transition-all rounded-sm ${
              activeTab === 'comparison'
                ? 'bg-amber-500 text-black font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            Pump Comparison
          </button>
        </div>

        <div className="hidden md:block text-[11px] font-mono text-slate-500 select-none">
          SQL_SERVER :: PROD_SVR_01
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {loading && pumps.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 space-y-4">
            <div className="h-10 w-10 rounded-full border-4 border-amber-500 border-t-transparent animate-spin" />
            <p className="text-xs text-slate-500 font-mono">Initializing hydraulic catalog indices...</p>
          </div>
        ) : fetchError ? (
          <div className="bg-[#111111] border border-red-950 p-6 rounded-lg text-center max-w-lg mx-auto my-12 space-y-3">
            <h3 className="font-serif italic text-red-400 text-base">Database Load Error</h3>
            <p className="text-xs text-slate-400 font-mono">{fetchError}</p>
            <button
              onClick={loadPumps}
              className="bg-amber-600 hover:bg-amber-500 text-black rounded px-4 py-2 text-xs font-bold uppercase tracking-wider"
            >
              Retry Connection
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Tab view routing */}
            {activeTab === 'catalog' && (
              <PumpForm
                pumps={pumps}
                onRefresh={loadPumps}
                onSelectPump={setSelectedPump}
                selectedPump={selectedPump}
              />
            )}
            
            {activeTab === 'selection' && (
              <PumpSelection pumps={pumps} />
            )}

            {activeTab === 'comparison' && (
              <PumpComparison pumps={pumps} />
            )}
          </div>
        )}
      </main>

      {/* Industrial footer */}
      <footer className="bg-[#0a0a0a] border-t border-white/5 py-6 px-8 flex flex-col md:flex-row justify-between items-center text-[10px] text-slate-500 uppercase tracking-widest gap-4 mt-12">
        <div className="flex items-center gap-2">
          <Cpu className="h-3.5 w-3.5 text-amber-500" />
          <span>© 2024 Engineering Solutions Intl.</span>
        </div>
        <div className="flex flex-col sm:flex-row flex-wrap justify-center gap-4 sm:gap-8 items-center text-center">
          <span>SQL-Backed Fluid Systems Calculator v2.0</span>
          <span>ISO 9906 Centrifugal Pump Grade</span>
          <span>Session: Active</span>
          <span className="text-emerald-500 flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse inline-block"></span>System Ready</span>
        </div>
      </footer>
    </div>
  );
}
