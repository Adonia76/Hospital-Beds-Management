/* ==========================================================================
   staffHeatmapChart.js — Tab 3: Heatmap Kehadiran Staf (Unit x Peran x Bulan)
   Perbaikan UX: margin kiri lebar (anti-terpotong), skala biru lembut, responsif thd mode 35/52 mgg
   ==========================================================================
   Fungsi file ini (Grafik 1 di Halaman 3):
   - Menggambar matriks 12 baris (Unit x Peran) x 12 kolom (Jan-Des) = 144 sel kehadiran staf.
   - Dilengkapi filter peran (Semua, Doctor, Nurse, Nursing Asst.) dan otomatis menyesuaikan
     skala warna saat sakelar "Hanya 35 minggu tercatat" aktif di slicer kiri.
   - Klik salah satu sel langsung memfilter dashboard ke unit dan bulan tersebut.
   ========================================================================== */
(function (app) {
  "use strict";

  app.charts.renderStaffHeatmap = function (onRender) {
    const {
      state, SERVICE_LABELS, ROLE_LABELS, fmtInt, fmtDec,
      showTooltip, moveTooltip, hideTooltip,
      styleMinimalAxis, getBoxWidth, createChartSVG, showEmptyState,
      getFilteredData
    } = app;

    const containerSel = "#chart-staff-heatmap";
    const rows = getFilteredData().staffWeekly;
    if (!rows.length) {
      d3.select("#title-staff-heatmap").text("Tidak ada data kehadiran staf untuk filter ini");
      showEmptyState(containerSel);
      return;
    }

    const months = Array.from(
      d3.rollup(rows, (v) => v[0].month_name, (d) => +d.month)
    )
      .sort((a, b) => a[0] - b[0])
      .map(([m, name]) => ({ m, name }));

    const rowKeys = Array.from(
      new Set(rows.map((d) => `${d.service}|${d.role}`))
    ).sort();

    const cells = [];
    rowKeys.forEach((rk) => {
      const [svc, role] = rk.split("|");
      const rowLabel = `${SERVICE_LABELS[svc] || svc} • ${ROLE_LABELS[role] || role}`;
      months.forEach((mo) => {
        const sub = rows.filter((d) => d.service === svc && d.role === role && +d.month === mo.m);
        const sched = d3.sum(sub, (d) => +d.scheduled);
        const pres = d3.sum(sub, (d) => +d.present);
        if (sched > 0) {
          cells.push({
            rk,
            rowLabel,
            service: svc,
            role,
            month: mo.m,
            monthName: mo.name,
            sched,
            pres,
            rate: (pres / sched) * 100
          });
        }
      });
    });

    const overallRate = d3.sum(cells, (d) => d.pres) / (d3.sum(cells, (d) => d.sched) || 1) * 100;
    const minCell = cells.reduce((a, b) => (b.rate < a.rate ? b : a), cells[0]);

    d3.select("#title-staff-heatmap").text(
      state.recordedOnly
        ? `Kehadiran Aktual (35 Minggu Tercatat) Stabil Tinggi di ${fmtDec(overallRate, 1)}% — Anomali Ada pada Data 0%`
        : `Kehadiran Staf Rata-rata ${fmtDec(overallRate, 1)}% (Terendah ${minCell.rowLabel} di ${minCell.monthName}: ${fmtDec(minCell.rate, 0)}%)`
    );

    const width = getBoxWidth(containerSel, 720);
    const height = Math.max(220, rowKeys.length * 26 + 64);
    const margin = { top: 24, right: 16, bottom: 26, left: 205 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = createChartSVG(containerSel, width, height);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const yLabels = rowKeys.map((rk) => {
      const [svc, role] = rk.split("|");
      return `${SERVICE_LABELS[svc] || svc} • ${ROLE_LABELS[role] || role}`;
    });

    const x = d3.scaleBand().domain(months.map((d) => d.name)).range([0, innerW]).padding(0.08);
    const y = d3.scaleBand().domain(yLabels).range([0, innerH]).padding(0.12);

    const domainRange = state.recordedOnly ? [75, 98] : [35, 78];
    const colorScale = d3
      .scaleLinear()
      .domain([domainRange[0], (domainRange[0] + domainRange[1]) / 2, domainRange[1]])
      .range(["#F3F2F1", "#71AFE5", "#0078D4"])
      .clamp(true);

    const cellG = g
      .selectAll("g.hm-cell")
      .data(cells)
      .join("g")
      .attr("class", "hm-cell focus-target")
      .attr("transform", (d) => `translate(${x(d.monthName)},${y(d.rowLabel)})`)
      .on("mouseover", function (event, d) {
        cellG.style("opacity", 0.3);
        d3.select(this).style("opacity", 1);
        showTooltip(
          event,
          `<div class="tt-head">${d.rowLabel} &bull; ${d.monthName}</div>
           <div class="tt-row"><span>Kehadiran:</span><strong>${fmtDec(d.rate, 1)}%</strong></div>
           <div class="tt-row"><span>Hadir / Jadwal:</span><strong>${fmtInt(d.pres)} / ${fmtInt(d.sched)} shift</strong></div>
           <div class="tt-note">Klik sel untuk filter unit &amp; bulan ini</div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseout", () => {
        cellG.style("opacity", 1);
        hideTooltip();
      })
      .on("click", (event, d) => {
        const same = state.service === d.service && +state.month === d.month;
        if (same) {
          state.service = "ALL";
          state.month = "ALL";
        } else {
          state.service = d.service;
          state.month = String(d.month);
          state.quarter = "ALL";
        }
        d3.select("#filter-service").property("value", state.service);
        d3.select("#filter-month").property("value", state.month);
        d3.select("#filter-quarter").property("value", state.quarter);
        if (typeof onRender === "function") onRender();
      });

    cellG
      .append("rect")
      .attr("width", x.bandwidth())
      .attr("height", y.bandwidth())
      .attr("rx", 3)
      .attr("fill", (d) => colorScale(d.rate));

    cellG
      .append("text")
      .attr("x", x.bandwidth() / 2)
      .attr("y", y.bandwidth() / 2 + 3.5)
      .attr("text-anchor", "middle")
      .style("font-size", "10px")
      .style("font-weight", "600")
      .style("fill", (d) => (d.rate > (domainRange[0] + domainRange[1]) * 0.56 ? "#FFFFFF" : "#0F172A"))
      .text((d) => `${Math.round(d.rate)}%`);

    const xAxis = g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x));
    styleMinimalAxis(xAxis, { hideTicks: true });

    const yAxis = g.append("g").attr("class", "axis").call(d3.axisLeft(y));
    styleMinimalAxis(yAxis, { hideTicks: true });

    // Top mini legend scale
    const leg = svg.append("g").attr("transform", `translate(${width - 175}, 8)`);
    leg.append("text").attr("x", 0).attr("y", 9).style("font-size", "10px").style("fill", "#64748B").text(`${domainRange[0]}%`);
    const gradColors = ["#F3F2F1", "#C7E0F4", "#71AFE5", "#106EBE", "#005A9E"];
    gradColors.forEach((col, idx) => {
      leg.append("rect").attr("x", 28 + idx * 18).attr("y", 1).attr("width", 18).attr("height", 9).attr("fill", col);
    });
    leg.append("text").attr("x", 122).attr("y", 9).style("font-size", "10px").style("fill", "#64748B").text(`${domainRange[1]}%+`);
  };
})(window.BIApp);
