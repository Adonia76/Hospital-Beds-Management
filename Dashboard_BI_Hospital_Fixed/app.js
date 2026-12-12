/* ==========================================================================
   Dashboard BI Rumah Sakit X — D3.js v7 Interactive Application (Enhanced)
   Fitur Interaktif Lengkap:
   - Dynamic Metric Switcher & Toggleable Series Legend pada Weekly Trend
   - Smooth Vertical Crosshair Hover (Bisect) + D3 BrushX Rentang Minggu
   - Full Cross-Filtering di Semua Visual (Unit, Kuartal, Bulan, Event, Usia, Peran)
   - Interactive KPI Cards (Hover Insight + Click Navigation)
   - Sortable, Searchable Diagnostic Table + Modal Drill-Down Detail (Week x Service)
   ========================================================================== */

const KPI_TARGETS = {
  fulfillmentRate: { target: 51.28, dir: 'up', label: '≥ 51,28%' },
  refusalRate:     { target: 48.72, dir: 'down', label: '≤ 48,72%' },
  satisfaction:    { target: 80.37, dir: 'up', label: '≥ 80,37' },
  attendanceRate:  { target: 67.26, dir: 'up', label: '≥ 67,26%' },
  staffMorale:     { target: 74.06, dir: 'up', label: '≥ 74,06' },
  demandBedRatio:  { target: 1.83,  dir: 'down', label: '≤ 1,83x' }
};

const SERVICE_LABELS = {
  emergency: 'Emergency',
  general_medicine: 'General Medicine',
  surgery: 'Surgery',
  ICU: 'ICU'
};

const EVENT_LABELS = {
  none: 'Normal',
  flu: 'Wabah Flu',
  donation: 'Donasi',
  strike: 'Mogok Kerja'
};

const ROLE_LABELS = {
  doctor: 'Doctor',
  nurse: 'Nurse',
  nursing_assistant: 'Nursing Asst.'
};

const PALETTE = {
  teal: '#1E7B74',
  coral: '#C85A43',
  blue: '#3B6E9C',
  gold: '#B58129',
  sage: '#2D7D5A',
  purple: '#7E5A9B',
  slate: '#526577',
  services: {
    emergency: '#C85A43',
    general_medicine: '#3B6E9C',
    surgery: '#1E7B74',
    ICU: '#7E5A9B'
  },
  events: {
    none: '#64748B',
    flu: '#C85A43',
    donation: '#1E7B74',
    strike: '#B58129'
  },
  ages: {
    '0-17': '#5A8BB0',
    '18-39': '#3B6E9C',
    '40-59': '#1E7B74',
    '60+': '#B58129'
  }
};

const TREND_MODES = {
  volume: {
    label: 'Volume Pasien',
    unit: 'pasien',
    yFormat: d => d,
    series: [
      { key: 'request', label: 'Permintaan', color: PALETTE.blue },
      { key: 'admitted', label: 'Diterima', color: PALETTE.teal },
      { key: 'refused', label: 'Ditolak', color: PALETTE.coral }
    ]
  },
  rates: {
    label: 'Fulfillment vs Refusal (%)',
    unit: '%',
    yDomain: [0, 100],
    yFormat: d => `${d}%`,
    series: [
      { key: 'fulfillmentRate', label: 'Fulfillment (%)', color: PALETTE.teal },
      { key: 'refusalRate', label: 'Refusal (%)', color: PALETTE.coral }
    ]
  },
  quality: {
    label: 'Kepuasan & Moral',
    unit: 'skor',
    yDomain: [30, 100],
    yFormat: d => d,
    series: [
      { key: 'satisfaction', label: 'Kepuasan Pasien', color: PALETTE.purple },
      { key: 'morale', label: 'Staff Morale', color: PALETTE.gold }
    ]
  },
  capacity: {
    label: 'Demand/Bed Ratio',
    unit: 'x',
    yFormat: d => `${d}x`,
    targetLine: KPI_TARGETS.demandBedRatio.target,
    series: [
      { key: 'demandRatio', label: 'Demand/Bed (x)', color: PALETTE.coral }
    ]
  }
};

const state = {
  service: 'ALL',
  quarter: 'ALL',
  month: 'ALL',
  event: 'ALL',
  ageGroup: 'ALL',
  staffRole: 'ALL',
  weekRange: [1, 52],
  activeTab: 'executive',
  trendMode: 'volume',
  hiddenSeries: new Set(),
  showEventMarkers: true,
  ageChartMetric: 'avg_sat', // 'avg_sat' | 'avg_los'
  tableSearch: '',
  tableSortKey: 'refusal_rate',
  tableSortDir: 'desc',
  tableLimit: 15
};

let RAW_DATA = {
  serviceWeek: [],
  staffWeekly: [],
  patientSummary: [],
  dimDate: []
};

const tooltip = d3.select('#tooltip');

function showTooltip(event, html) {
  tooltip.html(html).style('opacity', 1).attr('aria-hidden', 'false');
  moveTooltip(event);
}

function moveTooltip(event) {
  const pad = 14;
  const tipNode = tooltip.node();
  if (!tipNode) return;
  const rect = tipNode.getBoundingClientRect();
  let left = event.clientX + pad;
  let top = event.clientY + pad;
  if (left + rect.width > window.innerWidth - 10) left = event.clientX - rect.width - pad;
  if (top + rect.height > window.innerHeight - 10) top = event.clientY - rect.height - pad;
  tooltip.style('left', `${Math.max(8, left)}px`).style('top', `${Math.max(8, top)}px`);
}

function hideTooltip() {
  tooltip.style('opacity', 0).attr('aria-hidden', 'true');
}

function getContainerWidth(container, fallback = 480) {
  const node = container.node();
  if (!node) return fallback;
  const rect = node.getBoundingClientRect();
  if (rect && rect.width > 40) return rect.width;
  if (node.parentElement && node.parentElement.clientWidth > 40) {
    return node.parentElement.clientWidth - 36;
  }
  return fallback;
}

/* ==========================================================================
   Inject Dynamic Interactive Controls & Styles (Zero HTML/CSS Edit Needed)
   ========================================================================== */
