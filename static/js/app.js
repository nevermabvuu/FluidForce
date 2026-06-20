/**
 * FluidForce Elite - Main Coordinating Client Application Orchestrator
 */

// Application Globals Cache State
let pumpsCache = [];
let selectedPumpId = null;
let currentTab = 'catalog';

// Selection Engine state params
let flowVal = 75;
let headVal = 24;
let staticHeadVal = 8;
let npshaVal = 4.5;
let liquidTypeVal = 'water';

// Comparison Engine state params
let comparedIds = [];

// API endpoints client triggers
async function fetchPumps() {
  try {
    const res = await fetch('/api/pumps');
    if (!res.ok) throw new Error('API server connection lost');
    pumpsCache = await res.json();
    return pumpsCache;
  } catch (err) {
    showCatalogError(err.message || 'Error occurred connecting to SQL-backed database');
    return [];
  }
}

// Initialise App on document complete
window.addEventListener('DOMContentLoaded', async () => {
  // Load initial catalog
  await loadAndDisplay();
  
  // Select first pump by default if exists
  if (pumpsCache.length > 0) {
    selectCatalogPump(pumpsCache[0].id);
  } else {
    showCatalogEmptyState();
  }

  // Initialize display labels
  syncFlowInputs(75);
  syncHeadInputs(24);
  
  // Create icons
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
});

// App Router: Tab switching layout
function switchTab(tab) {
  currentTab = tab;
  
  // Switch button classes
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.className = 'tab-btn flex items-center gap-1.5 px-4 py-2 text-[10px] uppercase tracking-wider transition-all rounded-sm text-slate-400 hover:text-white';
  });
  
  const activeBtn = document.getElementById(`tab-${tab}`);
  if (activeBtn) {
    activeBtn.className = 'tab-btn flex items-center gap-1.5 px-4 py-2 text-[10px] uppercase tracking-wider transition-all rounded-sm bg-amber-500 text-black font-bold';
  }
  
  // Switch pane visibilities
  document.querySelectorAll('.tab-pane').forEach(pane => {
    pane.classList.add('hidden');
  });
  
  const activePane = document.getElementById(`${tab}-section`);
  if (activePane) {
    activePane.classList.remove('hidden');
  }

  // Handle specific tab loading updates
  if (tab === 'catalog' && selectedPumpId) {
    // Redraw catalog view chart instance
    const pump = pumpsCache.find(p => p.id === selectedPumpId);
    if (pump) {
      renderCatalogChart(pump);
    }
  } else if (tab === 'selection') {
    updateSelectionParams();
  } else if (tab === 'comparison') {
    renderComparisonSelector();
    updateComparisonView();
  }
}

// Sidebar catalog item builder
async function loadAndDisplay() {
  const listContainer = document.getElementById('pump-list');
  if (!listContainer) return;

  const data = await fetchPumps();
  listContainer.innerHTML = '';

  if (data.length === 0) {
    listContainer.innerHTML = `
      <div class="text-center py-12 text-slate-500 text-xs border border-dashed border-white/10 rounded">
        No custom curves in database. Click Add Model to register.
      </div>
    `;
    return;
  }

  data.forEach(p => {
    const isSelected = selectedPumpId === p.id;
    const item = document.createElement('div');
    item.className = `group relative p-3.5 rounded border transition-all cursor-pointer ${
      isSelected
        ? 'border-amber-500 bg-amber-500/5'
        : 'border-white/5 bg-black/40 hover:border-white/20 hover:bg-[#121212]'
    }`;
    item.onclick = () => selectCatalogPump(p.id);

    item.innerHTML = `
      <div class="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
        <button
          onclick="event.stopPropagation(); startEditExisting('${p.id}')"
          class="p-1 rounded bg-[#161616] hover:bg-[#202020] text-amber-400 border border-white/10 cursor-pointer"
          title="Edit specifications"
        >
          <i data-lucide="edit-3" class="h-3 w-3"></i>
        </button>
        <button
          onclick="event.stopPropagation(); deletePumpModel('${p.id}', '${p.model}')"
          class="p-1 rounded bg-[#161616] hover:bg-red-950/40 text-red-400 border border-white/10 cursor-pointer"
          title="Delete model"
        >
          <i data-lucide="trash-2" class="h-3 w-3"></i>
        </button>
      </div>

      <h4 class="font-serif-clean italic text-slate-200 text-sm truncate mr-12 group-hover:text-amber-200">
        ${p.model}
      </h4>
      <div class="flex items-center gap-2 mt-1.5 text-xs text-slate-500">
        <span class="font-mono text-slate-400">${p.manufacturer}</span>
        <span>•</span>
        <span class="bg-black text-[10px] text-amber-500 border border-amber-900/30 px-1.5 py-0.5 rounded font-mono">
          ${p.category}
        </span>
      </div>

      <div class="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-white/5 text-[10px] font-mono text-slate-400">
        <div>Speed: <span class="font-bold text-slate-300">${p.speed} RPM</span></div>
        <div>Impeller: <span class="font-bold text-slate-300">${p.impellerDiameter} mm</span></div>
      </div>
    `;

    listContainer.appendChild(item);
  });

  if (typeof lucide !== 'undefined') {
    lucide.createIcons({ attrs: { class: 'h-3 w-3' } });
  }
}

