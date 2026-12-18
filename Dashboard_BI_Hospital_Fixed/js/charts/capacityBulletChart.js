/* ==========================================================================
   capacityBulletChart.js — Tab 1: Rasio Demand/Bed (Coral Risk vs Slate)
   ==========================================================================
   Fungsi file ini (Grafik 4 di Halaman 1):
   - Menggambar Horizontal Ratio/Bullet Bar untuk membandingkan beban permintaan pasien
     terhadap jumlah tempat tidur tersedia (Demand/Bed Ratio) di tiap unit.
   - Garis vertikal putus-putus menandai ambang batas <= 1,83x; unit yang melebihi batas
     (Emergency 5,23x) otomatis disorot merah (#D64550).
   ========================================================================== */
(function (app) {
  "use strict";

  app.charts.renderCapacityBullet = function (onRender) {
    const {
      state, SERVICE_LABELS, KPI_TARGETS, fmtInt, fmtDec,
      showTooltip, moveTooltip, hideTooltip,
      styleMinimalAxis, getBoxWidth, createChartSVG, showEmptyState,
      getFilteredData
    } = app;

    const containerSel = "#chart-capacity-bullet";
    const rows = getFilteredData().serviceWeek;
    if (!rows.length) {
      d3.select("#title-capacity-bullet").text("Tidak ada data kapasitas tempat tidur");
      showEmptyState(containerSel);
      return;
    }

    const data = Array.from(
      d3.rollup(
        rows,
        (v) => {
          const req = d3.sum(v, (d) => +d.patients_request);
          const beds = d3.sum(v, (d) => +d.available_beds);
          return { req, beds, ratio: beds ? req / beds : 0 };
        },
        (d) => d.service
      ),
      ([service, v]) => ({ service, label: SERVICE_LABELS[service] || service, ...v })
    ).sort((a, b) => b.ratio - a.ratio);

    const top = data[0];
    d3.select("#title-capacity-bullet").text(
      `Tekanan Kapasitas ${top.label} Mencapai ${fmtDec(top.ratio, 2)}x Lipat Tempat Tidur Tersedia`
    );

    const width = getBoxWidth(containerSel, 540);
    const height = 255;
    const margin = { top: 24, right: 54, bottom: 26, left: 118 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = createChartSVG(containerSel, width, height);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const maxX = Math.max(2.5, d3.max(data, (d) => d.ratio) * 1.12);
    const x = d3.scaleLinear().domain([0, maxX]).nice().range([0, innerW]);
    const y = d3.scaleBand().domain(data.map((d) => d.label)).range([0, innerH]).padding(0.36);

    g.selectAll("rect.track")
      .data(data)
      .join("rect")
      .attr("x", 0)
      .attr("y", (d) => y(d.label))
      .attr("width", innerW)
      .attr("height", y.bandwidth())
      .attr("rx", 2)
      .attr("fill", "#FAF9F8");

    const tgt = KPI_TARGETS.demandBedRatio.target;
    const bars = g
      .selectAll("rect.cap-bar")
      .data(data)
      .join("rect")
      .attr("class", "cap-bar focus-target")
      .attr("x", 0)
      .attr("y", (d) => y(d.label))
      .attr("width", (d) => x(d.ratio))
      .attr("height", y.bandwidth())
      .attr("rx", 2)
      .attr("fill", (d) => (d.ratio > tgt ? "#D64550" : "#CBD5E1"))
      .on("mouseover", function (event, d) {
        bars.style("opacity", 0.3);
        d3.select(this).style("opacity", 1);
        showTooltip(
          event,
          `<div class="tt-head">${d.label}</div>
           <div class="tt-row"><span>Permintaan:</span><strong>${fmtInt(d.req)} pasien</strong></div>
           <div class="tt-row"><span>Kapasitas Bed:</span><strong>${fmtInt(d.beds)} bed</strong></div>
           <div class="tt-row"><span>Rasio Beban:</span><strong>${fmtDec(d.ratio, 2)}x</strong></div>
           <div class="tt-note">Klik batang untuk filter unit ini</div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseout", () => {
        bars.style("opacity", 1);
        hideTooltip();
      })
      .on("click", (event, d) => {
        state.service = state.service === d.service ? "ALL" : d.service;
        d3.select("#filter-service").property("value", state.service);
        if (typeof onRender === "function") onRender();
      });

    g.selectAll("text.cap-val")
      .data(data)
      .join("text")
      .attr("x", (d) => x(d.ratio) + 6)
      .attr("y", (d) => y(d.label) + y.bandwidth() / 2 + 4)
      .style("font-family", "IBM Plex Mono, monospace")
      .style("font-size", "11px")
      .style("font-weight", "600")
      .style("fill", (d) => (d.ratio > tgt ? "#D64550" : "#52525B"))
      .text((d) => `${fmtDec(d.ratio, 2)}x`);

    g.append("line").attr("class", "threshold-line").attr("x1", x(tgt)).attr("x2", x(tgt)).attr("y1", -4).attr("y2", innerH);
    g.append("text").attr("class", "threshold-label").attr("x", x(tgt)).attr("y", -9).attr("text-anchor", "middle").text(`Ambang ≤ ${fmtDec(tgt, 2)}x`);

    const xAxis = g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(
      d3.axisBottom(x).ticks(5).tickFormat((v) => `${v}x`)
    );
    styleMinimalAxis(xAxis);

    const yAxis = g.append("g").attr("class", "axis").call(d3.axisLeft(y));
    styleMinimalAxis(yAxis, { hideTicks: true });
  };
})(window.BIApp);