function injectInteractiveUI() {
  if (!document.getElementById('bi-enhanced-styles')) {
    const style = document.createElement('style');
    style.id = 'bi-enhanced-styles';
    style.textContent = `
      .bi-pill-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
      .bi-pill-btn {
        background: #E6ECF0; color: #334656; border: 1px solid #CBD5DF;
        padding: 4px 10px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
        cursor: pointer; transition: all 0.15s ease;
      }
      .bi-pill-btn:hover { background: #DCE4EA; color: #1E2C38; }
      .bi-pill-btn.active { background: #1E7B74; color: #FFFFFF; border-color: #1E7B74; }
      .legend-toggle-item {
        cursor: pointer; padding: 2px 7px; border-radius: 6px; user-select: none;
        transition: opacity 0.15s ease, background 0.15s ease;
      }
      .legend-toggle-item:hover { background: #E6ECF0; }
      .legend-toggle-item.muted { opacity: 0.38; text-decoration: line-through; }
      .kpi-card { cursor: pointer; position: relative; }
      .kpi-card:hover { box-shadow: 0 6px 16px rgba(30, 44, 56, 0.12); }
      .kpi-subhint { font-size: 10.5px; color: #526577; margin-top: 4px; }
      .table-toolbar {
        display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
        gap: 10px; margin-bottom: 10px; padding: 8px 10px; background: #EBF0F4;
        border-radius: 8px; border: 1px solid #D5DEE6;
      }
      .table-search-input {
        padding: 6px 10px; border: 1px solid #CBD5DF; border-radius: 6px;
        font-size: 12.5px; min-width: 220px; background: #FFFFFF; color: #1E2C38;
      }
      .table-search-input:focus { outline: none; border-color: #1E7B74; }
      #diagnostic-table th.sortable { cursor: pointer; user-select: none; white-space: nowrap; }
      #diagnostic-table th.sortable:hover { background: #D7E2EA; }
      #diagnostic-table tbody tr { cursor: pointer; transition: background 0.12s ease; }
      #diagnostic-table tbody tr:hover { background: #DFECEB !important; }
      .bi-modal-backdrop {
        position: fixed; inset: 0; background: rgba(20, 32, 42, 0.55);
        display: none; place-items: center; z-index: 200; padding: 16px;
        backdrop-filter: blur(2px);
      }
      .bi-modal-backdrop.open { display: grid; }
      .bi-modal-card {
        background: #F4F7F9; border: 1px solid #CBD5DF; border-radius: 12px;
        max-width: 680px; width: 100%; max-height: 88vh; overflow-y: auto;
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.25); padding: 20px 22px;
      }
      .bi-modal-header {
        display: flex; justify-content: space-between; align-items: flex-start;
        border-bottom: 1px solid #DCE4EC; padding-bottom: 12px; margin-bottom: 14px;
      }
      .bi-modal-close {
        background: #E2E9EF; border: none; border-radius: 6px; width: 30px; height: 30px;
        font-size: 18px; font-weight: 700; cursor: pointer; color: #1E2C38;
      }
      .bi-modal-close:hover { background: #C85A43; color: #FFF; }
      .bi-modal-grid {
        display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
        gap: 10px; margin-bottom: 16px;
      }
      .bi-mini-stat {
        background: #FFFFFF; border: 1px solid #DCE4EC; border-radius: 8px; padding: 10px 12px;
      }
      .bi-mini-stat span { display: block; font-size: 11px; color: #526577; font-weight: 600; }
      .bi-mini-stat strong { font-size: 17px; color: #1E2C38; }
      .bi-prog-track {
        height: 8px; background: #DCE4EC; border-radius: 999px; overflow: hidden; margin-top: 4px;
      }
      .bi-prog-fill { height: 100%; background: #1E7B74; border-radius: 999px; }
    `;
    document.head.appendChild(style);
  }

  // 1. Add Age Group Filter to Global Filter Bar if not present
  const filterBar = d3.select('.filter-bar');
  if (!filterBar.empty() && document.getElementById('filter-age') === null) {
    const brushGroup = filterBar.select('.week-range-info').node();
    const ageDiv = document.createElement('div');
    ageDiv.className = 'filter-group';
    ageDiv.innerHTML = `
      <label for="filter-age">Kelompok Usia</label>
      <select id="filter-age">
        <option value="ALL">Semua Usia (4 Kelompok)</option>
        <option value="0-17">0–17 Tahun (Anak)</option>
        <option value="18-39">18–39 Tahun (Dewasa Muda)</option>
        <option value="40-59">40–59 Tahun (Paruh Baya)</option>
        <option value="60+">60+ Tahun (Lansia)</option>
      </select>
    `;
    if (brushGroup) {
      filterBar.node().insertBefore(ageDiv, brushGroup);
    } else {
      filterBar.node().appendChild(ageDiv);
    }
  }

  // 2. Add Metric Switcher Controls to Weekly Trend Card Header
  const trendChartNode = document.getElementById('chart-weekly-trend');
  if (trendChartNode && !document.getElementById('trend-mode-bar')) {
    const card = trendChartNode.closest('.card');
    if (card) {
      const bar = document.createElement('div');
      bar.id = 'trend-mode-bar';
      bar.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;';
      bar.innerHTML = `
        <div class="bi-pill-bar" id="trend-mode-pills">
          ${Object.entries(TREND_MODES).map(([k, v]) => `
            <button type="button" class="bi-pill-btn ${state.trendMode === k ? 'active' : ''}" data-mode="${k}">
              ${v.label}
            </button>
          `).join('')}
        </div>
        <label style="font-size:11.5px;color:#526577;display:flex;align-items:center;gap:5px;cursor:pointer;font-weight:600;">
          <input type="checkbox" id="toggle-event-markers" ${state.showEventMarkers ? 'checked' : ''} />
          Tampilkan Penanda Event (Flu / Strike / Donation)
        </label>
      `;
      card.insertBefore(bar, trendChartNode);

      bar.querySelectorAll('.bi-pill-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.trendMode = btn.getAttribute('data-mode');
          state.hiddenSeries.clear();
          bar.querySelectorAll('.bi-pill-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          renderWeeklyTrendChart();
        });
      });

      const chk = bar.querySelector('#toggle-event-markers');
      if (chk) {
        chk.addEventListener('change', e => {
          state.showEventMarkers = e.target.checked;
          renderWeeklyTrendChart();
        });
      }
    }
  }

  // 3. Add Metric Switcher to Visual 7 (Satisfaction vs LOS by Age)
  const ageChartNode = document.getElementById('chart-patient-age');
  if (ageChartNode && !document.getElementById('age-metric-bar')) {
    const card = ageChartNode.closest('.card');
    if (card) {
      const bar = document.createElement('div');
      bar.id = 'age-metric-bar';
      bar.className = 'bi-pill-bar';
      bar.style.marginBottom = '8px';
      bar.innerHTML = `
        <button type="button" class="bi-pill-btn active" data-agemetric="avg_sat">Skor Kepuasan Pasien</button>
        <button type="button" class="bi-pill-btn" data-agemetric="avg_los">Rata-rata Lama Rawat (LOS Hari)</button>
      `;
      card.insertBefore(bar, ageChartNode);
      bar.querySelectorAll('.bi-pill-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.ageChartMetric = btn.getAttribute('data-agemetric');
          bar.querySelectorAll('.bi-pill-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          renderPatientAgeChart();
        });
      });
    }
  }

  // 4. Add Role Filter Pills to Staff Heatmap (Visual 9)
  const heatmapNode = document.getElementById('chart-staff-heatmap');
  if (heatmapNode && !document.getElementById('heatmap-role-bar')) {
    const card = heatmapNode.closest('.card');
    if (card) {
      const bar = document.createElement('div');
      bar.id = 'heatmap-role-bar';
      bar.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;';
      bar.innerHTML = `
        <div class="bi-pill-bar">
          <button type="button" class="bi-pill-btn active" data-role="ALL">Semua Peran</button>
          <button type="button" class="bi-pill-btn" data-role="doctor">Doctor</button>
          <button type="button" class="bi-pill-btn" data-role="nurse">Nurse</button>
          <button type="button" class="bi-pill-btn" data-role="nursing_assistant">Nursing Asst.</button>
        </div>
        <div style="display:flex;align-items:center;gap:6px;font-size:11px;color:#526577;font-weight:600;">
          <span>45%</span>
          <span style="display:inline-block;width:72px;height:10px;border-radius:4px;background:linear-gradient(90deg,#ffffd9,#7fcdbb,#1d91c0,#0c2c84);"></span>
          <span>72%+</span>
        </div>
      `;
      card.insertBefore(bar, heatmapNode);
      bar.querySelectorAll('.bi-pill-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.staffRole = btn.getAttribute('data-role');
          bar.querySelectorAll('.bi-pill-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          renderStaffHeatmap();
        });
      });
    }
  }

  // 5. Add Search, Sort & Limit Toolbar to Diagnostic Table (Visual 11)
  const tableEl = document.getElementById('diagnostic-table');
  if (tableEl && !document.getElementById('diagnostic-toolbar')) {
    const wrap = tableEl.closest('.table-wrap');
    if (wrap && wrap.parentElement) {
      const toolbar = document.createElement('div');
      toolbar.id = 'diagnostic-toolbar';
      toolbar.className = 'table-toolbar';
      toolbar.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <input type="text" id="table-search-input" class="table-search-input" placeholder="Cari minggu (W1), bulan, unit, atau event..." />
          <span id="table-row-count" style="font-size:12px;color:#526577;font-weight:600;"></span>
        </div>
        <div class="bi-pill-bar">
          <button type="button" class="bi-pill-btn active" data-limit="15">Top 15</button>
          <button type="button" class="bi-pill-btn" data-limit="50">Top 50</button>
          <button type="button" class="bi-pill-btn" data-limit="999">Semua Baris</button>
        </div>
      `;
      wrap.parentElement.insertBefore(toolbar, wrap);

      const searchInput = toolbar.querySelector('#table-search-input');
      searchInput.addEventListener('input', e => {
        state.tableSearch = e.target.value.trim().toLowerCase();
        renderDiagnosticTable();
      });

      toolbar.querySelectorAll('.bi-pill-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.tableLimit = Number(btn.getAttribute('data-limit'));
          toolbar.querySelectorAll('.bi-pill-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          renderDiagnosticTable();
        });
      });

      const sortColumns = [
        'week', 'month', 'service', 'event', 'available_beds',
        'patients_request', 'patients_admitted', 'patients_refused',
        'refusal_rate', 'demand_capacity_ratio', 'staff_morale'
      ];
      tableEl.querySelectorAll('thead th').forEach((th, idx) => {
        const key = sortColumns[idx];
        if (!key) return;
        th.classList.add('sortable');
        th.dataset.sortKey = key;
        th.dataset.baseText = th.textContent.trim();
        th.addEventListener('click', () => {
          if (state.tableSortKey === key) {
            state.tableSortDir = state.tableSortDir === 'desc' ? 'asc' : 'desc';
          } else {
            state.tableSortKey = key;
            state.tableSortDir = 'desc';
          }
          renderDiagnosticTable();
        });
      });
    }
  }

  // 6. Create Drill-Down Modal Container
  if (!document.getElementById('bi-drilldown-modal')) {
    const modal = document.createElement('div');
    modal.id = 'bi-drilldown-modal';
    modal.className = 'bi-modal-backdrop';
    modal.innerHTML = `
      <div class="bi-modal-card" role="dialog" aria-modal="true">
        <div class="bi-modal-header">
          <div>
            <h3 id="bi-modal-title" style="font-size:17px;font-weight:700;color:#1E2C38;">Detail Operasional</h3>
            <p id="bi-modal-subtitle" style="font-size:12.5px;color:#526577;margin-top:2px;"></p>
          </div>
          <button type="button" class="bi-modal-close" id="bi-modal-close-btn" title="Tutup">&times;</button>
        </div>
        <div id="bi-modal-body"></div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', e => {
      if (e.target === modal) modal.classList.remove('open');
    });
    document.getElementById('bi-modal-close-btn').addEventListener('click', () => {
      modal.classList.remove('open');
    });
  }
}

/* ==========================================================================
   Drill-Down Modal Renderer (Week x Service Deep-Dive)
   ========================================================================== */
function openWeekServiceDrilldown(week, service) {
  const modal = document.getElementById('bi-drilldown-modal');
  if (!modal) return;

  const swRow = (RAW_DATA.serviceWeek || []).find(d => +d.week === +week && d.service === service);
  const staffRows = (RAW_DATA.staffWeekly || []).filter(d => +d.week === +week && d.service === service);
  const ptRows = (RAW_DATA.patientSummary || []).filter(d => +d.week === +week && d.service === service);

  if (!swRow) return;

  document.getElementById('bi-modal-title').textContent =
    `Drill-Down: ${SERVICE_LABELS[service] || service} — Minggu ke-${week} (${swRow.month_name} ${swRow.quarter})`;
  document.getElementById('bi-modal-subtitle').innerHTML =
    `Mulai Minggu: <b>${swRow.week_start}</b> &bull; Kondisi Operasional: <span class="pill-event pill-${swRow.event}">${EVENT_LABELS[swRow.event] || swRow.event}</span>`;

  const body = document.getElementById('bi-modal-body');
  const refusalPct = (+swRow.refusal_rate * 100).toFixed(1);
  const fulfillPct = (+swRow.fulfillment_rate * 100).toFixed(1);

  const staffHtml = staffRows.length
    ? staffRows.map(s => {
        const att = (+s.attendance_rate * 100).toFixed(1);
        return `
          <div style="margin-bottom:8px;">
            <div style="display:flex;justify-content:space-between;font-size:12.5px;">
              <strong>${ROLE_LABELS[s.role] || s.role}</strong>
              <span>Hadir: <b>${s.present}/${s.scheduled}</b> staf (<b>${att}%</b>)</span>
            </div>
            <div class="bi-prog-track">
              <div class="bi-prog-fill" style="width:${Math.min(100, att)}%;background:${+att >= 67.26 ? '#1E7B74' : '#C85A43'};"></div>
            </div>
          </div>
        `;
      }).join('')
    : '<p style="font-size:12.5px;color:#526577;">Data kehadiran staf tidak tersedia untuk kombinasi ini.</p>';

  const ptHtml = ptRows.length
    ? `<table style="width:100%;font-size:12px;border-collapse:collapse;margin-top:6px;">
        <thead>
          <tr>
            <th>Kelompok Usia</th>
            <th>Sampel Pasien</th>
            <th>Avg Kepuasan</th>
            <th>Avg Lama Rawat (LOS)</th>
          </tr>
        </thead>
        <tbody>
          ${ptRows.map(p => `
            <tr>
              <td><strong>${p.age_group} Tahun</strong></td>
              <td>${p.patient_count} pasien</td>
              <td>${Number(p.avg_satisfaction).toFixed(1)}</td>
              <td>${Number(p.avg_los).toFixed(1)} hari</td>
            </tr>
          `).join('')}
        </tbody>
      </table>`
    : '<p style="font-size:12.5px;color:#526577;">Tidak ada sampel rawat inap tercatat pada minggu & unit ini.</p>';

  body.innerHTML = `
    <div class="bi-modal-grid">
      <div class="bi-mini-stat"><span>Tempat Tidur</span><strong>${swRow.available_beds}</strong></div>
      <div class="bi-mini-stat"><span>Permintaan</span><strong>${swRow.patients_request}</strong></div>
      <div class="bi-mini-stat"><span>Diterima (${fulfillPct}%)</span><strong style="color:#1E7B74;">${swRow.patients_admitted}</strong></div>
      <div class="bi-mini-stat"><span>Ditolak (${refusalPct}%)</span><strong style="color:#C85A43;">${swRow.patients_refused}</strong></div>
      <div class="bi-mini-stat"><span>Demand / Bed</span><strong>${Number(swRow.demand_capacity_ratio).toFixed(2)}x</strong></div>
      <div class="bi-mini-stat"><span>Staff Morale</span><strong>${swRow.staff_morale}</strong></div>
    </div>

    <div style="background:#FFFFFF;border:1px solid #DCE4EC;border-radius:8px;padding:12px 14px;margin-bottom:12px;">
      <h4 style="font-size:13px;font-weight:700;margin-bottom:8px;color:#1E2C38;">1. Kehadiran SDM per Peran (fact_staff_weekly_agg)</h4>
      ${staffHtml}
    </div>

    <div style="background:#FFFFFF;border:1px solid #DCE4EC;border-radius:8px;padding:12px 14px;margin-bottom:12px;">
      <h4 style="font-size:13px;font-weight:700;margin-bottom:4px;color:#1E2C38;">2. Demografi Pasien Rawat Inap (fact_patient_stay)</h4>
      ${ptHtml}
    </div>

    <div style="display:flex;justify-content:flex-end;gap:8px;">
      <button type="button" class="bi-pill-btn active" id="modal-apply-filter-btn">
        Terapkan Filter: ${SERVICE_LABELS[service] || service} & Minggu ${week}
      </button>
    </div>
  `;

  document.getElementById('modal-apply-filter-btn').addEventListener('click', () => {
    state.service = service;
    state.weekRange = [+week, +week];
    d3.select('#filter-service').property('value', service);
    modal.classList.remove('open');
    renderAll();
  });

  modal.classList.add('open');
}