// Focused catalog detail frame card renderer
function selectCatalogPump(id) {
  selectedPumpId = id;
  
  // Re-adjust sidebar active states highlight
  loadAndDisplay();

  const pump = pumpsCache.find(p => p.id === id);
  if (!pump) {
    showCatalogEmptyState();
    return;
  }

  // Switch right pane view visibilities
  document.getElementById('catalog-empty-slate').classList.add('hidden');
  document.getElementById('catalog-edit-form').classList.add('hidden');
  document.getElementById('catalog-view-mode').classList.remove('hidden');

  // Load fields text details
  document.getElementById('view-model-title').textContent = pump.model;
  document.getElementById('view-manufacturer-text').textContent = pump.manufacturer;
  document.getElementById('view-speed-rpm').textContent = pump.speed;
  document.getElementById('view-diameter-mm').textContent = pump.impellerDiameter;
  document.getElementById('view-min-flow').textContent = pump.minFlow;
  document.getElementById('view-max-flow').textContent = pump.maxFlow;
  document.getElementById('view-material').textContent = pump.material || 'Cast Iron Metallurgy';

  // Render Charts
  renderCatalogChart(pump);
}

// Empty catalog template helper
function showCatalogEmptyState() {
  document.getElementById('catalog-view-mode').classList.add('hidden');
  document.getElementById('catalog-edit-form').classList.add('hidden');
  document.getElementById('catalog-empty-slate').classList.remove('hidden');
}

// Edit Form: Set default coordinates for blank new model
function startAddNew() {
  // Reset form inputs
  document.getElementById('field-model').value = '';
  document.getElementById('field-manufacturer').value = '';
  document.getElementById('field-material').value = '';
  document.getElementById('field-category').value = 'Slurry';
  document.getElementById('field-diameter').value = 250;
  document.getElementById('field-speed').value = 1450;
  document.getElementById('field-minflow').value = 10;
  document.getElementById('field-maxflow').value = 100;

  // Set default coordinates points
  // Curve points indices corresponding to Q=0, Q=50, Q=100 default structures
  // Flow vs Head coords
  document.getElementById('h-pt-v0').value = 30;
  document.getElementById('h-pt-q1').value = 50;
  document.getElementById('h-pt-v1').value = 24;
  document.getElementById('h-pt-q2').value = 100;
  document.getElementById('h-pt-v2').value = 10;

  // Flow vs Efficiency
  document.getElementById('e-pt-q1').value = 50;
  document.getElementById('e-pt-v1').value = 75;
  document.getElementById('e-pt-q2').value = 100;
  document.getElementById('e-pt-v2').value = 50;

  // Flow vs Power
  document.getElementById('p-pt-v0').value = 4;
  document.getElementById('p-pt-q1').value = 50;
  document.getElementById('p-pt-v1').value = 9;
  document.getElementById('p-pt-q2').value = 100;
  document.getElementById('p-pt-v2').value = 12;

  // Flow vs NPSHr
  document.getElementById('n-pt-q0').value = 10;
  document.getElementById('n-pt-v0').value = 1.5;
  document.getElementById('n-pt-q1').value = 50;
  document.getElementById('n-pt-v1').value = 3.0;
  document.getElementById('n-pt-q2').value = 100;
  document.getElementById('n-pt-v2').value = 6.5;

  // Change flag
  document.getElementById('catalog-edit-form').dataset.formMode = 'POST';
  document.getElementById('form-header-title').textContent = 'New Custom Hydraulic Profile';
  document.getElementById('form-save-btn').textContent = 'Create Profile';

  // Open view
  document.getElementById('catalog-view-mode').classList.add('hidden');
  document.getElementById('catalog-empty-slate').classList.add('hidden');
  document.getElementById('catalog-edit-form').classList.remove('hidden');
}

