/* ==========================================================================
   patientAgeChart.js — Tab 2: Kepuasan Pasien & LOS per Unit x Kelompok Usia
   ==========================================================================
   Fungsi file ini (Grafik 3 di Halaman 2):
   - Menggambar Grouped Bar Chart dua dimensi (Unit Layanan x 4 Kelompok Usia).
   - Dilengkapi tombol switcher untuk beralih antara metrik "Skor Kepuasan" (dibandingkan
     garis target 80,37) dan "Lama Rawat (LOS)" dalam satuan hari.
   ========================================================================== */
(function (app) {
  "use strict";

  app.charts.renderPatientAge = function (onRender) {
    const {
      state, SERVICE_LABELS, KPI_TARGETS, PALETTE, fmtInt, fmtDec,
      showTooltip, moveTooltip, hideTooltip,
      styleMinimalAxis, drawHorizontalGrid, getBoxWidth, createChartSVG, showEmptyState,
      getFilteredData
    } = app;

    const containerSel = "#chart-patient-age";
    const rows = getFilteredData().patientSummary;
    if (!rows.length) {
      d3.select("#title-patient-age").text("Tidak ada data pasien untuk segmen ini");
      showEmptyState(containerSel);
      return;
    }

    const services = ["emergency", "general_medicine", "surgery", "ICU"].filter((s) =>
      rows.some((r) => r.service === s)
    );
    const ages = ["0-17", "18-39", "40-59", "60+"];
    const isSat = state.patientMetric === "satisfaction";

    const cells = [];
    services.forEach((s) => {
      ages.forEach((ag) => {
        const sub = rows.filter((r) => r.service === s && String(r.age_group) === ag);
        const count = d3.sum(sub, (d) => +d.patient_count);
        if (count > 0) {
          const avgSat = d3.sum(sub, (d) => +d.sum_satisfaction) / count;
          const avgLos = d3.sum(sub, (d) => +d.sum_los) / count;
          cells.push({
            service: s,
            svcLabel: SERVICE_LABELS[s] || s,
            ageGroup: ag,
            count,
            avgSat,
            avgLos,
            val: isSat ? avgSat : avgLos
          });
        }
      });
    });

    if (isSat) {
      const lowest = cells.reduce((a, b) => (b.val < a.val ? b : a), cells[0]);
      d3.select("#title-patient-age").text(
        `Kepuasan Terendah pada Pasien ${lowest.ageGroup} Tahun di ${lowest.svcLabel} (Skor ${fmtDec(lowest.val, 2)})`
      );
    } else {
      const highest = cells.reduce((a, b) => (b.val > a.val ? b : a), cells[0]);
      d3.select("#title-patient-age").text(
        `Rata-rata Lama Rawat Terpanjang pada ${highest.svcLabel} Usia ${highest.ageGroup} (${fmtDec(highest.val, 1)} Hari)`
      );
    }

    const width = getBoxWidth(containerSel, 540);
    const height = 270;
    const margin = { top: 22, right: 16, bottom: 30, left: 40 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = createChartSVG(containerSel, width, height);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x0 = d3.scaleBand().domain(services.map((s) => SERVICE_LABELS[s] || s)).range([0, innerW]).padding(0.22);
    const x1 = d3.scaleBand().domain(ages).range([0, x0.bandwidth()]).padding(0.08);
    const y = d3.scaleLinear().domain(isSat ? [70, 86] : [0, 10]).range([innerH, 0]);

    drawHorizontalGrid(g, y, innerW, 4);

    const bars = g
      .selectAll("rect.pa-bar")
      .data(cells)
      .join("rect")
      .attr("class", "pa-bar focus-target")
      .attr("x", (d) => x0(d.svcLabel) + x1(d.ageGroup))
      .attr("y", (d) => y(d.val))
      .attr("width", x1.bandwidth())
      .attr("height", (d) => innerH - y(d.val))
      .attr("rx", 3)
      .attr("fill", (d) => PALETTE.ages[d.ageGroup] || "#94A3B8")
      .on("mouseover", function (event, d) {
        bars.style("opacity", 0.3);
        d3.select(this).style("opacity", 1);
        showTooltip(
          event,
          `<div class="tt-head">${d.svcLabel} &bull; Usia ${d.ageGroup} th</div>
           <div class="tt-row"><span>Sampel Pasien:</span><strong>${fmtInt(d.count)} pasien</strong></div>
           <div class="tt-row"><span>Avg Kepuasan:</span><strong>${fmtDec(d.avgSat, 2)}</strong></div>
           <div class="tt-row"><span>Avg Lama Rawat:</span><strong>${fmtDec(d.avgLos, 2)} hari</strong></div>
           <div class="tt-note">Klik batang untuk filter usia ${d.ageGroup}</div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseout", () => {
        bars.style("opacity", 1);
        hideTooltip();
      })
      .on("click", (event, d) => {
        state.ageGroup = state.ageGroup === d.ageGroup ? "ALL" : d.ageGroup;
        d3.select("#filter-age").property("value", state.ageGroup);
        if (typeof onRender === "function") onRender();
      });

    if (isSat) {
      const tgt = KPI_TARGETS.satisfaction.target;
      g.append("line")
        .attr("class", "threshold-line")
        .attr("x1", 0)
        .attr("x2", innerW)
        .attr("y1", y(tgt))
        .attr("y2", y(tgt));
    }

    const xAxis = g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x0));
    styleMinimalAxis(xAxis, { hideTicks: true });

    const yAxis = g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(4));
    styleMinimalAxis(yAxis, { hideTicks: true });
  };
})(window.BIApp);
