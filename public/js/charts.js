/**
 * FluidForce Elite - High-Resolution Hydraulic Curves Visualizers with Chart.js
 */

let catalogChartInstance = null;
let selectionChartInstance = null;
let comparisonChartInstance = null;

// Helper to destroy an existing chart
function safeDestroy(chart) {
  if (chart) {
    chart.destroy();
  }
}

// Visualizer: Catalog View
function renderCatalogChart(pump) {
  const canvas = document.getElementById('catalogChartCanvas');
  if (!canvas) return;

  safeDestroy(catalogChartInstance);

  const ctx = canvas.getContext('2d');
  const pointsCount = 40;
  const flows = [];
  const heads = [];
  const efficiencies = [];
  const powers = [];
  const npshs = [];

  const maxF = pump.maxFlow * 1.1;
  for (let i = 0; i <= pointsCount; i++) {
    const q = (maxF * i) / pointsCount;
    flows.push(q);
    heads.push(Math.max(0, evaluateQuadratic(pump.coeffHead, q)));
    efficiencies.push(Math.max(0, evaluateQuadratic(pump.coeffEff, q)));
    powers.push(Math.max(0, evaluateQuadratic(pump.coeffPwr, q)));
    npshs.push(Math.max(0, evaluateQuadratic(pump.coeffNpsh, q)));
  }

  catalogChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: flows.map(f => parseFloat(f.toFixed(1))),
      datasets: [
        {
          label: 'Total Dynamic Head (m)',
          data: heads,
          borderColor: '#fbbf24', // Amber
          backgroundColor: 'transparent',
          borderWidth: 3,
          yAxisID: 'y_head',
          tension: 0.1,
          pointRadius: 0
        },
        {
          label: 'Efficiency (%)',
          data: efficiencies,
          borderColor: '#10b981', // Emerald
          backgroundColor: 'transparent',
          borderWidth: 2,
          yAxisID: 'y_eff',
          tension: 0.1,
          pointRadius: 0
        },
        {
          label: 'Shaft Power (kW)',
          data: powers,
          borderColor: '#3b82f6', // blue
          backgroundColor: 'transparent',
          borderWidth: 2,
          yAxisID: 'y_power',
          tension: 0.1,
          pointRadius: 0
        },
        {
          label: 'NPSH Required (m)',
          data: npshs,
          borderColor: '#a855f7', // purple
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderDash: [4, 4],
          yAxisID: 'y_head',
          tension: 0.1,
          pointRadius: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: '#94a3b8',
            font: { size: 10, family: 'Inter' }
          }
        }
      },
      scales: {
        x: {
          title: {
            display: true,
            text: 'Flow Rate (m³/h)',
            color: '#64748b',
            font: { size: 10, family: 'Inter', weight: 'bold' }
          },
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 9 } }
        },
        y_head: {
          type: 'linear',
          position: 'left',
          title: {
            display: true,
            text: 'Head / NPSH (meters)',
            color: '#fbbf24'
          },
          grid: { color: 'rgba(255,255,255,0.08)' },
          ticks: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 9 } }
        },
        y_eff: {
          type: 'linear',
          position: 'right',
          title: {
            display: true,
            text: 'Efficiency (%)',
            color: '#10b981'
          },
          grid: { drawOnChartArea: false },
          ticks: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 9 } },
          min: 0,
          max: 100
        },
        y_power: {
          type: 'linear',
          position: 'right',
          title: {
            display: true,
            text: 'Shaft Power (kW)',
            color: '#3b82f6'
          },
          grid: { drawOnChartArea: false },
          ticks: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 9 } }
        }
      }
    }
  });

  // Re-trigger icon processing
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }
}