// Edit Form: Set fields with active selected pump parameters
function startEditExisting(id) {
  const targetId = id || selectedPumpId;
  if (!targetId) return;

  const pump = pumpsCache.find(p => p.id === targetId);
  if (!pump) return;

  document.getElementById('field-model').value = pump.model;
  document.getElementById('field-manufacturer').value = pump.manufacturer;
  document.getElementById('field-material').value = pump.material || '';
  document.getElementById('field-category').value = pump.category;
  document.getElementById('field-diameter').value = pump.impellerDiameter;
  document.getElementById('field-speed').value = pump.speed;
  document.getElementById('field-minflow').value = pump.minFlow;
  document.getElementById('field-maxflow').value = pump.maxFlow;

  // Coords head Points
  document.getElementById('h-pt-v0').value = pump.headPoints[0].value;
  document.getElementById('h-pt-q1').value = pump.headPoints[1].flow;
  document.getElementById('h-pt-v1').value = pump.headPoints[1].value;
  document.getElementById('h-pt-q2').value = pump.headPoints[2].flow;
  document.getElementById('h-pt-v2').value = pump.headPoints[2].value;

  // Coords eff Points
  document.getElementById('e-pt-q1').value = pump.effPoints[1].flow;
  document.getElementById('e-pt-v1').value = pump.effPoints[1].value;
  document.getElementById('e-pt-q2').value = pump.effPoints[2].flow;
  document.getElementById('e-pt-v2').value = pump.effPoints[2].value;

  // Coords pwr Points
  document.getElementById('p-pt-v0').value = pump.pwrPoints[0].value;
  document.getElementById('p-pt-q1').value = pump.pwrPoints[1].flow;
  document.getElementById('p-pt-v1').value = pump.pwrPoints[1].value;
  document.getElementById('p-pt-q2').value = pump.pwrPoints[2].flow;
  document.getElementById('p-pt-v2').value = pump.pwrPoints[2].value;

  // Coords npshr Points
  document.getElementById('n-pt-q0').value = pump.npshPoints[0].flow;
  document.getElementById('n-pt-v0').value = pump.npshPoints[0].value;
  document.getElementById('n-pt-q1').value = pump.npshPoints[1].flow;
  document.getElementById('n-pt-v1').value = pump.npshPoints[1].value;
  document.getElementById('n-pt-q2').value = pump.npshPoints[2].flow;
  document.getElementById('n-pt-v2').value = pump.npshPoints[2].value;

  // Set tags
  document.getElementById('catalog-edit-form').dataset.formMode = 'PUT';
  document.getElementById('catalog-edit-form').dataset.targetId = targetId;
  document.getElementById('form-header-title').textContent = `Modify Characteristics — ${pump.model}`;
  document.getElementById('form-save-btn').textContent = 'Apply Specifications';

  // Toggle layout panel views
  document.getElementById('catalog-view-mode').classList.add('hidden');
  document.getElementById('catalog-empty-slate').classList.add('hidden');
  document.getElementById('catalog-edit-form').classList.remove('hidden');
}

function cancelEditForm() {
  if (selectedPumpId) {
    selectCatalogPump(selectedPumpId);
  } else {
    showCatalogEmptyState();
  }
}