/* ==========================================================================
   Data Initialization & Controls
   ========================================================================== */
async function initData() {
  injectInteractiveUI();

  if (window.EMBEDDED_BI_DATA && Array.isArray(window.EMBEDDED_BI_DATA.serviceWeek)) {
    RAW_DATA = window.EMBEDDED_BI_DATA;
    d3.select('#data-source-badge').text('Sumber: data.js (52 Minggu)');
  }

  populateMonthDropdown();
  bindControls();
  renderAll();

  if (window.location.protocol.startsWith('http')) {
    try {
      const [sw, st, pt, dd] = await Promise.all([
        d3.csv('data/fact_service_week.csv', d3.autoType),
        d3.csv('data/fact_staff_weekly_agg.csv', d3.autoType),
        d3.csv('data/fact_patient_stay.csv', d3.autoType),
        d3.csv('data/dim_date.csv', d3.autoType)
      ]);
      if (sw && sw.length > 0 && st && st.length > 0 && pt && pt.length > 0) {
        const rolled = d3.rollups(
          pt,
          v => ({
            patient_count: v.length,
            sum_satisfaction: d3.sum(v, d => +d.satisfaction),
            avg_satisfaction: d3.mean(v, d => +d.satisfaction),
            sum_los: d3.sum(v, d => +d.length_of_stay),
            avg_los: d3.mean(v, d => +d.length_of_stay)
          }),
          d => +d.week,
          d => +d.month,
          d => d.month_name,
          d => d.quarter,
          d => d.service,
          d => String(d.age_group)
        );
        const ptSummary = [];
        for (const [week, m1] of rolled) {
          for (const [month, m2] of m1) {
            for (const [month_name, m3] of m2) {
              for (const [quarter, m4] of m3) {
                for (const [service, m5] of m4) {
                  for (const [age_group, agg] of m5) {
                    ptSummary.push({ week, month, month_name, quarter, service, age_group, ...agg });
                  }
                }
              }
            }
          }
        }
        RAW_DATA = { serviceWeek: sw, staffWeekly: st, patientSummary: ptSummary, dimDate: dd };
        d3.select('#data-source-badge').text('Sumber: Folder data/*.csv (Live)');
        renderAll();
      }
    } catch (err) {
      // Tetap gunakan window.EMBEDDED_BI_DATA
    }
  }
}

function populateMonthDropdown() {
  const sel = d3.select('#filter-month');
  sel.selectAll('option:not([value="ALL"])').remove();

  const months = Array.from(
    d3.rollup(RAW_DATA.dimDate || [], v => v[0].month_name, d => +d.month)
  ).sort((a, b) => a[0] - b[0]);

  months.forEach(([mNum, mName]) => {
    sel.append('option').attr('value', mNum).text(`${mNum} - ${mName}`);
  });
}

function switchTab(targetTab) {
  state.activeTab = targetTab;
  d3.selectAll('.tab-btn').classed('active', false).attr('aria-selected', 'false');
  d3.select(`.tab-btn[data-tab="${targetTab}"]`).classed('active', true).attr('aria-selected', 'true');

  d3.selectAll('.tab-panel').classed('active', false);
  d3.select(`#tab-${targetTab}`).classed('active', true);

  requestAnimationFrame(() => renderActiveTabCharts());
}

function bindControls() {
  d3.select('#filter-service').on('change', function () {
    state.service = this.value;
    renderAll();
  });

  d3.select('#filter-quarter').on('change', function () {
    state.quarter = this.value;
    state.month = 'ALL';
    d3.select('#filter-month').property('value', 'ALL');
    renderAll();
  });

  d3.select('#filter-month').on('change', function () {
    state.month = this.value;
    if (this.value !== 'ALL') {
      state.quarter = 'ALL';
      d3.select('#filter-quarter').property('value', 'ALL');
    }
    renderAll();
  });

  d3.select('#filter-event').on('change', function () {
    state.event = this.value;
    renderAll();
  });

  d3.select('#filter-age').on('change', function () {
    state.ageGroup = this.value;
    renderAll();
  });

  d3.select('#btn-reset').on('click', () => {
    state.service = 'ALL';
    state.quarter = 'ALL';
    state.month = 'ALL';
    state.event = 'ALL';
    state.ageGroup = 'ALL';
    state.staffRole = 'ALL';
    state.weekRange = [1, 52];
    state.hiddenSeries.clear();
    state.tableSearch = '';

    d3.select('#filter-service').property('value', 'ALL');
    d3.select('#filter-quarter').property('value', 'ALL');
    d3.select('#filter-month').property('value', 'ALL');
    d3.select('#filter-event').property('value', 'ALL');
    d3.select('#filter-age').property('value', 'ALL');
    const searchEl = document.getElementById('table-search-input');
    if (searchEl) searchEl.value = '';
    renderAll();
  });

  d3.selectAll('.tab-btn').on('click', function () {
    switchTab(d3.select(this).attr('data-tab'));
  });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderActiveTabCharts(), 180);
  });
}

function getFilteredData(ignoreWeekBrush = false) {
  const [wMin, wMax] = state.weekRange;

  const sw = (RAW_DATA.serviceWeek || []).filter(d => {
    if (state.service !== 'ALL' && d.service !== state.service) return false;
    if (state.quarter !== 'ALL' && d.quarter !== state.quarter) return false;
    if (state.month !== 'ALL' && +d.month !== +state.month) return false;
    if (state.event !== 'ALL' && d.event !== state.event) return false;
    if (!ignoreWeekBrush && (+d.week < wMin || +d.week > wMax)) return false;
    return true;
  });

  const validWeekService = new Set(sw.map(d => `${d.week}__${d.service}`));

  const st = (RAW_DATA.staffWeekly || []).filter(d => {
    if (state.service !== 'ALL' && d.service !== state.service) return false;
    if (state.quarter !== 'ALL' && d.quarter !== state.quarter) return false;
    if (state.month !== 'ALL' && +d.month !== +state.month) return false;
    if (!ignoreWeekBrush && (+d.week < wMin || +d.week > wMax)) return false;
    if (state.event !== 'ALL' && !validWeekService.has(`${d.week}__${d.service}`)) return false;
    return true;
  });

  const pt = (RAW_DATA.patientSummary || []).filter(d => {
    if (state.service !== 'ALL' && d.service !== state.service) return false;
    if (state.quarter !== 'ALL' && d.quarter !== state.quarter) return false;
    if (state.month !== 'ALL' && +d.month !== +state.month) return false;
    if (state.ageGroup !== 'ALL' && String(d.age_group) !== state.ageGroup) return false;
    if (!ignoreWeekBrush && (+d.week < wMin || +d.week > wMax)) return false;
    if (state.event !== 'ALL' && !validWeekService.has(`${d.week}__${d.service}`)) return false;
    return true;
  });

  return { sw, st, pt };
}

function updateFilterStatus() {
  const parts = [];
  if (state.service !== 'ALL') parts.push(SERVICE_LABELS[state.service] || state.service);
  if (state.quarter !== 'ALL') parts.push(state.quarter);
  if (state.month !== 'ALL') parts.push(`Bulan ${state.month}`);
  if (state.event !== 'ALL') parts.push(`Event: ${EVENT_LABELS[state.event] || state.event}`);
  if (state.ageGroup !== 'ALL') parts.push(`Usia: ${state.ageGroup}`);
  const [wMin, wMax] = state.weekRange;
  if (wMin > 1 || wMax < 52) parts.push(`W${wMin}–W${wMax}`);

  d3.select('#brush-range-display').text(`Minggu ${wMin} – ${wMax}`);
  d3.select('#active-filter-badge').text(
    parts.length ? `Filter Aktif: ${parts.join(' • ')}` : 'Filter: Semua Data (52 Minggu)'
  );
}

/* ==========================================================================
   Interactive KPI Cards
   ========================================================================== */
function renderKPICards() {
  const { sw, st, pt } = getFilteredData(false);

  const totReq = d3.sum(sw, d => +d.patients_request);
  const totAdm = d3.sum(sw, d => +d.patients_admitted);
  const totRef = d3.sum(sw, d => +d.patients_refused);
  const totBeds = d3.sum(sw, d => +d.available_beds);

  const kpi1 = totReq > 0 ? (totAdm / totReq) * 100 : 0;
  const kpi2 = totReq > 0 ? (totRef / totReq) * 100 : 0;

  const totPatients = d3.sum(pt, d => +d.patient_count);
  const kpi3 = totPatients > 0 ? d3.sum(pt, d => +d.sum_satisfaction) / totPatients : 0;

  const totSched = d3.sum(st, d => +d.scheduled);
  const totPres = d3.sum(st, d => +d.present);
  const kpi4 = totSched > 0 ? (totPres / totSched) * 100 : 0;

  const kpi5 = sw.length > 0 ? d3.mean(sw, d => +d.staff_morale) : 0;
  const kpi6 = totBeds > 0 ? totReq / totBeds : 0;

  const cardsData = [
    {
      title: '1. Admission Fulfillment Rate',
      tag: 'KPI Hasil',
      value: `${kpi1.toFixed(2)}%`,
      delta: `${(kpi1 - KPI_TARGETS.fulfillmentRate.target >= 0 ? '+' : '')}${(kpi1 - KPI_TARGETS.fulfillmentRate.target).toFixed(2)}% vs target`,
      targetText: `Target: ${KPI_TARGETS.fulfillmentRate.label}`,
      met: kpi1 >= KPI_TARGETS.fulfillmentRate.target,
      targetTab: 'executive',
      detail: `Total Diterima: <b>${totAdm.toLocaleString()}</b> dari <b>${totReq.toLocaleString()}</b> permintaan.`
    },
    {
      title: '2. Patient Refusal Rate',
      tag: 'KPI Hasil',
      value: `${kpi2.toFixed(2)}%`,
      delta: `${(kpi2 - KPI_TARGETS.refusalRate.target >= 0 ? '+' : '')}${(kpi2 - KPI_TARGETS.refusalRate.target).toFixed(2)}% vs target`,
      targetText: `Target: ${KPI_TARGETS.refusalRate.label}`,
      met: kpi2 <= KPI_TARGETS.refusalRate.target,
      targetTab: 'executive',
      detail: `Total Ditolak: <b>${totRef.toLocaleString()}</b> pasien (${sw.length} unit-minggu).`
    },
    {
      title: '3. Avg Patient Satisfaction',
      tag: 'KPI Hasil',
      value: kpi3.toFixed(2),
      delta: `${(kpi3 - KPI_TARGETS.satisfaction.target >= 0 ? '+' : '')}${(kpi3 - KPI_TARGETS.satisfaction.target).toFixed(2)} poin vs target`,
      targetText: `Target: ${KPI_TARGETS.satisfaction.label}`,
      met: kpi3 >= KPI_TARGETS.satisfaction.target,
      targetTab: 'analytical',
      detail: `Dihitung dari <b>${totPatients.toLocaleString()}</b> sampel pasien rawat inap.`
    },
    {
      title: '4. Staff Attendance Rate',
      tag: 'KPI Pendorong',
      value: `${kpi4.toFixed(2)}%`,
      delta: `${(kpi4 - KPI_TARGETS.attendanceRate.target >= 0 ? '+' : '')}${(kpi4 - KPI_TARGETS.attendanceRate.target).toFixed(2)}% vs target`,
      targetText: `Target: ${KPI_TARGETS.attendanceRate.label}`,
      met: kpi4 >= KPI_TARGETS.attendanceRate.target,
      targetTab: 'diagnostic',
      detail: `Kehadiran: <b>${totPres.toLocaleString()}</b> dari <b>${totSched.toLocaleString()}</b> jadwal shift.`
    },
    {
      title: '5. Average Staff Morale',
      tag: 'KPI Pendorong',
      value: kpi5.toFixed(2),
      delta: `${(kpi5 - KPI_TARGETS.staffMorale.target >= 0 ? '+' : '')}${(kpi5 - KPI_TARGETS.staffMorale.target).toFixed(2)} poin vs target`,
      targetText: `Target: ${KPI_TARGETS.staffMorale.label}`,
      met: kpi5 >= KPI_TARGETS.staffMorale.target,
      targetTab: 'diagnostic',
      detail: `Rata-rata skor moral staf lintas <b>${sw.length}</b> observasi unit-minggu.`
    },
    {
      title: '6. Demand-to-Bed Ratio',
      tag: 'Kapasitas',
      value: `${kpi6.toFixed(2)}x`,
      delta: `${(kpi6 - KPI_TARGETS.demandBedRatio.target >= 0 ? '+' : '')}${(kpi6 - KPI_TARGETS.demandBedRatio.target).toFixed(2)}x vs target`,
      targetText: `Target: ${KPI_TARGETS.demandBedRatio.label}`,
      met: kpi6 <= KPI_TARGETS.demandBedRatio.target,
      targetTab: 'analytical',
      detail: `Permintaan <b>${totReq.toLocaleString()}</b> vs Kapasitas <b>${totBeds.toLocaleString()}</b> tempat tidur.`
    }
  ];

  const container = d3.select('#kpi-cards');
  container.html('');

  cardsData.forEach(c => {
    const card = container
      .append('div')
      .attr('class', `kpi-card ${c.met ? 'status-good' : 'status-warn'}`)
      .on('click', () => switchTab(c.targetTab))
      .on('mouseover', event => {
        showTooltip(event, `
          <strong>${c.title}</strong><br/>
          Nilai Aktual: <b>${c.value}</b> (${c.delta})<br/>
          ${c.detail}<br/>
          <em>Klik kartu untuk buka tab analisis terkait</em>
        `);
      })
      .on('mousemove', moveTooltip)
      .on('mouseout', hideTooltip);

    card.html(`
      <div class="kpi-top">
        <span class="kpi-title">${c.title}</span>
        <span class="kpi-tag">${c.tag}</span>
      </div>
      <div class="kpi-value">${c.value}</div>
      <div class="kpi-subhint">${c.delta}</div>
      <div class="kpi-footer">
        <span>${c.targetText}</span>
        <span class="${c.met ? 'badge-ok' : 'badge-alert'}">
          ${c.met ? '✓ Tercapai' : '▲ Evaluasi'}
        </span>
      </div>
    `);
  });
}