// Visualizer: Selection Active Pump Operating Point Curve
function renderSelectionChart(analysis, requestedFlow, requestedHead, systemPoints) {
  const canvas = document.getElementById('selectionChartCanvas');
  if (!canvas) return;

  safeDestroy(selectionChartInstance);

  const ctx = canvas.getContext('2d');
  const pump = analysis.pump;
  const sSpeed = analysis.speedRatio;
  const limitsF = pump.maxFlow * sSpeed * 1.25;

  const pointsCount = 40;
  const labelFlows = [];
  const pumpHeads = [];

  // Recalculate coefficients adjusted for de-ratings at operating speed
  // (We can resolve de-rated coefficients from analysis or re-fit for display)
  const [ha, hb, hc] = pump.coeffHead;
  const cq = analysis.cqMult || 1.0;
  const ch = analysis.chMult || 1.0;

  // H = ch * H_nom(Q / cq) -> adjusted coefficients at nominal speed
  // Further scale with speed ratio S (Affinity Laws):
  // Q_speed = S * Q_nom, H_speed = S^2 * H_nom
  // Complete combined speed-derated head equation:
  // H(Q) = ch * S^2 * [ ha * (Q / (S * cq))^2 + hb * (Q / (S * cq)) + hc ]
  // H(Q) = (ch * ha / cq^2) * Q^2 + (ch * S * hb / cq) * Q + (ch * S^2 * hc)
  const a_H = (ch * ha) / (cq * cq);
  const b_H = (ch * sSpeed * hb) / cq;
  const c_H = ch * sSpeed * sSpeed * hc;

  for (let i = 0; i <= pointsCount; i++) {
    const q = (limitsF * i) / pointsCount;
    labelFlows.push(q);
    pumpHeads.push(Math.max(0, a_H * q * q + b_H * q + c_H));
  }

  // Find system points
  const systemHeads = labelFlows.map(q => {
    // kFactor = (requestedHead - staticHead) / (requestedFlow ^ 2)
    const staticHead = systemPoints.staticHead;
    const frictionHead = requestedHead - staticHead;
    const kFactor = frictionHead / (requestedFlow * requestedFlow || 1);
    return staticHead + kFactor * q * q;
  });

  selectionChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labelFlows.map(f => parseFloat(f.toFixed(1))),
      datasets: [
        {
          label: `${pump.model} Head at ${analysis.speedPercent}% Speed (m)`,
          data: pumpHeads,
          borderColor: '#fbbf24', // Amber
          backgroundColor: 'transparent',
          borderWidth: 3,
          tension: 0.1,
          pointRadius: 0
        },
        {
          label: 'System Hydraulic Resistance Head System Curve (m)',
          data: systemHeads,
          borderColor: '#3b82f6', // Celestial Blue
          backgroundColor: 'transparent',
          borderWidth: 2,
          borderDash: [5, 5],
          tension: 0.1,
          pointRadius: 0
        },
        {
          label: 'Operating Duty Point Intersect',
          data: [{ x: requestedFlow, y: requestedHead }], // Scatter point
          borderColor: '#ef4444', // Red indicator
          backgroundColor: '#ef4444',
          borderWidth: 1,
          pointRadius: 6,
          pointHoverRadius: 8,
          showLine: false,
          type: 'scatter'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: '#94a3b8',
            font: { size: 10 }
          }
        }
      },
      scales: {
        x: {
          type: 'linear',
          position: 'bottom',
          title: {
            display: true,
            text: 'Flow Rate Rate (Q) — m³/h',
            color: '#64748b',
          },
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 9 } },
          min: 0,
          max: parseFloat(limitsF.toFixed(0))
        },
        y: {
          title: {
            display: true,
            text: 'Total Dynamic Head (H) — meters',
            color: '#94a3b8'
          },
          grid: { color: 'rgba(255,255,255,0.08)' },
          ticks: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 9 } },
          min: 0,
          max: parseFloat((requestedHead * 1.5).toFixed(0))
        }
      }
    }
  });
}

// Visualizer: Overlaid Pumps Comparison Curves
function renderComparisonChart(comparedPumpsList, limits) {
  const canvas = document.getElementById('comparisonChartCanvas');
  if (!canvas) return;

  safeDestroy(comparisonChartInstance);

  const ctx = canvas.getContext('2d');
  const palette = ['#ea580c', '#3b82f6', '#10b981']; // Orange, Blue, Green
  const datasets = [];

  comparedPumpsList.forEach((pump, index) => {
    const pointsCount = 45;
    const dataPoints = [];
    const fLimit = pump.maxFlow * 1.1;

    for (let i = 0; i <= pointsCount; i++) {
      const q = (fLimit * i) / pointsCount;
      const h = Math.max(0, evaluateQuadratic(pump.coeffHead, q));
      dataPoints.push({ x: q, y: h });
    }

    datasets.push({
      label: `${pump.model} Performance Head-curve`,
      data: dataPoints,
      borderColor: palette[index % palette.length],
      backgroundColor: 'transparent',
      borderWidth: 3,
      tension: 0.1,
      pointRadius: 0
    });
  });

  comparisonChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: '#94a3b8',
            font: { size: 9 }
          }
        }
      },
      scales: {
        x: {
          type: 'linear',
          position: 'bottom',
          title: {
            display: true,
            text: 'Flow Rate (Q) — m³/h',
            color: '#64748b'
          },
          grid: { color: 'rgba(255,255,255,0.05)' },
          ticks: { color: '#64748b', font: { family: 'JetBrains Mono', size: 9 } },
          min: 0,
          max: limits.maxFlow
        },
        y: {
          title: {
            display: true,
            text: 'Total Dynamic Head (H) — meters',
            color: '#94a3b8'
          },
          grid: { color: 'rgba(255,255,255,0.08)' },
          ticks: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 9 } },
          min: 0,
          max: limits.maxHead
        }
      }
    }
  });
}
