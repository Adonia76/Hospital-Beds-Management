/* ==========================================================================
   monthlyGapChart.js — Tab 2: Kapasitas Tempat Tidur vs Pasien Ditolak Bulanan
   Aturan Desain: #CBD5E1 pembanding Bed, #D64550 fokus Pasien Ditolak
   ==========================================================================
   Fungsi file ini (Grafik 1 di Halaman 2):
   - Menggambar Grouped Bar bulanan (Jan-Des) untuk membandingkan total slot tempat tidur
     tersedia vs jumlah pasien ditolak dan mengisolasi bulan krisis (puncak Jan: 1.495).
   - Klik batang bulan langsung menyaring seluruh halaman ke bulan kalender tersebut.
   ========================================================================== */
(function (app) {
  "use strict";

  app.charts.renderMonthlyGap = function (onRender) {
    const {
      state, fmtInt, fmtCompact,
      showTooltip, moveTooltip, hideTooltip,
      styleMinimalAxis, drawHorizontalGrid, getBoxWidth, createChartSVG, showEmptyState,
      getFilteredData
    } = app;

    const containerSel = "#chart-monthly-gap";
    const rows = getFilteredData().serviceWeek;
    if (!rows.length) {
      d3.select("#title-monthly-gap").text("Tidak ada data kapasitas bulanan");
      showEmptyState(containerSel);
      return;
    }

    const monthly = Array.from(
      d3.rollup(
        rows,
        (v) => ({
          monthName: v[0].month_name,
          beds: d3.sum(v, (d) => +d.available_beds),
          refused: d3.sum(v, (d) => +d.patients_refused),
          request: d3.sum(v, (d) => +d.patients_request)
        }),
        (d) => +d.month
      ),
      ([month, v]) => ({ month, ...v })
    ).sort((a, b) => a.month - b.month);

    const worst = monthly.reduce((a, b) => (b.refused > a.refused ? b : a), monthly[0]);
    d3.select("#title-monthly-gap").text(
      `Penolakan Memuncak pada ${worst.monthName} (${fmtInt(worst.refused)} Pasien Ditolak vs ${fmtInt(worst.beds)} Kapasitas Bed)`
    );

    const width = getBoxWidth(containerSel, 680);
    const height = 280;
    const margin = { top: 18, right: 18, bottom: 28, left: 46 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = createChartSVG(containerSel, width, height);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x0 = d3.scaleBand().domain(monthly.map((d) => d.monthName)).range([0, innerW]).padding(0.24);
    const x1 = d3.scaleBand().domain(["beds", "refused"]).range([0, x0.bandwidth()]).padding(0.12);
    const maxY = d3.max(monthly, (d) => Math.max(d.beds, d.refused)) || 100;
    const y = d3.scaleLinear().domain([0, maxY * 1.14]).nice().range([innerH, 0]);

    drawHorizontalGrid(g, y, innerW, 5);

    const flatBars = [];
    monthly.forEach((d) => {
      flatBars.push({ ...d, type: "beds", val: d.beds, color: "#CBD5E1" });
      flatBars.push({ ...d, type: "refused", val: d.refused, color: "#D64550" });
    });

    const bars = g
      .selectAll("rect.mgap-bar")
      .data(flatBars)
      .join("rect")
      .attr("class", "mgap-bar focus-target")
      .attr("x", (d) => x0(d.monthName) + x1(d.type))
      .attr("y", (d) => y(d.val))
      .attr("width", x1.bandwidth())
      .attr("height", (d) => innerH - y(d.val))
      .attr("rx", 3)
      .attr("fill", (d) => d.color)
      .on("mouseover", function (event, d) {
        bars.style("opacity", 0.3);
        d3.select(this).style("opacity", 1);
        showTooltip(
          event,
          `<div class="tt-head">Bulan ${d.monthName}</div>
           <div class="tt-row"><span>Kapasitas Bed:</span><strong>${fmtInt(d.beds)}</strong></div>
           <div class="tt-row"><span>Pasien Ditolak:</span><strong>${fmtInt(d.refused)}</strong></div>
           <div class="tt-row"><span>Total Permintaan:</span><strong>${fmtInt(d.request)}</strong></div>
           <div class="tt-note">Klik batang untuk filter bulan ${d.monthName}</div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseout", () => {
        bars.style("opacity", 1);
        hideTooltip();
      })
      .on("click", (event, d) => {
        state.month = +state.month === d.month ? "ALL" : String(d.month);
        if (state.month !== "ALL") state.quarter = "ALL";
        d3.select("#filter-month").property("value", state.month);
        d3.select("#filter-quarter").property("value", state.quarter);
        if (typeof onRender === "function") onRender();
      });

    const xAxis = g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x0));
    styleMinimalAxis(xAxis, { hideTicks: true });

    // Direct peak annotation on worst month
    if (worst && monthly.length > 2) {
      const px = x0(worst.monthName) + x1("refused") + x1.bandwidth() / 2;
      const py = y(worst.refused);
      const isRightSide = worst.month >= 10;
      g.append("text")
        .attr("x", isRightSide ? px - 14 : px + 14)
        .attr("y", py + 11)
        .attr("text-anchor", isRightSide ? "end" : "start")
        .style("font-size", "10.5px")
        .style("font-weight", "600")
        .style("fill", "#D64550")
        .text(`Puncak ${worst.monthName}: ${fmtInt(worst.refused)} ditolak`);
    }

    const yAxis = g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5).tickFormat(fmtCompact));
    styleMinimalAxis(yAxis, { hideTicks: true });
  };
})(window.BIApp);
