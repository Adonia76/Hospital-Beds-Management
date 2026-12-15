/* ==========================================================================
   state.js — Single State, Formatter, Minimalist Axis Helpers & Tooltip
   Acuan: desain.md (Anti-Slop D3.js Design System)
   ========================================================================== */
(function (global) {
  "use strict";

  const KPI_TARGETS = {
    fulfillmentRate: { target: 51.28, dir: "up",   label: "≥ 51,28%" },
    refusalRate:     { target: 48.72, dir: "down", label: "≤ 48,72%" },
    satisfaction:    { target: 80.37, dir: "up",   label: "≥ 80,37"  },
    attendanceRate:  { target: 67.26, dir: "up",   label: "≥ 67,26%" },
    staffMorale:     { target: 74.06, dir: "up",   label: "≥ 74,06"  },
    demandBedRatio:  { target: 1.83,  dir: "down", label: "≤ 1,83x"  }
  };

  const SERVICE_LABELS = {
    emergency: "Emergency",
    general_medicine: "General Medicine",
    surgery: "Surgery",
    ICU: "ICU"
  };

  const EVENT_LABELS = {
    none: "Normal",
    flu: "Wabah Flu",
    donation: "Donasi",
    strike: "Mogok Kerja"
  };

  const ROLE_LABELS = {
    doctor: "Doctor",
    nurse: "Nurse",
    nursing_assistant: "Nursing Asst."
  };

  // Palet Editorial Clinical BI (lepas dari biru default AI)
  const PALETTE = {
    focus:   "#0F4C81", // Clinical Navy (fokus utama)
    neutral: "#CBD5E1", // Abu-abu batu pembanding
    slate:   "#64748B", // Teks / label axis
    sky:     "#0F766E", // Teal klinis (positif / pemenuhan)
    emerald: "#0F766E",
    amber:   "#B45309", // Ochre peringatan
    alert:   "#C2410C", // Terracotta risiko / penolakan / strike
    ages: {
      "0-17":  "#CBD5E1",
      "18-39": "#94A3B8",
      "40-59": "#0F766E",
      "60+":   "#0F4C81"
    },
    events: {
      none:     "#94A3B8",
      donation: "#0F766E",
      flu:      "#B45309",
      strike:   "#C2410C"
    }
  };

  const state = {
    raw: null,
    activeTab: "executive",
    service: "ALL",
    quarter: "ALL",
    month: "ALL",
    event: "ALL",
    ageGroup: "ALL",
    role: "ALL",
    weekRange: [1, 52],
    recordedOnly: false,
    trendMetric: "volume",
    hiddenSeries: new Set(),
    showEvents: true,
    patientMetric: "satisfaction",
    tableSearch: "",
    tableLimit: "15",
    tableSort: { key: "refusal_rate", dir: "desc" }
  };

  const fmtInt = (n) => new Intl.NumberFormat("id-ID").format(Math.round(n || 0));
  const fmtDec = (n, d = 2) =>
    new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    }).format(Number(n) || 0);

  function fmtCompact(val) {
    const abs = Math.abs(val);
    if (abs >= 1e6) return `${(val / 1e6).toFixed(1).replace(".", ",")}M`;
    if (abs >= 1e3) return `${(val / 1e3).toFixed(abs >= 1e4 ? 0 : 1).replace(".", ",")}k`;
    return String(val);
  }

  // Tooltip HTML tunggal + boundary check wajib
  function showTooltip(event, html) {
    const tt = d3.select("#tooltip");
    tt.html(html).style("opacity", 1).attr("aria-hidden", "false");
    moveTooltip(event);
  }

  function moveTooltip(event) {
    const tt = d3.select("#tooltip");
    const node = tt.node();
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const pad = 14;
    let x = event.clientX + pad;
    let y = event.clientY + pad;
    if (x + rect.width > window.innerWidth - 10) {
      x = event.clientX - rect.width - pad;
    }
    if (y + rect.height > window.innerHeight - 10) {
      y = event.clientY - rect.height - pad;
    }
    x = Math.max(8, x);
    y = Math.max(8, y);
    tt.style("left", `${x}px`).style("top", `${y}px`);
  }

  function hideTooltip() {
    d3.select("#tooltip").style("opacity", 0).attr("aria-hidden", "true");
  }

  // Axis & Gridline Minimalis sesuai desain.md
  function styleMinimalAxis(axisG, { hideTicks = false } = {}) {
    axisG.select(".domain").remove();
    if (hideTicks) {
      axisG.selectAll(".tick line").remove();
    }
    axisG.selectAll(".tick text").attr("fill", "#64748B").style("font-size", "11px");
  }

  function drawHorizontalGrid(g, yScale, width, ticks = 5) {
    const grid = g.append("g")
      .attr("class", "grid-line")
      .call(d3.axisLeft(yScale).ticks(ticks).tickSize(-width).tickFormat(""));
    grid.select(".domain").remove();
    grid.selectAll("line").attr("stroke", "#E2E8F0").attr("stroke-dasharray", "2,2");
  }

  function getBoxWidth(selector, fallback = 540) {
    const el = document.querySelector(selector);
    if (!el) return fallback;
    const w = el.clientWidth;
    return w && w > 120 ? w : fallback;
  }

  function createChartSVG(containerSel, width, height) {
    const container = d3.select(containerSel);
    container.html("");
    return container
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("preserveAspectRatio", "xMidYMid meet");
  }

  function showEmptyState(containerSel, msg = "Tidak ada data untuk kombinasi filter saat ini.") {
    d3.select(containerSel).html(
      `<div style="display:flex;align-items:center;justify-content:center;min-height:220px;color:#64748B;font-size:12.5px;text-align:center;padding:16px;">${msg}</div>`
    );
  }

  function getFilteredData(ignoreWeekBrush = false) {
    const raw = state.raw;
    if (!raw) return { serviceWeek: [], staffWeekly: [], patientSummary: [] };

    const [wMin, wMax] = ignoreWeekBrush ? [1, 52] : state.weekRange;

    const serviceWeek = (raw.serviceWeek || []).filter((d) => {
      if (state.service !== "ALL" && d.service !== state.service) return false;
      if (state.quarter !== "ALL" && d.quarter !== state.quarter) return false;
      if (state.month !== "ALL" && +d.month !== +state.month) return false;
      if (state.event !== "ALL" && d.event !== state.event) return false;
      if (+d.week < wMin || +d.week > wMax) return false;
      return true;
    });

    const allowedWeekService = new Set(serviceWeek.map((d) => `${+d.week}|${d.service}`));

    // Map recorded weeks from dq_attendance_week
    const recordedWeeks = new Set(
      (raw.dqAttendance || []).filter((d) => +d.is_recorded === 1).map((d) => +d.week)
    );

    const staffWeekly = (raw.staffWeekly || []).filter((d) => {
      if (state.service !== "ALL" && d.service !== state.service) return false;
      if (state.quarter !== "ALL" && d.quarter !== state.quarter) return false;
      if (state.month !== "ALL" && +d.month !== +state.month) return false;
      if (state.role !== "ALL" && d.role !== state.role) return false;
      if (+d.week < wMin || +d.week > wMax) return false;
      if (state.event !== "ALL" && !allowedWeekService.has(`${+d.week}|${d.service}`)) return false;
      if (state.recordedOnly && recordedWeeks.size && !recordedWeeks.has(+d.week)) return false;
      return true;
    });

    const patientSummary = (raw.patientSummary || []).filter((d) => {
      if (state.service !== "ALL" && d.service !== state.service) return false;
      if (state.quarter !== "ALL" && d.quarter !== state.quarter) return false;
      if (state.month !== "ALL" && +d.month !== +state.month) return false;
      if (state.ageGroup !== "ALL" && d.age_group !== state.ageGroup) return false;
      if (+d.week < wMin || +d.week > wMax) return false;
      if (state.event !== "ALL" && !allowedWeekService.has(`${+d.week}|${d.service}`)) return false;
      return true;
    });

    return { serviceWeek, staffWeekly, patientSummary };
  }

  function computeKPIs(filtered) {
    const { serviceWeek, staffWeekly, patientSummary } = filtered;
    const req = d3.sum(serviceWeek, (d) => +d.patients_request);
    const adm = d3.sum(serviceWeek, (d) => +d.patients_admitted);
    const ref = d3.sum(serviceWeek, (d) => +d.patients_refused);
    const beds = d3.sum(serviceWeek, (d) => +d.available_beds);

    const fulfillmentRate = req > 0 ? (adm / req) * 100 : 0;
    const refusalRate = req > 0 ? (ref / req) * 100 : 0;
    const demandBedRatio = beds > 0 ? req / beds : 0;

    const ptCount = d3.sum(patientSummary, (d) => +d.patient_count);
    const ptSatSum = d3.sum(patientSummary, (d) => +d.sum_satisfaction);
    const ptLosSum = d3.sum(patientSummary, (d) => +d.sum_los);
    const satisfaction = ptCount > 0 ? ptSatSum / ptCount : (serviceWeek.length ? d3.mean(serviceWeek, (d) => +d.patient_satisfaction) : 0);
    const avgLos = ptCount > 0 ? ptLosSum / ptCount : 0;

    const sched = d3.sum(staffWeekly, (d) => +d.scheduled);
    const pres = d3.sum(staffWeekly, (d) => +d.present);
    const attendanceRate = sched > 0 ? (pres / sched) * 100 : 0;

    const staffMorale = serviceWeek.length ? d3.mean(serviceWeek, (d) => +d.staff_morale) : 0;

    return {
      req, adm, ref, beds, ptCount,
      fulfillmentRate, refusalRate, demandBedRatio,
      satisfaction, avgLos, attendanceRate, staffMorale
    };
  }

  global.BIApp = {
    KPI_TARGETS,
    SERVICE_LABELS,
    EVENT_LABELS,
    ROLE_LABELS,
    PALETTE,
    state,
    fmtInt,
    fmtDec,
    fmtCompact,
    showTooltip,
    moveTooltip,
    hideTooltip,
    styleMinimalAxis,
    drawHorizontalGrid,
    getBoxWidth,
    createChartSVG,
    showEmptyState,
    getFilteredData,
    computeKPIs,
    charts: {}
  };
})(window);