function renderAll() {
  updateFilterStatus();
  renderKPICards();
  renderActiveTabCharts();
}

function renderActiveTabCharts() {
  if (state.activeTab === 'executive') {
    renderWeeklyTrendChart();
    renderServicePieChart();
    renderServiceRatesChart();
    renderCapacityBulletChart();
  } else if (state.activeTab === 'analytical') {
    renderMonthlyDeficitChart();
    renderAgePieChart();
    renderPatientAgeChart();
    renderQuadrantChart();
  } else if (state.activeTab === 'diagnostic') {
    renderStaffHeatmap();
    renderEventImpactChart();
    renderDiagnosticTable();
  }
}

function showEmptyMessage(container, msg = 'Tidak ada data untuk kombinasi filter saat ini.') {
  container.html(`<div class="empty-state">${msg}</div>`);
}

/* ==========================================================================
   TAB 1 — VISUAL 1: Multi-Line Weekly Trend + Metric Switcher + Crosshair + Brush
   ========================================================================== */
function renderWeeklyTrendChart() {
  const container = d3.select('#chart-weekly-trend');
  container.html('');

  const modeCfg = TREND_MODES[state.trendMode] || TREND_MODES.volume;

  // Update interactive clickable legend inside card header
  const card = container.node()?.closest('.card');
  if (card) {
    const legendBox = d3.select(card).select('.legend-inline');
    if (!legendBox.empty()) {
      legendBox.html('');
      modeCfg.series.forEach(s => {
        const isMuted = state.hiddenSeries.has(s.key);
        legendBox
          .append('span')
          .attr('class', `legend-toggle-item ${isMuted ? 'muted' : ''}`)
          .attr('title', 'Klik untuk sembunyikan/tampilkan garis')
          .html(`<i class="dot" style="background:${s.color}"></i>${s.label}`)
          .on('click', () => {
            if (state.hiddenSeries.has(s.key)) state.hiddenSeries.delete(s.key);
            else if (modeCfg.series.length - state.hiddenSeries.size > 1) state.hiddenSeries.add(s.key);
            renderWeeklyTrendChart();
          });
      });
    }
  }

  const { sw } = getFilteredData(true);
  const weekly = Array.from(
    d3.rollup(
      sw,
      v => {
        const req = d3.sum(v, d => +d.patients_request);
        const adm = d3.sum(v, d => +d.patients_admitted);
        const ref = d3.sum(v, d => +d.patients_refused);
        const beds = d3.sum(v, d => +d.available_beds);
        const rawEvents = Array.from(new Set(v.map(d => d.event).filter(e => e !== 'none')));
        return {
          request: req,
          admitted: adm,
          refused: ref,
          fulfillmentRate: req > 0 ? (adm / req) * 100 : 0,
          refusalRate: req > 0 ? (ref / req) * 100 : 0,
          satisfaction: d3.mean(v, d => +d.patient_satisfaction) || 0,
          morale: d3.mean(v, d => +d.staff_morale) || 0,
          demandRatio: beds > 0 ? req / beds : 0,
          rawEvents,
          events: rawEvents.map(e => EVENT_LABELS[e] || e).join(', ') || 'Normal'
        };
      },
      d => +d.week
    ),
    ([week, vals]) => ({ week, ...vals })
  ).sort((a, b) => a.week - b.week);

  if (!weekly.length) return showEmptyMessage(container);

  const visibleSeries = modeCfg.series.filter(s => !state.hiddenSeries.has(s.key));
  const rawWidth = getContainerWidth(container, 620);
  const margin = { top: 22, right: 22, bottom: 34, left: 48 };
  const width = Math.max(260, rawWidth - margin.left - margin.right);
  const height = 285 - margin.top - margin.bottom;

  const svg = container
    .append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([1, 52]).range([0, width]);
  let yDomain = modeCfg.yDomain;
  if (!yDomain) {
    const maxVal = d3.max(weekly, d => d3.max(visibleSeries, s => d[s.key])) || 100;
    yDomain = [0, maxVal * 1.12];
  }
  const y = d3.scaleLinear().domain(yDomain).nice().range([height, 0]);

  svg.append('g').attr('class', 'grid-line').call(d3.axisLeft(y).ticks(5).tickSize(-width).tickFormat(''));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).ticks(13).tickFormat(d => `W${d}`));
  svg.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(5).tickFormat(modeCfg.yFormat));

  // Optional Event Marker Bands at top of chart
  if (state.showEventMarkers) {
    const eventWeeks = weekly.filter(d => d.rawEvents.length > 0);
    svg.selectAll('.evt-marker')
      .data(eventWeeks)
      .enter()
      .append('circle')
      .attr('cx', d => x(d.week))
      .attr('cy', -9)
      .attr('r', 3.6)
      .attr('fill', d => PALETTE.events[d.rawEvents[0]] || PALETTE.gold)
      .style('cursor', 'pointer')
      .on('click', (event, d) => {
        const ev = d.rawEvents[0];
        state.event = state.event === ev ? 'ALL' : ev;
        d3.select('#filter-event').property('value', state.event);
        renderAll();
      })
      .on('mouseover', (event, d) => {
        showTooltip(event, `<strong>Minggu ke-${d.week}</strong><br/>Event: <b>${d.events}</b><br/><em>Klik titik untuk filter event ini</em>`);
      })
      .on('mousemove', moveTooltip)
      .on('mouseout', hideTooltip);
  }

  if (modeCfg.targetLine !== undefined) {
    const ty = y(modeCfg.targetLine);
    svg.append('line').attr('x1', 0).attr('x2', width).attr('y1', ty).attr('y2', ty)
      .attr('stroke', PALETTE.gold).attr('stroke-width', 1.8).attr('stroke-dasharray', '4,4');
  }

  visibleSeries.forEach(s => {
    const line = d3.line()
      .x(d => x(d.week))
      .y(d => y(d[s.key]))
      .curve(d3.curveMonotoneX);

    const path = svg.append('path')
      .datum(weekly)
      .attr('fill', 'none')
      .attr('stroke', s.color)
      .attr('stroke-width', 2.4)
      .attr('d', line);

    const totalLen = path.node()?.getTotalLength() || 0;
    if (totalLen > 0) {
      path
        .attr('stroke-dasharray', `${totalLen} ${totalLen}`)
        .attr('stroke-dashoffset', totalLen)
        .transition()
        .duration(450)
        .ease(d3.easeCubicOut)
        .attr('stroke-dashoffset', 0)
        .on('end', () => path.attr('stroke-dasharray', null));
    }
  });

  // Vertical Crosshair Guide & Hover Dots
  const focusLine = svg.append('line')
    .attr('y1', 0).attr('y2', height)
    .attr('stroke', '#334656').attr('stroke-width', 1.2).attr('stroke-dasharray', '3,3')
    .style('opacity', 0).style('pointer-events', 'none');

  const focusDots = svg.selectAll('.focus-dot')
    .data(visibleSeries)
    .enter()
    .append('circle')
    .attr('r', 4.8)
    .attr('fill', d => d.color)
    .attr('stroke', '#FFFFFF')
    .attr('stroke-width', 1.8)
    .style('opacity', 0)
    .style('pointer-events', 'none');

  const bisectWeek = d3.bisector(d => d.week).left;

  const brush = d3.brushX()
    .extent([[0, 0], [width, height]])
    .on('end', event => {
      if (!event.sourceEvent) return;
      if (!event.selection) {
        state.weekRange = [1, 52];
      } else {
        const [x0, x1] = event.selection.map(x.invert);
        const w0 = Math.max(1, Math.round(x0));
        const w1 = Math.min(52, Math.max(w0, Math.round(x1)));
        state.weekRange = [w0, w1];
      }
      updateFilterStatus();
      renderKPICards();
      renderServicePieChart();
      renderServiceRatesChart();
      renderCapacityBulletChart();
    });

  const brushG = svg.append('g').attr('class', 'brush').call(brush);
  if (state.weekRange[0] > 1 || state.weekRange[1] < 52) {
    brushG.call(brush.move, [x(state.weekRange[0]), x(state.weekRange[1])]);
  }

  // Smooth interactive crosshair tracking over the brush overlay
  brushG.select('.overlay')
    .on('mousemove', function (event) {
      const [mx] = d3.pointer(event, this);
      const wFloat = x.invert(mx);
      const idx = Math.min(weekly.length - 1, Math.max(0, bisectWeek(weekly, wFloat)));
      const d = weekly[idx];
      if (!d) return;

      const cx = x(d.week);
      focusLine.attr('x1', cx).attr('x2', cx).style('opacity', 0.85);
      focusDots
        .attr('cx', cx)
        .attr('cy', s => y(d[s.key]))
        .style('opacity', 1);

      const rowsHtml = visibleSeries.map(s => {
        const val = modeCfg.unit === 'pasien'
          ? d[s.key].toLocaleString()
          : `${d[s.key].toFixed(2)}${modeCfg.unit === '%' ? '%' : modeCfg.unit === 'x' ? 'x' : ''}`;
        return `<span style="color:${s.color};">●</span> ${s.label}: <b>${val}</b>`;
      }).join('<br/>');

      showTooltip(event, `
        <strong>Minggu ke-${d.week}</strong> (${d.events})<br/>
        ${rowsHtml}<br/>
        <em>Seret area grafik untuk zoom rentang minggu</em>
      `);
    })
    .on('mouseout', () => {
      focusLine.style('opacity', 0);
      focusDots.style('opacity', 0);
      hideTooltip();
    });
}

