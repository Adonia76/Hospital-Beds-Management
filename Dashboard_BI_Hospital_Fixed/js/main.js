/* ==========================================================================
   main.js — Bootstrap Data, ResizeObserver, Filter Binding & Render Loop
   ==========================================================================
   Fungsi file ini (Pengendali utama aplikasi dashboard):
   1. bootstrap(): Memuat data awal dari data.js (luring/file://) lalu memperbarui
      dengan CSV langsung dari folder data/ jika dibuka melalui server HTTP (dual-mode).
   2. bindControls(): Menghubungkan semua tombol tab halaman, Tile Slicer unit layanan,
      dropdown filter, sakelar 35 minggu tercatat, tombol Reset/Clear all, pencarian tabel,
      dan ResizeObserver agar chart D3 otomatis menyesuaikan ukuran layar presentasi.
   3. renderAll(): Dipanggil setiap ada perubahan filter; menghitung ulang KPI, memperbarui
      filter chips, rekomendasi, serta merender ulang grafik pada halaman yang sedang aktif.
   ========================================================================== */
(function (app) {
  "use strict";

  const { state } = app;

  function renderActiveTabCharts() {
    if (state.activeTab === "executive") {
      app.charts.renderWeeklyTrend(renderAll);
      app.charts.renderServiceShare(renderAll);
      app.charts.renderServiceRates(renderAll);
      app.charts.renderCapacityBullet(renderAll);
    } else if (state.activeTab === "analytical") {
      app.charts.renderMonthlyGap(renderAll);
      app.charts.renderAgePie(renderAll);
      app.charts.renderPatientAge(renderAll);
      app.charts.renderQuadrant(renderAll);
    } else if (state.activeTab === "diagnostic") {
      app.charts.renderStaffHeatmap(renderAll);
      app.charts.renderEventImpact(renderAll);
      app.renderDataQualityPanel();
      app.renderDiagnosticTable();
    }
  }

  function renderFilterChips() {
    const chipsBox = d3.select("#active-filter-chips");
    chipsBox.html("");

    const active = [];
    if (state.service !== "ALL") active.push({ key: "service", label: `Unit: ${app.SERVICE_LABELS[state.service] || state.service}` });
    if (state.quarter !== "ALL") active.push({ key: "quarter", label: `Kuartal: ${state.quarter}` });
    if (state.month !== "ALL") active.push({ key: "month", label: `Bulan: ${state.month}` });
    if (state.event !== "ALL") active.push({ key: "event", label: `Event: ${app.EVENT_LABELS[state.event] || state.event}` });
    if (state.ageGroup !== "ALL") active.push({ key: "ageGroup", label: `Usia: ${state.ageGroup}` });
    if (state.role !== "ALL") active.push({ key: "role", label: `Peran: ${app.ROLE_LABELS[state.role] || state.role}` });
    if (state.weekRange[0] !== 1 || state.weekRange[1] !== 52) {
      active.push({ key: "weekRange", label: `Minggu: W${state.weekRange[0]}–W${state.weekRange[1]}` });
    }

    d3.select("#brush-range-display").text(`Minggu ${state.weekRange[0]} – ${state.weekRange[1]}`);

    if (!active.length) {
      chipsBox.append("span").text("Filter aktif: Menampilkan seluruh 52 minggu (4 unit layanan). Klik elemen grafik untuk cross-filtering.");
      return;
    }

    chipsBox.append("span").style("font-weight", "600").style("color", "#0F172A").text("Filter aktif:");
    active.forEach((c) => {
      const chip = chipsBox.append("span").attr("class", "filter-chip");
      chip.append("span").text(c.label);
      chip.append("button")
        .attr("type", "button")
        .attr("title", `Hapus ${c.label}`)
        .html("&times;")
        .on("click", () => {
          if (c.key === "weekRange") state.weekRange = [1, 52];
          else state[c.key] = "ALL";
          syncInputsFromState();
          renderAll();
        });
    });
  }

  function syncInputsFromState() {
    d3.select("#filter-service").property("value", state.service);
    d3.selectAll("#tile-slicer-service .tile-opt").classed("active", function () {
      return this.dataset.service === state.service;
    });
    d3.select("#filter-quarter").property("value", state.quarter);
    d3.select("#filter-month").property("value", state.month);
    d3.select("#filter-event").property("value", state.event);
    d3.select("#filter-age").property("value", state.ageGroup);
    d3.select("#toggle-recorded-only").property("checked", state.recordedOnly);
  }

  function switchTab(targetTab) {
    state.activeTab = targetTab;
    d3.selectAll(".tab-btn").classed("active", false).attr("aria-selected", "false");
    d3.select(`.tab-btn[data-tab="${targetTab}"]`).classed("active", true).attr("aria-selected", "true");
    d3.selectAll(".tab-panel").classed("active", false);
    d3.select(`#tab-${targetTab}`).classed("active", true);
    const titles = {
      executive: "Ringkasan Eksekutif & Evaluasi Kapasitas",
      analytical: "Analisis Kepuasan & Demografi Pasien",
      diagnostic: "Diagnostik SDM, Event & Kualitas Data"
    };
    d3.select("#ws-page-title").text(titles[targetTab] || "Dashboard Rumah Sakit X");
    renderActiveTabCharts();
  }

  function renderAll() {
    if (!state.raw) return;
    const filtered = app.getFilteredData();
    const kpi = app.computeKPIs(filtered);

    renderFilterChips();
    syncInputsFromState();
    app.renderKPICards(kpi, switchTab);
    app.renderRecommendations(filtered, kpi);
    renderActiveTabCharts();
  }

  function populateMonthDropdown() {
    const sel = d3.select("#filter-month");
    sel.selectAll('option:not([value="ALL"])').remove();
    const months = Array.from(
      d3.rollup(state.raw.dimDate || [], (v) => v[0].month_name, (d) => +d.month)
    ).sort((a, b) => a[0] - b[0]);

    months.forEach(([num, name]) => {
      sel.append("option").attr("value", String(num)).text(`${num} – ${name}`);
    });
  }

  function bindControls() {
    // Tab navigation
    d3.selectAll(".tab-btn").on("click", function () {
      switchTab(this.dataset.tab);
    });

    // Global filters & Power BI Tile Slicer
    d3.selectAll("#tile-slicer-service .tile-opt").on("click", function () {
      const svc = this.dataset.service;
      state.service = state.service === svc && svc !== "ALL" ? "ALL" : svc;
      renderAll();
    });
    d3.select("#filter-service").on("change", function () {
      state.service = this.value;
      renderAll();
    });
    d3.select("#filter-quarter").on("change", function () {
      state.quarter = this.value;
      if (state.quarter !== "ALL") state.month = "ALL";
      syncInputsFromState();
      renderAll();
    });
    d3.select("#filter-month").on("change", function () {
      state.month = this.value;
      if (state.month !== "ALL") state.quarter = "ALL";
      syncInputsFromState();
      renderAll();
    });
    d3.select("#filter-event").on("change", function () {
      state.event = this.value;
      renderAll();
    });
    d3.select("#filter-age").on("change", function () {
      state.ageGroup = this.value;
      renderAll();
    });

    d3.select("#toggle-recorded-only").on("change", function () {
      state.recordedOnly = this.checked;
      renderAll();
    });

    // Reset button
    d3.select("#btn-reset").on("click", () => {
      state.service = "ALL";
      state.quarter = "ALL";
      state.month = "ALL";
      state.event = "ALL";
      state.ageGroup = "ALL";
      state.role = "ALL";
      state.weekRange = [1, 52];
      state.tableSearch = "";
      d3.select("#table-search").property("value", "");
      d3.selectAll("#role-switcher .seg-btn").classed("active", false);
      d3.select('#role-switcher .seg-btn[data-role="ALL"]').classed("active", true);
      syncInputsFromState();
      renderAll();
    });

    // Trend switcher
    d3.selectAll("#trend-metric-switcher .seg-btn").on("click", function () {
      state.trendMetric = this.dataset.metric;
      state.hiddenSeries.clear();
      d3.selectAll("#trend-metric-switcher .seg-btn").classed("active", false);
      d3.select(this).classed("active", true);
      app.charts.renderWeeklyTrend(renderAll);
    });

    d3.select("#toggle-event-markers").on("change", function () {
      state.showEvents = this.checked;
      app.charts.renderWeeklyTrend(renderAll);
    });

    // Patient age metric switcher
    d3.selectAll("#patient-metric-switcher .seg-btn").on("click", function () {
      state.patientMetric = this.dataset.pmetric;
      d3.selectAll("#patient-metric-switcher .seg-btn").classed("active", false);
      d3.select(this).classed("active", true);
      app.charts.renderPatientAge(renderAll);
    });

    // Role switcher in Tab 3
    d3.selectAll("#role-switcher .seg-btn").on("click", function () {
      state.role = this.dataset.role;
      d3.selectAll("#role-switcher .seg-btn").classed("active", false);
      d3.select(this).classed("active", true);
      renderAll();
    });

    // Diagnostic table search, sort, limit
    d3.select("#table-search").on("input", function () {
      state.tableSearch = this.value.trim();
      app.renderDiagnosticTable();
    });

    d3.selectAll("#table-limit-switcher .seg-btn").on("click", function () {
      state.tableLimit = this.dataset.limit;
      d3.selectAll("#table-limit-switcher .seg-btn").classed("active", false);
      d3.select(this).classed("active", true);
      app.renderDiagnosticTable();
    });

    d3.selectAll("#diagnostic-table thead th[data-sort]").on("click", function () {
      const k = this.dataset.sort;
      if (state.tableSort.key === k) {
        state.tableSort.dir = state.tableSort.dir === "asc" ? "desc" : "asc";
      } else {
        state.tableSort = { key: k, dir: "desc" };
      }
      app.renderDiagnosticTable();
    });

    // Modal close handlers
    d3.select("#bi-modal-close").on("click", () => {
      document.getElementById("bi-drilldown-modal").classList.remove("open");
    });
    document.getElementById("bi-drilldown-modal").addEventListener("click", (e) => {
      if (e.target.id === "bi-drilldown-modal") e.target.classList.remove("open");
    });

    // Responsive ResizeObserver for active chart containers (desain.md wajib presentasi!)
    if (typeof ResizeObserver !== "undefined") {
      let timer;
      const ro = new ResizeObserver(() => {
        clearTimeout(timer);
        timer = setTimeout(() => renderActiveTabCharts(), 140);
      });
      document.querySelectorAll(".chart-box").forEach((el) => ro.observe(el));
    }
  }

  async function bootstrap() {
    if (window.EMBEDDED_BI_DATA && Array.isArray(window.EMBEDDED_BI_DATA.serviceWeek)) {
      state.raw = window.EMBEDDED_BI_DATA;
      d3.select("#data-source-badge").text("Data Tersinkron: data.js (52 Minggu)");
    }

    // URL query param support (?tab=analytical&service=emergency)
    const params = new URLSearchParams(window.location.search);
    const qTab = params.get("tab");
    if (qTab && ["executive", "analytical", "diagnostic"].includes(qTab)) {
      state.activeTab = qTab;
    }

    if (state.raw) {
      populateMonthDropdown();
      bindControls();
      switchTab(state.activeTab);
      app.renderKPICards(app.computeKPIs(app.getFilteredData()), switchTab);
      app.renderRecommendations(app.getFilteredData(), app.computeKPIs(app.getFilteredData()));
      renderFilterChips();
    }

    // Live CSV load when served over HTTP/HTTPS
    if (window.location.protocol.startsWith("http")) {
      try {
        const [sw, st, pt, dd, dqAtt, dqInt, kpiSum] = await Promise.all([
          d3.csv("data/fact_service_week.csv", d3.autoType),
          d3.csv("data/fact_staff_weekly_agg.csv", d3.autoType),
          d3.csv("data/fact_patient_stay.csv", d3.autoType),
          d3.csv("data/dim_date.csv", d3.autoType),
          d3.csv("data/dq_attendance_week.csv", d3.autoType),
          d3.csv("data/dq_integration.csv", d3.autoType),
          d3.csv("data/kpi_summary.csv", d3.autoType)
        ]);
        if (sw.length && st.length && pt.length) {
          const rolled = d3.rollups(
            pt,
            (v) => ({
              patient_count: v.length,
              sum_satisfaction: d3.sum(v, (d) => +d.satisfaction),
              avg_satisfaction: d3.mean(v, (d) => +d.satisfaction),
              sum_los: d3.sum(v, (d) => +d.length_of_stay),
              avg_los: d3.mean(v, (d) => +d.length_of_stay)
            }),
            (d) => +d.week,
            (d) => +d.month,
            (d) => d.month_name,
            (d) => d.quarter,
            (d) => d.service,
            (d) => String(d.age_group)
          );
          const patientSummary = [];
          for (const [week, m1] of rolled) {
            for (const [month, m2] of m1) {
              for (const [month_name, m3] of m2) {
                for (const [quarter, m4] of m3) {
                  for (const [service, m5] of m4) {
                    for (const [age_group, agg] of m5) {
                      patientSummary.push({ week, month, month_name, quarter, service, age_group, ...agg });
                    }
                  }
                }
              }
            }
          }
          state.raw = {
            serviceWeek: sw,
            staffWeekly: st,
            patientSummary,
            dimDate: dd,
            dqAttendance: dqAtt,
            dqIntegration: dqInt,
            kpiSummary: kpiSum
          };
          d3.select("#data-source-badge").text("Data Live: Folder data/*.csv (Tersinkron)");
          renderAll();
        }
      } catch (err) {
        // Fallback smoothly to data.js
      }
    }
  }

  bootstrap();
})(window.BIApp);