// Call Add/Edit REST operations
async function savePumpForm(event) {
  event.preventDefault();
  
  hideCatalogStatusMessages();

  const mode = document.getElementById('catalog-edit-form').dataset.formMode;
  const targetId = document.getElementById('catalog-edit-form').dataset.targetId;

  // Retrieve basic inputs
  const model = document.getElementById('field-model').value;
  const manufacturer = document.getElementById('field-manufacturer').value;
  const material = document.getElementById('field-material').value;
  const category = document.getElementById('field-category').value;
  const impellerDiameter = parseInt(document.getElementById('field-diameter').value) || 250;
  const speed = parseInt(document.getElementById('field-speed').value) || 1450;
  const minFlow = parseFloat(document.getElementById('field-minflow').value) || 10;
  const maxFlow = parseFloat(document.getElementById('field-maxflow').value) || 100;

  // Package coords arrays
  const hPtQ1 = parseFloat(document.getElementById('h-pt-q1').value) || 50;
  const hPtQ2 = parseFloat(document.getElementById('h-pt-q2').value) || 100;
  const headPoints = [
    { flow: 0, value: parseFloat(document.getElementById('h-pt-v0').value) || 30 },
    { flow: hPtQ1, value: parseFloat(document.getElementById('h-pt-v1').value) || 24 },
    { flow: hPtQ2, value: parseFloat(document.getElementById('h-pt-v2').value) || 10 }
  ];

  const ePtQ1 = parseFloat(document.getElementById('e-pt-q1').value) || 50;
  const ePtQ2 = parseFloat(document.getElementById('e-pt-q2').value) || 100;
  const effPoints = [
    { flow: 0, value: 0 },
    { flow: ePtQ1, value: parseFloat(document.getElementById('e-pt-v1').value) || 75 },
    { flow: ePtQ2, value: parseFloat(document.getElementById('e-pt-v2').value) || 50 }
  ];

  const pPtQ1 = parseFloat(document.getElementById('p-pt-q1').value) || 50;
  const pPtQ2 = parseFloat(document.getElementById('p-pt-q2').value) || 100;
  const pwrPoints = [
    { flow: 0, value: parseFloat(document.getElementById('p-pt-v0').value) || 4 },
    { flow: pPtQ1, value: parseFloat(document.getElementById('p-pt-v1').value) || 9 },
    { flow: pPtQ2, value: parseFloat(document.getElementById('p-pt-v2').value) || 12 }
  ];

  const nPtQ0 = parseFloat(document.getElementById('n-pt-q0').value) || 10;
  const nPtQ1 = parseFloat(document.getElementById('n-pt-q1').value) || 50;
  const nPtQ2 = parseFloat(document.getElementById('n-pt-q2').value) || 100;
  const npshPoints = [
    { flow: nPtQ0, value: parseFloat(document.getElementById('n-pt-v0').value) || 1.5 },
    { flow: nPtQ1, value: parseFloat(document.getElementById('n-pt-v1').value) || 3.0 },
    { flow: nPtQ2, value: parseFloat(document.getElementById('n-pt-v2').value) || 6.5 }
  ];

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
    const url = mode === 'POST' ? '/api/pumps' : `/api/pumps/${targetId}`;
    const method = mode === 'POST' ? 'POST' : 'PUT';

    const res = await fetch(url, {
      method: method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Database operation failed');

    showCatalogSuccess(mode === 'POST' ? 'Custom hydraulic profile registered successfully!' : 'Hydraulic specifications updated.');
    
    // Select saved pump
    selectedPumpId = data.id;
    await loadAndDisplay();
    selectCatalogPump(selectedPumpId);

  } catch (err) {
    showCatalogError(err.message || 'Error occurred during save processing');
  }
}

// Call Delete REST operation
async function deletePumpModel(id, modelName) {
  if (!confirm(`Are you sure you want to permanently delete "${modelName}" characteristics from the database?`)) return;

  hideCatalogStatusMessages();

  try {
    const res = await fetch(`/api/pumps/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const d = await res.json();
      throw new Error(d.error || 'Server rejected request');
    }

    showCatalogSuccess(`Successfully removed "${modelName}" template.`);
    selectedPumpId = null;
    await loadAndDisplay();
    
    if (pumpsCache.length > 0) {
      selectCatalogPump(pumpsCache[0].id);
    } else {
      showCatalogEmptyState();
    }
  } catch (e) {
    showCatalogError(e.message || 'Error attempting to delete pump');
  }
}

// UI Alert messages blocks utilities
function showCatalogSuccess(msg) {
  const successBox = document.getElementById('catalog-success-msg');
  successBox.querySelector('.message-text').textContent = msg;
  successBox.classList.remove('hidden');
  setTimeout(() => successBox.classList.add('hidden'), 5000);
}

// Custom error show override for SQL-backed references
function showCatalogError(msg) {
  const errorBox = document.getElementById('catalog-error-msg');
  errorBox.querySelector('.message-text').textContent = msg;
  errorBox.classList.remove('hidden');
}

function hideCatalogStatusMessages() {
  document.getElementById('catalog-success-msg').classList.add('hidden');
  document.getElementById('catalog-error-msg').classList.add('hidden');
}

/**
 * SECTION: HYDRAULIC SELECTION ENGINE
 */

function setLiquidType(type) {
  liquidTypeVal = type;
  
  // Set active buttons style classes
  document.querySelectorAll('.liquid-btn').forEach(btn => {
    btn.className = 'liquid-btn py-1.5 rounded-xs text-[10px] font-sans font-bold uppercase tracking-wider text-center transition-all text-slate-400 hover:text-white';
  });
  document.getElementById(`liquid-btn-${type}`).className = 'liquid-btn py-1.5 rounded-xs text-[10px] font-sans font-bold uppercase tracking-wider text-center transition-all bg-amber-500 text-black';

  // Toggle parameter input sub-panels
  document.getElementById('viscous-panel').classList.add('hidden');
  document.getElementById('slurry-panel').classList.add('hidden');
  
  if (type === 'viscous') {
    document.getElementById('viscous-panel').classList.remove('hidden');
  } else if (type === 'slurry') {
    document.getElementById('slurry-panel').classList.remove('hidden');
  }

  // Clear focus selection details card to force recalculation on double-match
  window.selectedSelectionPumpAnalysisId = null;

  updateSelectionParams();
}

function syncFlowInputs(v) {
  const parsedVal = Math.max(1, Math.min(500, parseInt(v) || 75));
  flowVal = parsedVal;
  document.getElementById('input-flow-range').value = parsedVal;
  document.getElementById('input-flow').value = parsedVal;
  
  updateSelectionParams();
}

function syncHeadInputs(v) {
  const parsedVal = Math.max(1, Math.min(100, parseInt(v) || 24));
  headVal = parsedVal;
  document.getElementById('input-head-range').value = parsedVal;
  document.getElementById('input-head').value = parsedVal;

  const staticHeadInput = document.getElementById('input-static-head');
  const staticVal = parseFloat(staticHeadInput.value) || 0;
  if (staticVal >= parsedVal) {
    staticHeadVal = Math.max(0, parsedVal - 3);
    staticHeadInput.value = staticHeadVal;
  }

  updateSelectionParams();
}

// Primary solver orchestrator
function updateSelectionParams() {
  // Read variables
  flowVal = parseFloat(document.getElementById('input-flow').value) || 75;
  headVal = parseFloat(document.getElementById('input-head').value) || 24;
  staticHeadVal = parseFloat(document.getElementById('input-static-head').value) || 8;
  npshaVal = parseFloat(document.getElementById('input-npsha').value) || 4.5;

  // Make sure static head < head
  if (staticHeadVal >= headVal) {
    staticHeadVal = Math.max(0, headVal - 1);
    document.getElementById('input-static-head').value = staticHeadVal;
  }

  let activeLiquidSG = 1.0;
  let corrections = { headFactor: 1.0, flowFactor: 1.0, effFactor: 1.0 };

  if (liquidTypeVal === 'viscous') {
    const viscosity = parseFloat(document.getElementById('viscosity-cst').value) || 45;
    const density = parseFloat(document.getElementById('viscosity-sg').value) || 0.92;
    activeLiquidSG = density;
    corrections = getViscousCorrections(viscosity, flowVal, headVal);
  } else if (liquidTypeVal === 'slurry') {
    const solidsSG = parseFloat(document.getElementById('slurry-solids-sg').value) || 2.65;
    const concentrationWt = parseFloat(document.getElementById('slurry-concentration-wt').value) || 25;
    const d50 = parseFloat(document.getElementById('slurry-d50').value) || 0.18;
    
    activeLiquidSG = getSlurryMixtureSG(solidsSG, concentrationWt);
    corrections = getSlurryCorrections(solidsSG, concentrationWt, d50);
    
    document.getElementById('calc-mixture-sg').textContent = activeLiquidSG.toFixed(3);
  }

  // Update de-rating displays
  document.getElementById('mult-hr').textContent = corrections.headFactor.toFixed(3);
  document.getElementById('mult-cq').textContent = corrections.flowFactor.toFixed(3);
  document.getElementById('mult-er').textContent = corrections.effFactor.toFixed(3);

  // Math Matching Processor Candidate matching loop
  const candidatesAnalysis = pumpsCache.map(pump => {
    const ch = corrections.headFactor;
    const cq = corrections.flowFactor;
    const ce = corrections.effFactor;

    // Adjusted Nominal curve factors
    const [ha, hb, hc] = pump.coeffHead;
    const corrA_H = (ch * ha) / (cq * cq);
    const corrB_H = (ch * hb) / cq;
    const corrC_H = ch * hc;

    const [ea, eb, ec] = pump.coeffEff;
    const corrA_E = (ce * ea) / (cq * cq);
    const corrB_E = (ce * eb) / cq;
    const corrC_E = ce * ec;

    const [pa, pb, pc] = pump.coeffPwr;
    const [na, nb, nc] = pump.coeffNpsh;

    // affinity law speed parameters solve equation
    // H(Q) = S^2 * H_nom(Q / S) -> solve H(flow) = head
    const sA = corrC_H;
    const sB = corrB_H * flowVal;
    const sC = corrA_H * flowVal * flowVal - headVal;

    let speedRatioRequired = 0;
    let okSpeed = false;
    let hasRoot = false;

    if (Math.abs(sA) > 1e-6) {
      const disc = sB * sB - 4 * sA * sC;
      if (disc >= 0) {
        hasRoot = true;
        const s1 = (-sB + Math.sqrt(disc)) / (2 * sA);
        const s2 = (-sB - Math.sqrt(disc)) / (2 * sA);
        
        const validRoots = [s1, s2].filter(r => r > 0.3 && r < 1.3);
        if (validRoots.length > 0) {
          speedRatioRequired = Math.min(...validRoots);
          okSpeed = speedRatioRequired >= 0.5 && speedRatioRequired <= 1.15;
        }
      }
    }

    const s = speedRatioRequired;
    const flowLimitAtSpeed = pump.maxFlow * cq * s;
    const okLimits = flowVal <= flowLimitAtSpeed && flowVal >= (pump.minFlow * cq * s);

    // Performance at duty point parameters
    let opHead = 0;
    let opEff = 0;
    let opPower = 0;
    let opNpshr = 0;
    let opNpshOk = false;

    if (hasRoot && s > 0) {
      const qNom = flowVal / (cq * s);
      opHead = (ch * ha / (cq * cq)) * flowVal * flowVal + (ch * s * hb / cq) * flowVal + ch * s * s * hc;
      opEff = Math.max(1, corrA_E * flowVal * flowVal + corrB_E * flowVal + corrC_E);
      
      // Shaft Power formula (Sm * Q * H) / (367 * (Eff/100))
      opPower = (activeLiquidSG * flowVal * headVal) / (367 * (opEff / 100) || 1);
      
      // NPSHr scales quadratically with speed ratio: S^2 * NPSHr_nom
      const npshNom = evaluateQuadratic([na, nb, nc], qNom);
      opNpshr = npshNom * s * s;
      opNpshOk = opNpshr <= npshaVal;
    }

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
      chMult: ch,
      cqMult: cq,
      limitsMsg: !okLimits ? 'Flow out of optimal range' : '',
      npshMsg: !opNpshOk ? 'NPSH Margin insufficient' : '',
      speedMsg: s > 1.15 ? 'Required speed exceeds limit' : s < 0.5 ? 'Required speed too low' : ''
    };
  }).sort((a, b) => {
    // Valid BEP sorting first, then rank alphabetically or by efficiency score
    if (a.isValid && !b.isValid) return -1;
    if (!a.isValid && b.isValid) return 1;
    return b.opEff - a.opEff;
  });

  // Display compatibles candidates list count
  const validsCount = candidatesAnalysis.filter(c => c.isValid).length;
  document.getElementById('candidates-header-title').textContent = `Compatible Centrifugal Models Grid (${validsCount} Results)`;
  
  const btnAutoSelect = document.getElementById('btn-auto-select');
  if (validsCount > 0) {
    btnAutoSelect.classList.remove('hidden');
  } else {
    btnAutoSelect.classList.add('hidden');
  }

  // Draw Matching Grid Cards
  const gridContainer = document.getElementById('candidates-grid');
  gridContainer.innerHTML = '';

  if (pumpsCache.length === 0) {
    gridContainer.innerHTML = `
      <div class="text-center py-8 text-slate-500 font-mono text-xs">
        No registered pumps in catalog to search compatibility.
      </div>
    `;
    return;
  }

  candidatesAnalysis.forEach((analysis) => {
    const p = analysis.pump;
    const isSelected = window.selectedSelectionPumpAnalysisId === p.id;
    const card = document.createElement('div');
    card.className = `p-4 rounded border transition-all cursor-pointer flex flex-col md:flex-row md:items-center justify-between gap-4 ${
      isSelected
        ? 'border-amber-500 bg-amber-500/10'
        : analysis.isValid
        ? 'border-white/5 bg-[#101010] hover:border-slate-700 hover:bg-[#141414]'
        : 'border-red-950/40 bg-red-950/5 opacity-60 hover:opacity-100'
    }`;
    card.onclick = () => selectSelectionModel(analysis);

    let metricsHtml = '';
    if (analysis.isValid) {
      metricsHtml = `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono">
          <div class="text-center md:text-left">
            <div class="text-slate-500 font-sans text-[9px] uppercase tracking-wider">Speed Required</div>
            <div class="text-slate-200 font-bold mt-0.5">${analysis.speedPercent}% (${analysis.operatingSpeedRPM} RPM)</div>
          </div>
          <div class="text-center md:text-left">
            <div class="text-slate-500 font-sans text-[9px] uppercase tracking-wider">Duty Eff</div>
            <div class="text-emerald-400 font-bold mt-0.5">${analysis.opEff.toFixed(1)}%</div>
          </div>
          <div class="text-center md:text-left">
            <div class="text-slate-500 font-sans text-[9px] uppercase tracking-wider">Shaft Power</div>
            <div class="text-slate-200 font-bold mt-0.5">${analysis.opPower.toFixed(1)} kW</div>
          </div>
          <div class="text-center md:text-left">
            <div class="text-slate-500 font-sans text-[9px] uppercase tracking-wider">NPSH Req</div>
            <div class="font-bold mt-0.5 ${analysis.opNpshOk ? 'text-slate-200' : 'text-red-400 font-black animate-pulse'}">
              ${analysis.opNpshr.toFixed(1)} m
            </div>
          </div>
        </div>
      `;
    } else {
      metricsHtml = `
        <div class="text-red-400 font-mono text-[10px] leading-none flex items-center gap-1.5 bg-red-950/20 px-2.5 py-1.5 rounded border border-red-900/35">
          <i data-lucide="alert-circle" class="h-3.5 w-3.5 text-red-500 shrink-0"></i>
          <span>${analysis.limitsMsg || analysis.npshMsg || analysis.speedMsg || 'Exceeds hydraulic boundaries'}</span>
        </div>
      `;
    }

    card.innerHTML = `
      <div class="space-y-1">
        <div class="flex items-center gap-2">
          <h4 class="font-serif-clean italic text-white text-sm leading-none">${p.model}</h4>
          ${analysis.isValid ? `
            <span class="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider">
              Compatible
            </span>
          ` : `
            <span class="bg-red-500/10 text-red-400 border border-red-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider">
              Excluded
            </span>
          `}
        </div>
        <div class="flex items-center gap-1.5 text-xs text-slate-500 font-sans">
          <span>${p.manufacturer}</span>
          <span>•</span>
          <span class="font-mono text-[10px] text-slate-400">${p.category} metallurgy</span>
        </div>
      </div>
      
      ${metricsHtml}
    `;

    gridContainer.appendChild(card);
  });

  // Re-trigger icon draws in cards
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }

  // Draw active details panel if selected elements still match
  if (window.selectedSelectionPumpAnalysisId) {
    const liveSelection = candidatesAnalysis.find(c => c.pump.id === window.selectedSelectionPumpAnalysisId);
    if (liveSelection) {
      displaySelectionDetails(liveSelection);
    } else {
      hideSelectionDetails();
    }
  } else {
    hideSelectionDetails();
  }
}

// Selector element triggers detailed performance cards
function selectSelectionModel(analysis) {
  window.selectedSelectionPumpAnalysisId = analysis.pump.id;
  
  // Highlight active cards inside selection layout
  updateSelectionParams(); 
}

// Detail renderer
function displaySelectionDetails(analysis) {
  document.getElementById('selection-empty-card').classList.add('hidden');
  document.getElementById('selection-details-card').classList.remove('hidden');

  const p = analysis.pump;
  document.getElementById('detail-pump-model-name').textContent = `Performance Dynamics: ${p.model}`;
  document.getElementById('detail-pump-spec-line').textContent = 
    `Specification: ${p.speed} RPM // ${p.impellerDiameter}mm // ${p.material || 'Hi-Chrome Metallurgy'}`;

  document.getElementById('detail-rpm').textContent = analysis.operatingSpeedRPM;
  document.getElementById('detail-speed-percent').textContent = `${analysis.speedPercent}% of nominal`;
  document.getElementById('detail-eff').textContent = analysis.opEff.toFixed(1);

  // Load nominal BEP
  const nominationsBEPEff = p.effPoints[1].value;
  const erFactor = parseFloat(document.getElementById('mult-er').textContent) || 1.0;
  document.getElementById('detail-bep-info').textContent = `De-rated BEP: ${(nominationsBEPEff * erFactor).toFixed(1)}%`;

  document.getElementById('detail-power').textContent = analysis.opPower.toFixed(1);
  
  let sgVal = 1.0;
  if (liquidTypeVal === 'viscous') {
    sgVal = parseFloat(document.getElementById('viscosity-sg').value) || 0.92;
  } else if (liquidTypeVal === 'slurry') {
    sgVal = parseFloat(document.getElementById('calc-mixture-sg').textContent) || 1.20;
  }
  document.getElementById('detail-fluid-load').textContent = `${sgVal.toFixed(2)} S.G. fluid load`;

  // Plot Operating point graphics
  const systemPoints = { staticHead: staticHeadVal };
  renderSelectionChart(analysis, flowVal, headVal, systemPoints);
}

// Safety hide overlay handler
function hideSelectionDetails() {
  document.getElementById('selection-details-card').classList.add('hidden');
  document.getElementById('selection-empty-card').classList.remove('hidden');
}

function autoSelectBestPump() {
  // Finds first candidate marked compatible
  const res = pumpsCache.map(p => {
    return p;
  });

  // Select candidates analysis loop to find first correct
  const cq = parseFloat(document.getElementById('mult-cq').textContent) || 1.0;
  const ch = parseFloat(document.getElementById('mult-hr').textContent) || 1.0;
  const ce = parseFloat(document.getElementById('mult-er').textContent) || 1.0;

  let activeLiquidSG = 1.0;
  if (liquidTypeVal === 'viscous') {
    activeLiquidSG = parseFloat(document.getElementById('viscosity-sg').value) || 0.92;
  } else if (liquidTypeVal === 'slurry') {
    activeLiquidSG = parseFloat(document.getElementById('calc-mixture-sg').textContent) || 1.200;
  }

  const compatible = pumpsCache.find(pump => {
    const [ha, hb, hc] = pump.coeffHead;
    const corrA_H = (ch * ha) / (cq * cq);
    const corrB_H = (ch * hb) / cq;
    const corrC_H = ch * hc;

    const sA = corrC_H;
    const sB = corrB_H * flowVal;
    const sC = corrA_H * flowVal * flowVal - headVal;

    let s = 0;
    if (Math.abs(sA) > 1e-6) {
      const disc = sB * sB - 4 * sA * sC;
      if (disc >= 0) {
        const s1 = (-sB + Math.sqrt(disc)) / (2 * sA);
        const s2 = (-sB - Math.sqrt(disc)) / (2 * sA);
        const validRoots = [s1, s2].filter(r => r > 0.3 && r < 1.3);
        if (validRoots.length > 0) {
          s = Math.min(...validRoots);
          const okSpeed = s >= 0.5 && s <= 1.15;
          const flowLimitAtSpeed = pump.maxFlow * cq * s;
          const okLimits = flowVal <= flowLimitAtSpeed && flowVal >= (pump.minFlow * cq * s);
          return okSpeed && okLimits;
        }
      }
    }
    return false;
  });

  if (compatible) {
    // Find matching coefficients
    const qNom = flowVal / cq;
    const eq = compatible;
    const [ha, hb, hc] = eq.coeffHead;
    const corrA_H = (ch * ha) / (cq * cq);
    const corrB_H = (ch * hb) / cq;
    const corrC_H = ch * hc;

    const sA = corrC_H;
    const sB = corrB_H * flowVal;
    const sC = corrA_H * flowVal * flowVal - headVal;
    const disc = sB * sB - 4 * sA * sC;
    const s1 = (-sB + Math.sqrt(disc)) / (2 * sA);
    const s2 = (-sB - Math.sqrt(disc)) / (2 * sA);
    const validRoots = [s1, s2].filter(r => r > 0.3 && r < 1.3);
    const s = Math.min(...validRoots);

    const [ea, eb, ec] = eq.coeffEff;
    const corrA_E = (ce * ea) / (cq * cq);
    const corrB_E = (ce * eb) / cq;
    const corrC_E = ce * ec;
    const opEff = Math.max(1, corrA_E * flowVal * flowVal + corrB_E * flowVal + corrC_E);
    const opPower = (activeLiquidSG * flowVal * headVal) / (367 * (opEff / 100) || 1);

    const [na, nb, nc] = eq.coeffNpsh;
    const npshNom = evaluateQuadratic([na, nb, nc], flowVal / (cq * s));
    const opNpshr = npshNom * s * s;

    const mockAnalysisObj = {
      pump: compatible,
      speedRatio: s,
      speedPercent: Math.round(s * 100),
      operatingSpeedRPM: Math.round(compatible.speed * s),
      opEff: opEff,
      opPower: opPower,
      opNpshr: opNpshr,
      opNpshOk: opNpshr <= npshaVal,
      chMult: ch,
      cqMult: cq
    };

    selectSelectionModel(mockAnalysisObj);
  } else {
    alert('No pump catalog model completely fits these dynamic criteria.');
  }
}

/**
 * SECTION: PUMP COMPARISON MATRIX
 */

function renderComparisonSelector() {
  const container = document.getElementById('comparison-selector-buttons');
  if (!container) return;

  container.innerHTML = '';

  if (pumpsCache.length === 0) {
    container.innerHTML = `<span class="text-slate-500 font-mono text-xs">No pumps in database.</span>`;
    return;
  }

  const palette = ['#ea580c', '#3b82f6', '#10b981'];

  pumpsCache.forEach(p => {
    const isSelected = comparedIds.includes(p.id);
    const idx = comparedIds.indexOf(p.id);
    const btn = document.createElement('button');
    
    btn.className = `px-3 py-2 rounded text-[11px] font-bold uppercase tracking-wider border transition-all flex items-center gap-2 cursor-pointer ${
      isSelected
        ? 'border-amber-500 bg-amber-500/10 text-amber-400 shadow-sm'
        : 'border-white/5 hover:border-white/10 bg-[#121212] hover:bg-[#161616] text-slate-400 hover:text-white'
    }`;
    btn.onclick = () => toggleComparison(p.id);

    btn.innerHTML = `
      ${isSelected ? `<span class="h-2 w-2 rounded-full block animate-pulse" style="background-color: ${palette[idx] || '#ea580c'}"></span>` : ''}
      ${p.model}
      <span class="font-mono text-[9px] text-slate-400 bg-black border border-white/10 px-1 py-0.5 rounded">
        ${p.category}
      </span>
    `;

    container.appendChild(btn);
  });
}

function toggleComparison(pumpId) {
  if (comparedIds.includes(pumpId)) {
    comparedIds = comparedIds.filter(id => id !== pumpId);
  } else {
    if (comparedIds.length >= 3) {
      alert('You can select a maximum of 3 catalog models for side-by-side matrices overlays.');
      return;
    }
    comparedIds.push(pumpId);
  }

  renderComparisonSelector();
  updateComparisonView();
}

function updateComparisonView() {
  const displayBox = document.getElementById('comparison-display-container');
  const emptyBox = document.getElementById('comparison-empty-placeholder');

  if (comparedIds.length === 0) {
    displayBox.classList.add('hidden');
    emptyBox.classList.remove('hidden');
    return;
  }

  emptyBox.className = 'hidden';
  displayBox.className = 'hidden';
  emptyBox.classList.add('hidden');
  displayBox.classList.remove('hidden');

  const selectedPumps = pumpsCache.filter(p => comparedIds.includes(p.id));
  const palette = ['#ea580c', '#3b82f6', '#10b981'];

  // 1. Build Headers
  const headerContainer = document.getElementById('comparison-table-headers');
  headerContainer.innerHTML = `<th class="py-2 text-[10px] uppercase tracking-wider">Specification</th>`;
  
  selectedPumps.forEach((p, i) => {
    const th = document.createElement('th');
    th.className = 'py-2 px-3 text-[11px] font-serif-clean italic font-bold';
    th.style.color = palette[i % palette.length];
    th.textContent = p.model;
    headerContainer.appendChild(th);
  });

  // 2. Build rows specs comparisons
  const body = document.getElementById('comparison-table-body');
  body.innerHTML = '';

  const specifications = [
    { label: 'Manufacturer', key: 'manufacturer' },
    { label: 'Fluid Category', key: 'category' },
    { label: 'Metallurgy / Lining', key: 'material', default: 'Cast Iron' },
    { label: 'Speed Specifications', suffix: ' RPM', key: 'speed' },
    { label: 'Impeller Diameter', suffix: ' mm', key: 'impellerDiameter' },
    { label: 'HQ Operating Range', suffix: ' m³/h', format: (p) => `${p.minFlow} - ${p.maxFlow}` },
    { label: 'Shutoff Head (Max H)', format: (p) => `${evaluateQuadratic(p.coeffHead, 0).toFixed(1)} m` },
    { label: 'BEP Coordinate (Water)', format: (p) => `
      <div class="font-bold text-[#10b981]">${p.effPoints[1].value.toFixed(0)}% Eff</div>
      <div class="text-[10px] text-slate-500">at ${p.headPoints[1].flow} m³/h @ ${p.headPoints[1].value}m</div>
    `},
    { label: 'Shaft Power BEP', format: (p) => `${evaluateQuadratic(p.coeffPwr, p.headPoints[1].flow).toFixed(1)} kW` },
    { label: 'NPSH Req (at BEP)', format: (p) => `${evaluateQuadratic(p.coeffNpsh, p.headPoints[1].flow).toFixed(1)} m` }
  ];

  specifications.forEach(spec => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-white/5 border-b border-white/5';
    
    // Spec Label TD
    const tdLabel = document.createElement('td');
    tdLabel.className = 'py-3 font-medium text-slate-500 text-xs';
    tdLabel.textContent = spec.label;
    tr.appendChild(tdLabel);

    // Dynamic cells per pump
    selectedPumps.forEach(p => {
      const tdVal = document.createElement('td');
      tdVal.className = 'py-3 px-3 text-xs text-slate-200 font-mono';
      
      if (spec.format) {
        tdVal.innerHTML = spec.format(p);
      } else {
        const rawFieldData = p[spec.key];
        tdVal.textContent = (rawFieldData !== undefined ? rawFieldData : (spec.default || '')) + (spec.suffix || '');
      }

      tr.appendChild(tdVal);
    });

    body.appendChild(tr);
  });

  // Calculate overall graph limits for comparison axes scaling
  const maxFlowLimit = Math.max(...selectedPumps.map(p => p.maxFlow)) * 1.15;
  const maxHeadLimit = Math.max(...selectedPumps.map(p => {
    const h0 = evaluateQuadratic(p.coeffHead, 0);
    return Math.max(h0, ...p.headPoints.map(pt => pt.value));
  })) * 1.15;

  const graphLimits = {
    maxFlow: Math.ceil(maxFlowLimit),
    maxHead: Math.ceil(maxHeadLimit)
  };

  // 3. Draw comparison chart
  renderComparisonChart(selectedPumps, graphLimits);
}