/* ==========================================================================
   TAB 1 — VISUAL 2: Donut / Pie Chart — Proporsi Permintaan per Unit Layanan
   ========================================================================== */
function renderServicePieChart() {
  const container = d3.select('#chart-service-pie');
  container.html('');

  const [wMin, wMax] = state.weekRange;
  const sw = (RAW_DATA.serviceWeek || []).filter(d => {
    if (state.quarter !== 'ALL' && d.quarter !== state.quarter) return false;
    if (state.month !== 'ALL' && +d.month !== +state.month) return false;
    if (state.event !== 'ALL' && d.event !== state.event) return false;
    if (+d.week < wMin || +d.week > wMax) return false;
    return true;
  });

  const data = Array.from(
    d3.rollup(sw, v => d3.sum(v, d => +d.patients_request), d => d.service),
    ([service, total]) => ({ service, total })
  ).sort((a, b) => b.total - a.total);

  const grandTotal = d3.sum(data, d => d.total);
  if (!grandTotal) return showEmptyMessage(container);

  const rawWidth = getContainerWidth(container, 420);
  const height = 295;
  const radius = Math.min(rawWidth * 0.36, height * 0.42, 105);

  const svg = container.append('svg').attr('width', rawWidth).attr('height', height);
  const centerX = Math.max(radius + 20, rawWidth * 0.34);
  const centerY = height / 2;
  const g = svg.append('g').attr('transform', `translate(${centerX},${centerY})`);

  const pie = d3.pie().value(d => d.total).sort(null);
  const arc = d3.arc().innerRadius(radius * 0.54).outerRadius(radius);
  const arcHover = d3.arc().innerRadius(radius * 0.54).outerRadius(radius + 7);

  g.selectAll('.pie-slice')
    .data(pie(data))
    .enter()
    .append('path')
    .attr('class', 'clickable-bar')
    .attr('d', arc)
    .attr('fill', d => PALETTE.services[d.data.service] || PALETTE.blue)
    .attr('stroke', '#F4F7F9')
    .attr('stroke-width', 2)
    .style('opacity', d => (state.service === 'ALL' || state.service === d.data.service ? 1 : 0.32))
    .on('click', (event, d) => {
      state.service = state.service === d.data.service ? 'ALL' : d.data.service;
      d3.select('#filter-service').property('value', state.service);
      renderAll();
    })
    .on('mouseover', function (event, d) {
      d3.select(this).transition().duration(120).attr('d', arcHover);
      const pct = ((d.data.total / grandTotal) * 100).toFixed(1);
      showTooltip(event, `
        <strong>${SERVICE_LABELS[d.data.service] || d.data.service}</strong><br/>
        Total Permintaan: <b>${d.data.total.toLocaleString()}</b> pasien<br/>
        Pangsa: <b>${pct}%</b> dari seluruh permintaan<br/>
        <em>Klik potongan pie untuk cross-filter</em>
      `);
    })
    .on('mousemove', moveTooltip)
    .on('mouseout', function () {
      d3.select(this).transition().duration(120).attr('d', arc);
      hideTooltip();
    });

  g.selectAll('.pie-pct')
    .data(pie(data))
    .enter()
    .append('text')
    .attr('transform', d => `translate(${arc.centroid(d)})`)
    .attr('text-anchor', 'middle')
    .attr('dy', '0.35em')
    .style('fill', '#FFFFFF')
    .style('font-weight', '700')
    .style('font-size', '11px')
    .style('pointer-events', 'none')
    .text(d => {
      const pct = (d.data.total / grandTotal) * 100;
      return pct >= 7 ? `${pct.toFixed(0)}%` : '';
    });

  g.append('text').attr('text-anchor', 'middle').attr('y', -4)
    .style('font-size', '18px').style('font-weight', '700').style('fill', '#1E2C38')
    .text(grandTotal.toLocaleString());

  g.append('text').attr('text-anchor', 'middle').attr('y', 14)
    .style('font-size', '10.5px').style('fill', '#526577')
    .text('Total Permintaan');

  const legendX = centerX + radius + 22;
  const legend = svg.append('g').attr('transform', `translate(${legendX}, ${centerY - (data.length * 24) / 2})`);

  data.forEach((d, i) => {
    const pct = ((d.total / grandTotal) * 100).toFixed(1);
    const row = legend.append('g')
      .attr('transform', `translate(0, ${i * 26})`)
      .style('cursor', 'pointer')
      .on('click', () => {
        state.service = state.service === d.service ? 'ALL' : d.service;
        d3.select('#filter-service').property('value', state.service);
        renderAll();
      });

    row.append('rect').attr('width', 11).attr('height', 11).attr('rx', 3)
      .attr('fill', PALETTE.services[d.service] || PALETTE.blue);

    row.append('text').attr('x', 17).attr('y', 10)
      .style('font-size', '11.5px')
      .style('font-weight', state.service === d.service ? '700' : '500')
      .style('fill', '#1E2C38')
      .text(`${SERVICE_LABELS[d.service] || d.service} (${pct}%)`);
  });
}

/* ==========================================================================
   TAB 1 — VISUAL 3: Grouped Bar — Fulfillment vs Refusal Rate per Service
   ========================================================================== */
function renderServiceRatesChart() {
  const container = d3.select('#chart-service-rates');
  container.html('');

  const [wMin, wMax] = state.weekRange;
  const sw = (RAW_DATA.serviceWeek || []).filter(d => {
    if (state.quarter !== 'ALL' && d.quarter !== state.quarter) return false;
    if (state.month !== 'ALL' && +d.month !== +state.month) return false;
    if (state.event !== 'ALL' && d.event !== state.event) return false;
    if (+d.week < wMin || +d.week > wMax) return false;
    return true;
  });

  const grouped = Array.from(
    d3.rollup(
      sw,
      v => {
        const req = d3.sum(v, d => +d.patients_request);
        const adm = d3.sum(v, d => +d.patients_admitted);
        const ref = d3.sum(v, d => +d.patients_refused);
        return {
          fulfillment: req > 0 ? (adm / req) * 100 : 0,
          refusal: req > 0 ? (ref / req) * 100 : 0,
          req, adm, ref
        };
      },
      d => d.service
    ),
    ([service, vals]) => ({ service, ...vals })
  ).sort((a, b) => a.fulfillment - b.fulfillment);

  if (!grouped.length) return showEmptyMessage(container);

  const rawWidth = getContainerWidth(container, 520);
  const margin = { top: 20, right: 18, bottom: 38, left: 44 };
  const width = Math.max(260, rawWidth - margin.left - margin.right);
  const height = 295 - margin.top - margin.bottom;

  const svg = container
    .append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  const x0 = d3.scaleBand().domain(grouped.map(d => d.service)).range([0, width]).paddingInner(0.24);
  const x1 = d3.scaleBand().domain(['fulfillment', 'refusal']).range([0, x0.bandwidth()]).padding(0.08);
  const y = d3.scaleLinear().domain([0, 100]).range([height, 0]);

  svg.append('g').attr('class', 'grid-line').call(d3.axisLeft(y).ticks(5).tickSize(-width).tickFormat(''));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x0).tickFormat(d => SERVICE_LABELS[d] || d));
  svg.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(5).tickFormat(d => `${d}%`));

  const groups = svg.selectAll('.svc-grp')
    .data(grouped)
    .enter()
    .append('g')
    .attr('transform', d => `translate(${x0(d.service)},0)`)
    .style('opacity', d => (state.service === 'ALL' || state.service === d.service ? 1 : 0.32));

  ['fulfillment', 'refusal'].forEach(metric => {
    groups.append('rect')
      .attr('class', 'clickable-bar')
      .attr('x', x1(metric))
      .attr('width', x1.bandwidth())
      .attr('rx', 3)
      .attr('fill', metric === 'fulfillment' ? PALETTE.teal : PALETTE.coral)
      .attr('y', height)
      .attr('height', 0)
      .on('click', (event, d) => {
        state.service = state.service === d.service ? 'ALL' : d.service;
        d3.select('#filter-service').property('value', state.service);
        renderAll();
      })
      .on('mouseover', (event, d) => {
        showTooltip(event, `
          <strong>${SERVICE_LABELS[d.service]}</strong> (Klik untuk filter)<br/>
          Fulfillment Rate: <b>${d.fulfillment.toFixed(2)}%</b> (${d.adm}/${d.req})<br/>
          Refusal Rate: <b>${d.refusal.toFixed(2)}%</b> (${d.ref}/${d.req})
        `);
      })
      .on('mousemove', moveTooltip)
      .on('mouseout', hideTooltip)
      .transition()
      .duration(420)
      .attr('y', d => y(d[metric]))
      .attr('height', d => height - y(d[metric]));
  });

  svg.append('line')
    .attr('x1', 0).attr('x2', width)
    .attr('y1', y(KPI_TARGETS.fulfillmentRate.target)).attr('y2', y(KPI_TARGETS.fulfillmentRate.target))
    .attr('stroke', PALETTE.gold).attr('stroke-width', 2).attr('stroke-dasharray', '5,4');

  svg.append('text')
    .attr('x', width - 4).attr('y', y(KPI_TARGETS.fulfillmentRate.target) - 5)
    .attr('text-anchor', 'end').style('fill', PALETTE.gold).style('font-weight', '700')
    .text('Target Fulfillment ≥ 51,28%');
}

/* ==========================================================================
   TAB 1 — VISUAL 4: Horizontal Bullet Bar — Demand-to-Bed Ratio (Interactive)
   ========================================================================== */
function renderCapacityBulletChart() {
  const container = d3.select('#chart-capacity-bullet');
  container.html('');

  const [wMin, wMax] = state.weekRange;
  const sw = (RAW_DATA.serviceWeek || []).filter(d => {
    if (state.quarter !== 'ALL' && d.quarter !== state.quarter) return false;
    if (state.month !== 'ALL' && +d.month !== +state.month) return false;
    if (state.event !== 'ALL' && d.event !== state.event) return false;
    if (+d.week < wMin || +d.week > wMax) return false;
    return true;
  });

  const grouped = Array.from(
    d3.rollup(
      sw,
      v => {
        const req = d3.sum(v, d => +d.patients_request);
        const beds = d3.sum(v, d => +d.available_beds);
        return { req, beds, ratio: beds > 0 ? req / beds : 0 };
      },
      d => d.service
    ),
    ([service, vals]) => ({ service, ...vals })
  ).sort((a, b) => b.ratio - a.ratio);

  if (!grouped.length) return showEmptyMessage(container);

  const rawWidth = getContainerWidth(container, 520);
  const margin = { top: 20, right: 54, bottom: 32, left: 125 };
  const width = Math.max(220, rawWidth - margin.left - margin.right);
  const height = 295 - margin.top - margin.bottom;

  const svg = container
    .append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  const maxRatio = Math.max(2.5, d3.max(grouped, d => d.ratio) || 5.5);
  const x = d3.scaleLinear().domain([0, maxRatio * 1.12]).range([0, width]);
  const y = d3.scaleBand().domain(grouped.map(d => d.service)).range([0, height]).padding(0.32);

  svg.append('g').attr('class', 'grid-line').call(d3.axisBottom(x).ticks(6).tickSize(height).tickFormat(''));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).ticks(6).tickFormat(d => `${d}x`));
  svg.append('g').attr('class', 'axis').call(d3.axisLeft(y).tickFormat(d => SERVICE_LABELS[d] || d));

  svg.selectAll('.track')
    .data(grouped)
    .enter()
    .append('rect')
    .attr('x', 0).attr('y', d => y(d.service))
    .attr('width', width).attr('height', y.bandwidth())
    .attr('rx', 4).attr('fill', '#E2E9EF');

  svg.selectAll('.ratio-bar')
    .data(grouped)
    .enter()
    .append('rect')
    .attr('class', 'clickable-bar')
    .attr('x', 0).attr('y', d => y(d.service))
    .attr('height', y.bandwidth())
    .attr('rx', 4)
    .attr('fill', d => (d.ratio <= KPI_TARGETS.demandBedRatio.target ? PALETTE.teal : PALETTE.coral))
    .style('opacity', d => (state.service === 'ALL' || state.service === d.service ? 1 : 0.35))
    .attr('width', 0)
    .on('click', (event, d) => {
      state.service = state.service === d.service ? 'ALL' : d.service;
      d3.select('#filter-service').property('value', state.service);
      renderAll();
    })
    .on('mouseover', (event, d) => {
      showTooltip(event, `
        <strong>${SERVICE_LABELS[d.service]}</strong> (Klik untuk cross-filter)<br/>
        Demand-to-Bed Ratio: <b>${d.ratio.toFixed(2)}x</b><br/>
        Total Permintaan: <b>${d.req.toLocaleString()}</b><br/>
        Tempat Tidur Tersedia: <b>${d.beds.toLocaleString()}</b>
      `);
    })
    .on('mousemove', moveTooltip)
    .on('mouseout', hideTooltip)
    .transition()
    .duration(420)
    .attr('width', d => x(d.ratio));

  svg.selectAll('.ratio-lbl')
    .data(grouped)
    .enter()
    .append('text')
    .attr('x', d => x(d.ratio) + 6)
    .attr('y', d => y(d.service) + y.bandwidth() / 2 + 4)
    .style('font-weight', '700')
    .style('fill', '#1E2C38')
    .text(d => `${d.ratio.toFixed(2)}x`);

  const tx = x(KPI_TARGETS.demandBedRatio.target);
  svg.append('line')
    .attr('x1', tx).attr('x2', tx).attr('y1', -4).attr('y2', height + 4)
    .attr('stroke', PALETTE.gold).attr('stroke-width', 2.4).attr('stroke-dasharray', '4,3');

  svg.append('text')
    .attr('x', tx + 5).attr('y', 10)
    .style('fill', PALETTE.gold).style('font-weight', '700')
    .text('Target ≤ 1,83x');
}

/* ==========================================================================
   TAB 2 — VISUAL 5: Monthly Available Beds vs Refused Patients (Click-to-Filter)
   ========================================================================== */
function renderMonthlyDeficitChart() {
  const container = d3.select('#chart-monthly-deficit');
  container.html('');

  const [wMin, wMax] = state.weekRange;
  const sw = (RAW_DATA.serviceWeek || []).filter(d => {
    if (state.service !== 'ALL' && d.service !== state.service) return false;
    if (state.quarter !== 'ALL' && d.quarter !== state.quarter) return false;
    if (state.event !== 'ALL' && d.event !== state.event) return false;
    if (+d.week < wMin || +d.week > wMax) return false;
    return true;
  });

  const monthly = Array.from(
    d3.rollup(
      sw,
      v => ({
        monthName: v[0].month_name,
        beds: d3.sum(v, d => +d.available_beds),
        refused: d3.sum(v, d => +d.patients_refused)
      }),
      d => +d.month
    ),
    ([month, vals]) => ({ month, ...vals })
  ).sort((a, b) => a.month - b.month);

  if (!monthly.length) return showEmptyMessage(container);

  const rawWidth = getContainerWidth(container, 620);
  const margin = { top: 20, right: 18, bottom: 36, left: 48 };
  const width = Math.max(260, rawWidth - margin.left - margin.right);
  const height = 295 - margin.top - margin.bottom;

  const svg = container
    .append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  const x0 = d3.scaleBand().domain(monthly.map(d => d.monthName)).range([0, width]).padding(0.22);
  const x1 = d3.scaleBand().domain(['beds', 'refused']).range([0, x0.bandwidth()]).padding(0.08);
  const yMax = d3.max(monthly, d => Math.max(d.beds, d.refused)) || 1000;
  const y = d3.scaleLinear().domain([0, yMax * 1.12]).nice().range([height, 0]);

  svg.append('g').attr('class', 'grid-line').call(d3.axisLeft(y).ticks(5).tickSize(-width).tickFormat(''));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x0));
  svg.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(5));

  const grp = svg.selectAll('.m-grp')
    .data(monthly)
    .enter()
    .append('g')
    .attr('transform', d => `translate(${x0(d.monthName)},0)`)
    .style('opacity', d => (state.month === 'ALL' || +state.month === +d.month ? 1 : 0.32));

  ['beds', 'refused'].forEach(key => {
    grp.append('rect')
      .attr('class', 'clickable-bar')
      .attr('x', x1(key))
      .attr('width', x1.bandwidth())
      .attr('rx', 2)
      .attr('fill', key === 'beds' ? PALETTE.blue : PALETTE.coral)
      .attr('y', height)
      .attr('height', 0)
      .on('click', (event, d) => {
        const nextVal = +state.month === +d.month ? 'ALL' : String(d.month);
        state.month = nextVal;
        if (nextVal !== 'ALL') {
          state.quarter = 'ALL';
          d3.select('#filter-quarter').property('value', 'ALL');
        }
        d3.select('#filter-month').property('value', nextVal);
        renderAll();
      })
      .on('mouseover', (event, d) => {
        showTooltip(event, `
          <strong>Bulan ${d.monthName}</strong> (Klik batang untuk filter bulan)<br/>
          Tempat Tidur Tersedia: <b>${d.beds.toLocaleString()}</b><br/>
          Pasien Ditolak: <b>${d.refused.toLocaleString()}</b>
        `);
      })
      .on('mousemove', moveTooltip)
      .on('mouseout', hideTooltip)
      .transition()
      .duration(400)
      .attr('y', d => y(d[key]))
      .attr('height', d => height - y(d[key]));
  });
}

/* ==========================================================================
   TAB 2 — VISUAL 6: Pie Chart — Distribusi Pasien per Kelompok Usia (Clickable)
   ========================================================================== */
function renderAgePieChart() {
  const container = d3.select('#chart-age-pie');
  container.html('');

  const [wMin, wMax] = state.weekRange;
  const sw = (RAW_DATA.serviceWeek || []).filter(d => {
    if (state.service !== 'ALL' && d.service !== state.service) return false;
    if (state.quarter !== 'ALL' && d.quarter !== state.quarter) return false;
    if (state.month !== 'ALL' && +d.month !== +state.month) return false;
    if (state.event !== 'ALL' && d.event !== state.event) return false;
    if (+d.week < wMin || +d.week > wMax) return false;
    return true;
  });
  const validWS = new Set(sw.map(d => `${d.week}__${d.service}`));

  const pt = (RAW_DATA.patientSummary || []).filter(d => {
    if (state.service !== 'ALL' && d.service !== state.service) return false;
    if (state.quarter !== 'ALL' && d.quarter !== state.quarter) return false;
    if (state.month !== 'ALL' && +d.month !== +state.month) return false;
    if (+d.week < wMin || +d.week > wMax) return false;
    if (state.event !== 'ALL' && !validWS.has(`${d.week}__${d.service}`)) return false;
    return true;
  });

  const ageOrder = ['0-17', '18-39', '40-59', '60+'];
  const rolled = d3.rollup(
    pt,
    v => ({
      count: d3.sum(v, d => +d.patient_count),
      avgSat: d3.sum(v, d => +d.sum_satisfaction) / Math.max(1, d3.sum(v, d => +d.patient_count)),
      avgLos: d3.sum(v, d => +d.sum_los) / Math.max(1, d3.sum(v, d => +d.patient_count))
    }),
    d => String(d.age_group)
  );

  const data = ageOrder
    .filter(ag => rolled.has(ag) && rolled.get(ag).count > 0)
    .map(ag => ({ age_group: ag, ...rolled.get(ag) }));

  const grandTotal = d3.sum(data, d => d.count);
  if (!grandTotal) return showEmptyMessage(container);

  const rawWidth = getContainerWidth(container, 420);
  const height = 295;
  const radius = Math.min(rawWidth * 0.36, height * 0.42, 105);

  const svg = container.append('svg').attr('width', rawWidth).attr('height', height);
  const centerX = Math.max(radius + 20, rawWidth * 0.34);
  const centerY = height / 2;
  const g = svg.append('g').attr('transform', `translate(${centerX},${centerY})`);

  const pie = d3.pie().value(d => d.count).sort(null);
  const arc = d3.arc().innerRadius(0).outerRadius(radius);
  const arcHover = d3.arc().innerRadius(0).outerRadius(radius + 7);

  g.selectAll('.age-slice')
    .data(pie(data))
    .enter()
    .append('path')
    .attr('class', 'clickable-bar')
    .attr('d', arc)
    .attr('fill', d => PALETTE.ages[d.data.age_group] || PALETTE.blue)
    .attr('stroke', '#F4F7F9')
    .attr('stroke-width', 2)
    .style('opacity', d => (state.ageGroup === 'ALL' || state.ageGroup === d.data.age_group ? 1 : 0.32))
    .on('click', (event, d) => {
      state.ageGroup = state.ageGroup === d.data.age_group ? 'ALL' : d.data.age_group;
      d3.select('#filter-age').property('value', state.ageGroup);
      renderAll();
    })
    .on('mouseover', function (event, d) {
      d3.select(this).transition().duration(120).attr('d', arcHover);
      const pct = ((d.data.count / grandTotal) * 100).toFixed(1);
      showTooltip(event, `
        <strong>Kelompok Usia: ${d.data.age_group} Tahun</strong><br/>
        Jumlah Sampel Pasien: <b>${d.data.count}</b> orang (<b>${pct}%</b>)<br/>
        Rata-rata Kepuasan: <b>${d.data.avgSat.toFixed(2)}</b><br/>
        Rata-rata Lama Rawat (LOS): <b>${d.data.avgLos.toFixed(1)} hari</b><br/>
        <em>Klik potongan pie untuk filter kelompok usia</em>
      `);
    })
    .on('mousemove', moveTooltip)
    .on('mouseout', function () {
      d3.select(this).transition().duration(120).attr('d', arc);
      hideTooltip();
    });

  g.selectAll('.age-pct')
    .data(pie(data))
    .enter()
    .append('text')
    .attr('transform', d => `translate(${arc.centroid(d)})`)
    .attr('text-anchor', 'middle')
    .attr('dy', '0.35em')
    .style('fill', '#FFFFFF')
    .style('font-weight', '700')
    .style('font-size', '11px')
    .style('pointer-events', 'none')
    .text(d => `${((d.data.count / grandTotal) * 100).toFixed(0)}%`);

  const legendX = centerX + radius + 22;
  const legend = svg.append('g').attr('transform', `translate(${legendX}, ${centerY - (data.length * 24) / 2})`);

  data.forEach((d, i) => {
    const pct = ((d.count / grandTotal) * 100).toFixed(1);
    const row = legend.append('g')
      .attr('transform', `translate(0, ${i * 26})`)
      .style('cursor', 'pointer')
      .on('click', () => {
        state.ageGroup = state.ageGroup === d.age_group ? 'ALL' : d.age_group;
        d3.select('#filter-age').property('value', state.ageGroup);
        renderAll();
      });

    row.append('rect').attr('width', 11).attr('height', 11).attr('rx', 3).attr('fill', PALETTE.ages[d.age_group]);
    row.append('text').attr('x', 17).attr('y', 10)
      .style('font-size', '11.5px')
      .style('font-weight', state.ageGroup === d.age_group ? '700' : '500')
      .style('fill', '#1E2C38')
      .text(`Usia ${d.age_group}: ${d.count} (${pct}%)`);
  });
}

/* ==========================================================================
   TAB 2 — VISUAL 7: Grouped Bar — Satisfaction / LOS by Service & Age Group
   ========================================================================== */
function renderPatientAgeChart() {
  const container = d3.select('#chart-patient-age');
  container.html('');

  const { pt } = getFilteredData(false);
  const ageGroups = ['0-17', '18-39', '40-59', '60+'];
  const services = ['emergency', 'general_medicine', 'surgery', 'ICU'].filter(s =>
    pt.some(d => d.service === s)
  );

  const grouped = [];
  services.forEach(svc => {
    ageGroups.forEach(ag => {
      const sub = pt.filter(d => d.service === svc && String(d.age_group) === ag);
      const cnt = d3.sum(sub, d => +d.patient_count);
      if (cnt > 0) {
        grouped.push({
          service: svc,
          age_group: ag,
          avg_sat: d3.sum(sub, d => +d.sum_satisfaction) / cnt,
          avg_los: d3.sum(sub, d => +d.sum_los) / cnt,
          cnt
        });
      }
    });
  });

  if (!grouped.length) return showEmptyMessage(container);

  const metricKey = state.ageChartMetric; // 'avg_sat' or 'avg_los'
  const rawWidth = getContainerWidth(container, 520);
  const margin = { top: 20, right: 20, bottom: 38, left: 48 };
  const width = Math.max(260, rawWidth - margin.left - margin.right);
  const height = 275 - margin.top - margin.bottom;

  const svg = container
    .append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  const x0 = d3.scaleBand().domain(services).range([0, width]).padding(0.22);
  const x1 = d3.scaleBand().domain(ageGroups).range([0, x0.bandwidth()]).padding(0.08);

  const yDomain = metricKey === 'avg_sat'
    ? [Math.max(0, Math.floor((d3.min(grouped, d => d.avg_sat) || 70) - 8)), Math.min(100, Math.ceil((d3.max(grouped, d => d.avg_sat) || 85) + 4))]
    : [0, Math.ceil((d3.max(grouped, d => d.avg_los) || 10) * 1.15)];

  const y = d3.scaleLinear().domain(yDomain).range([height, 0]);

  svg.append('g').attr('class', 'grid-line').call(d3.axisLeft(y).ticks(5).tickSize(-width).tickFormat(''));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${height})`)
    .call(d3.axisBottom(x0).tickFormat(d => SERVICE_LABELS[d] || d));
  svg.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(5).tickFormat(d => metricKey === 'avg_los' ? `${d}h` : d));

  svg.selectAll('.age-bar')
    .data(grouped)
    .enter()
    .append('rect')
    .attr('class', 'clickable-bar')
    .attr('x', d => x0(d.service) + x1(d.age_group))
    .attr('width', x1.bandwidth())
    .attr('rx', 2)
    .attr('fill', d => PALETTE.ages[d.age_group] || PALETTE.blue)
    .attr('y', height)
    .attr('height', 0)
    .on('click', (event, d) => {
      state.ageGroup = state.ageGroup === d.age_group ? 'ALL' : d.age_group;
      d3.select('#filter-age').property('value', state.ageGroup);
      renderAll();
    })
    .on('mouseover', (event, d) => {
      showTooltip(event, `
        <strong>${SERVICE_LABELS[d.service]} • Usia ${d.age_group}</strong><br/>
        Avg Satisfaction: <b>${d.avg_sat.toFixed(2)}</b><br/>
        Rata-rata Lama Rawat (LOS): <b>${d.avg_los.toFixed(1)} hari</b><br/>
        Sampel Pasien: <b>${d.cnt}</b> orang<br/>
        <em>Klik batang untuk filter usia ${d.age_group}</em>
      `);
    })
    .on('mousemove', moveTooltip)
    .on('mouseout', hideTooltip)
    .transition()
    .duration(400)
    .attr('y', d => y(d[metricKey]))
    .attr('height', d => height - y(d[metricKey]));
}

/* ==========================================================================
   TAB 2 — VISUAL 8: Quadrant Scatter (Demand/Bed Ratio vs Patient Satisfaction)
   ========================================================================== */
function renderQuadrantChart() {
  const container = d3.select('#chart-quadrant');
  container.html('');

  const { sw, pt } = getFilteredData(false);

  const swMap = d3.rollup(
    sw,
    v => {
      const req = d3.sum(v, d => +d.patients_request);
      const beds = d3.sum(v, d => +d.available_beds);
      return { ratio: beds > 0 ? req / beds : 0, req };
    },
    d => `${d.service}__${d.quarter}`
  );

  const ptMap = d3.rollup(
    pt,
    v => {
      const cnt = d3.sum(v, d => +d.patient_count);
      return cnt > 0 ? d3.sum(v, d => +d.sum_satisfaction) / cnt : 0;
    },
    d => `${d.service}__${d.quarter}`
  );

  const points = [];
  for (const [key, val] of swMap.entries()) {
    const [service, quarter] = key.split('__');
    const sat = ptMap.get(key);
    if (sat !== undefined && sat > 0) {
      points.push({ service, quarter, ratio: val.ratio, req: val.req, satisfaction: sat });
    }
  }

  if (!points.length) return showEmptyMessage(container);

  const rawWidth = getContainerWidth(container, 520);
  const margin = { top: 20, right: 24, bottom: 42, left: 48 };
  const width = Math.max(260, rawWidth - margin.left - margin.right);
  const height = 295 - margin.top - margin.bottom;

  const svg = container
    .append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  const xMax = Math.max(2.5, d3.max(points, d => d.ratio) || 6);
  const yMin = Math.min(72, Math.floor((d3.min(points, d => d.satisfaction) || 74) - 2));
  const yMax = Math.max(85, Math.ceil((d3.max(points, d => d.satisfaction) || 84) + 2));

  const x = d3.scaleLinear().domain([0.5, xMax * 1.08]).range([0, width]);
  const y = d3.scaleLinear().domain([yMin, yMax]).range([height, 0]);

  const tx = x(KPI_TARGETS.demandBedRatio.target);
  const ty = y(KPI_TARGETS.satisfaction.target);

  // Subtle quadrant background zones
  svg.append('rect').attr('x', 0).attr('y', 0).attr('width', Math.max(0, tx)).attr('height', Math.max(0, ty))
    .attr('fill', '#1E7B74').attr('fill-opacity', 0.06);
  svg.append('rect').attr('x', Math.max(0, tx)).attr('y', Math.max(0, ty)).attr('width', Math.max(0, width - tx)).attr('height', Math.max(0, height - ty))
    .attr('fill', '#C85A43').attr('fill-opacity', 0.06);

  svg.append('g').attr('class', 'grid-line').call(d3.axisLeft(y).ticks(5).tickSize(-width).tickFormat(''));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).ticks(6).tickFormat(d => `${d}x`));
  svg.append('g').attr('class', 'axis').call(d3.axisLeft(y).ticks(5));

  svg.append('text').attr('x', width / 2).attr('y', height + 34).attr('text-anchor', 'middle').style('font-weight', '600')
    .text('Demand-to-Bed Capacity Ratio (Kali)');
  svg.append('text').attr('transform', 'rotate(-90)').attr('x', -height / 2).attr('y', -36).attr('text-anchor', 'middle').style('font-weight', '600')
    .text('Avg Patient Satisfaction');

  svg.append('line').attr('x1', tx).attr('x2', tx).attr('y1', 0).attr('y2', height)
    .attr('stroke', PALETTE.gold).attr('stroke-dasharray', '4,4');
  svg.append('line').attr('x1', 0).attr('x2', width).attr('y1', ty).attr('y2', ty)
    .attr('stroke', PALETTE.gold).attr('stroke-dasharray', '4,4');

  svg.selectAll('.q-dot')
    .data(points)
    .enter()
    .append('circle')
    .attr('class', 'clickable-dot')
    .attr('cx', d => x(d.ratio))
    .attr('cy', d => y(d.satisfaction))
    .attr('r', 8.5)
    .attr('fill', d => PALETTE.services[d.service] || PALETTE.blue)
    .attr('stroke', '#fff')
    .attr('stroke-width', 1.8)
    .on('click', (event, d) => {
      state.service = state.service === d.service ? 'ALL' : d.service;
      d3.select('#filter-service').property('value', state.service);
      renderAll();
    })
    .on('mouseover', function (event, d) {
      d3.select(this).transition().duration(100).attr('r', 11);
      showTooltip(event, `
        <strong>${SERVICE_LABELS[d.service]} (${d.quarter})</strong><br/>
        Demand/Bed Ratio: <b>${d.ratio.toFixed(2)}x</b><br/>
        Avg Satisfaction: <b>${d.satisfaction.toFixed(2)}</b><br/>
        <em>Klik titik untuk filter unit ${SERVICE_LABELS[d.service]}</em>
      `);
    })
    .on('mousemove', moveTooltip)
    .on('mouseout', function () {
      d3.select(this).transition().duration(100).attr('r', 8.5);
      hideTooltip();
    });

  svg.selectAll('.q-lbl')
    .data(points)
    .enter()
    .append('text')
    .attr('x', d => x(d.ratio) + 10)
    .attr('y', d => y(d.satisfaction) + 4)
    .style('font-size', '10px')
    .style('pointer-events', 'none')
    .text(d => `${SERVICE_LABELS[d.service].slice(0, 4)} ${d.quarter}`);
}

/* ==========================================================================
   TAB 3 — VISUAL 9: Staff Attendance Heatmap (Service x Role vs Month)
   ========================================================================== */
function renderStaffHeatmap() {
  const container = d3.select('#chart-staff-heatmap');
  container.html('');

  const { st } = getFilteredData(false);
  const filteredSt = state.staffRole === 'ALL' ? st : st.filter(d => d.role === state.staffRole);
  const months = Array.from(new Set(filteredSt.map(d => +d.month))).sort((a, b) => a - b);
  const monthNames = new Map(filteredSt.map(d => [+d.month, d.month_name]));

  const rowKeys = [];
  ['emergency', 'general_medicine', 'surgery', 'ICU'].forEach(svc => {
    ['doctor', 'nurse', 'nursing_assistant'].forEach(role => {
      if ((state.service === 'ALL' || state.service === svc) && (state.staffRole === 'ALL' || state.staffRole === role)) {
        rowKeys.push(`${svc}__${role}`);
      }
    });
  });

  const cells = [];
  const rolled = d3.rollup(
    filteredSt,
    v => {
      const sched = d3.sum(v, d => +d.scheduled);
      const pres = d3.sum(v, d => +d.present);
      return { sched, pres, rate: sched > 0 ? (pres / sched) * 100 : 0 };
    },
    d => `${d.service}__${d.role}`,
    d => +d.month
  );

  rowKeys.forEach(rk => {
    months.forEach(m => {
      const val = rolled.get(rk)?.get(m);
      if (val) {
        const [service, role] = rk.split('__');
        cells.push({ rowKey: rk, service, role, month: m, monthName: monthNames.get(m), ...val });
      }
    });
  });

  if (!cells.length) return showEmptyMessage(container);

  const rawWidth = getContainerWidth(container, 620);
  const margin = { top: 12, right: 16, bottom: 30, left: 155 };
  const width = Math.max(240, rawWidth - margin.left - margin.right);
  const height = 275 - margin.top - margin.bottom;

  const svg = container
    .append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand().domain(months).range([0, width]).padding(0.06);
  const y = d3.scaleBand().domain(rowKeys).range([0, height]).padding(0.08);
  const color = d3.scaleSequential().domain([45, 72]).interpolator(d3.interpolateYlGnBu);

  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).tickFormat(m => monthNames.get(m) || m));
  svg.append('g').attr('class', 'axis').call(d3.axisLeft(y).tickFormat(rk => {
    const [s, r] = rk.split('__');
    return `${SERVICE_LABELS[s].slice(0, 8)} • ${ROLE_LABELS[r]}`;
  }));

  svg.selectAll('.hm-cell')
    .data(cells)
    .enter()
    .append('rect')
    .attr('class', 'clickable-cell')
    .attr('x', d => x(d.month))
    .attr('y', d => y(d.rowKey))
    .attr('width', x.bandwidth())
    .attr('height', y.bandwidth())
    .attr('rx', 3)
    .attr('fill', d => color(d.rate))
    .on('click', (event, d) => {
      const sameSelection = state.service === d.service && +state.month === +d.month;
      state.service = sameSelection ? 'ALL' : d.service;
      state.month = sameSelection ? 'ALL' : String(d.month);
      if (state.month !== 'ALL') {
        state.quarter = 'ALL';
        d3.select('#filter-quarter').property('value', 'ALL');
      }
      d3.select('#filter-service').property('value', state.service);
      d3.select('#filter-month').property('value', state.month);
      renderAll();
    })
    .on('mouseover', (event, d) => {
      showTooltip(event, `
        <strong>${SERVICE_LABELS[d.service]} — ${ROLE_LABELS[d.role]}</strong><br/>
        Bulan: <b>${d.monthName}</b><br/>
        Attendance Rate: <b>${d.rate.toFixed(2)}%</b> (${d.pres}/${d.sched} jadwal)<br/>
        <em>Klik sel untuk filter unit & bulan ini</em>
      `);
    })
    .on('mousemove', moveTooltip)
    .on('mouseout', hideTooltip);

  if (x.bandwidth() >= 28 && y.bandwidth() >= 16) {
    svg.selectAll('.hm-val')
      .data(cells)
      .enter()
      .append('text')
      .attr('x', d => x(d.month) + x.bandwidth() / 2)
      .attr('y', d => y(d.rowKey) + y.bandwidth() / 2 + 3.5)
      .attr('text-anchor', 'middle')
      .style('font-size', '9.5px')
      .style('font-weight', '700')
      .style('fill', d => (d.rate >= 60 ? '#FFFFFF' : '#1E2C38'))
      .style('pointer-events', 'none')
      .text(d => `${d.rate.toFixed(0)}%`);
  }
}

/* ==========================================================================
   TAB 3 — VISUAL 10: Event Impact Lollipop Chart (Staff Morale)
   ========================================================================== */
function renderEventImpactChart() {
  const container = d3.select('#chart-event-impact');
  container.html('');

  const [wMin, wMax] = state.weekRange;
  const sw = (RAW_DATA.serviceWeek || []).filter(d => {
    if (state.service !== 'ALL' && d.service !== state.service) return false;
    if (state.quarter !== 'ALL' && d.quarter !== state.quarter) return false;
    if (state.month !== 'ALL' && +d.month !== +state.month) return false;
    if (+d.week < wMin || +d.week > wMax) return false;
    return true;
  });

  const events = Array.from(
    d3.rollup(
      sw,
      v => {
        const req = d3.sum(v, d => +d.patients_request);
        const ref = d3.sum(v, d => +d.patients_refused);
        const beds = d3.sum(v, d => +d.available_beds);
        return {
          morale: d3.mean(v, d => +d.staff_morale),
          refusal: req > 0 ? (ref / req) * 100 : 0,
          demandRatio: beds > 0 ? req / beds : 0,
          count: v.length
        };
      },
      d => d.event
    ),
    ([event, vals]) => ({ event, ...vals })
  ).sort((a, b) => b.morale - a.morale);

  if (!events.length) return showEmptyMessage(container);

  const rawWidth = getContainerWidth(container, 420);
  const margin = { top: 20, right: 38, bottom: 36, left: 95 };
  const width = Math.max(220, rawWidth - margin.left - margin.right);
  const height = 295 - margin.top - margin.bottom;

  const svg = container
    .append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([40, 90]).range([0, width]);
  const y = d3.scaleBand().domain(events.map(d => d.event)).range([0, height]).padding(0.45);

  svg.append('g').attr('class', 'grid-line').call(d3.axisBottom(x).ticks(5).tickSize(height).tickFormat(''));
  svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${height})`).call(d3.axisBottom(x).ticks(5));
  svg.append('g').attr('class', 'axis').call(d3.axisLeft(y).tickFormat(d => EVENT_LABELS[d] || d.toUpperCase()));

  const tx = x(KPI_TARGETS.staffMorale.target);
  svg.append('line').attr('x1', tx).attr('x2', tx).attr('y1', 0).attr('y2', height)
    .attr('stroke', PALETTE.gold).attr('stroke-width', 2).attr('stroke-dasharray', '4,4');

  svg.append('text').attr('x', tx + 4).attr('y', 10)
    .style('fill', PALETTE.gold).style('font-weight', '700')
    .text('Target ≥ 74,06');

  svg.selectAll('.lolli-line')
    .data(events)
    .enter()
    .append('line')
    .attr('x1', x(40))
    .attr('y1', d => y(d.event) + y.bandwidth() / 2)
    .attr('y2', d => y(d.event) + y.bandwidth() / 2)
    .attr('stroke', d => (d.morale >= KPI_TARGETS.staffMorale.target ? PALETTE.teal : PALETTE.coral))
    .attr('stroke-width', 3)
    .style('opacity', d => (state.event === 'ALL' || state.event === d.event ? 1 : 0.35))
    .attr('x2', x(40))
    .transition()
    .duration(400)
    .attr('x2', d => x(d.morale));

  svg.selectAll('.lolli-dot')
    .data(events)
    .enter()
    .append('circle')
    .attr('class', 'clickable-dot')
    .attr('cy', d => y(d.event) + y.bandwidth() / 2)
    .attr('r', 8.5)
    .attr('fill', d => (d.morale >= KPI_TARGETS.staffMorale.target ? PALETTE.teal : PALETTE.coral))
    .style('opacity', d => (state.event === 'ALL' || state.event === d.event ? 1 : 0.35))
    .attr('cx', x(40))
    .on('click', (event, d) => {
      state.event = state.event === d.event ? 'ALL' : d.event;
      d3.select('#filter-event').property('value', state.event);
      renderAll();
    })
    .on('mouseover', (event, d) => {
      showTooltip(event, `
        <strong>Event: ${EVENT_LABELS[d.event] || d.event}</strong> (${d.count} unit-minggu)<br/>
        Avg Staff Morale: <b>${d.morale.toFixed(2)}</b><br/>
        Refusal Rate: <b>${d.refusal.toFixed(2)}%</b><br/>
        Demand/Bed Ratio: <b>${d.demandRatio.toFixed(2)}x</b><br/>
        <em>Klik titik untuk filter kondisi ini</em>
      `);
    })
    .on('mousemove', moveTooltip)
    .on('mouseout', hideTooltip)
    .transition()
    .duration(400)
    .attr('cx', d => x(d.morale));

  svg.selectAll('.lolli-lbl')
    .data(events)
    .enter()
    .append('text')
    .attr('x', d => x(d.morale) + 12)
    .attr('y', d => y(d.event) + y.bandwidth() / 2 + 4)
    .style('font-weight', '700')
    .text(d => d.morale.toFixed(1));
}

/* ==========================================================================
   TAB 3 — VISUAL 11: Interactive Diagnostic Table (Search, Sort & Drill-Down)
   ========================================================================== */
function renderDiagnosticTable() {
  const { sw } = getFilteredData(false);

  // Update header sort indicators
  document.querySelectorAll('#diagnostic-table th.sortable').forEach(th => {
    const key = th.dataset.sortKey;
    const arrow = key === state.tableSortKey ? (state.tableSortDir === 'desc' ? ' ▼' : ' ▲') : '';
    th.textContent = `${th.dataset.baseText}${arrow}`;
  });

  let rows = [...sw];
  if (state.tableSearch) {
    const q = state.tableSearch;
    rows = rows.filter(r =>
      `w${r.week}`.includes(q) ||
      String(r.month_name || '').toLowerCase().includes(q) ||
      String(r.service || '').toLowerCase().includes(q) ||
      String(SERVICE_LABELS[r.service] || '').toLowerCase().includes(q) ||
      String(r.event || '').toLowerCase().includes(q) ||
      String(EVENT_LABELS[r.event] || '').toLowerCase().includes(q)
    );
  }

  const sortKey = state.tableSortKey;
  const dirMult = state.tableSortDir === 'desc' ? -1 : 1;
  rows.sort((a, b) => {
    const va = a[sortKey];
    const vb = b[sortKey];
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dirMult;
    return String(va).localeCompare(String(vb)) * dirMult;
  });

  const shownRows = rows.slice(0, state.tableLimit);
  const countEl = document.getElementById('table-row-count');
  if (countEl) {
    countEl.textContent = `Menampilkan ${shownRows.length} dari ${rows.length} baris (klik baris untuk detail SDM & pasien)`;
  }

  const tbody = d3.select('#diagnostic-table tbody');
  tbody.html('');

  if (!shownRows.length) {
    tbody.append('tr').html('<td colspan="11" style="text-align:center;padding:18px;color:#526577;">Tidak ada baris yang cocok dengan pencarian atau filter aktif.</td>');
    return;
  }

  shownRows.forEach(r => {
    const tr = tbody.append('tr')
      .attr('title', 'Klik baris ini untuk membuka Drill-Down Detail Minggu & Unit')
      .on('click', () => openWeekServiceDrilldown(r.week, r.service));

    tr.html(`
      <td><strong>W${r.week}</strong></td>
      <td>${r.month_name}</td>
      <td>${SERVICE_LABELS[r.service] || r.service}</td>
      <td><span class="pill-event pill-${r.event}">${EVENT_LABELS[r.event] || r.event}</span></td>
      <td>${r.available_beds}</td>
      <td>${r.patients_request}</td>
      <td>${r.patients_admitted}</td>
      <td><strong>${r.patients_refused}</strong></td>
      <td style="color:${+r.refusal_rate > 0.4872 ? '#C85A43' : '#1E7B74'};font-weight:700;">
        ${(+r.refusal_rate * 100).toFixed(1)}%
      </td>
      <td>${Number(r.demand_capacity_ratio).toFixed(2)}x</td>
      <td>${r.staff_morale}</td>
    `);
  });
}

initData();

