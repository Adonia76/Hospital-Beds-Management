/* ==========================================================================
   serviceShareChart.js — Tab 1: Ranked Horizontal Bar Pangsa Permintaan Unit
   Menggantikan Donut generik agar perbandingan akurat (FT Visual Vocabulary)
   ========================================================================== */
(function (app) {
  "use strict";

  app.charts.renderServiceShare = function (onRender) {
    const {
      state, SERVICE_LABELS, fmtInt, fmtDec,
      showTooltip, moveTooltip, hideTooltip,
      styleMinimalAxis, getBoxWidth, createChartSVG, showEmptyState, getFilteredData
    } = app;

    const containerSel = "#chart-service-share";
    const rows = getFilteredData().serviceWeek;
    if (!rows.length) {
      d3.select("#title-service-share").text("Tidak ada data permintaan unit");
      showEmptyState(containerSel);
      return;
    }

    const bySvc = Array.from(
      d3.rollup(
        rows,
        (v) => ({
          req: d3.sum(v, (d) => +d.patients_request),
          ref: d3.sum(v, (d) => +d.patients_refused),
          beds: d3.sum(v, (d) => +d.available_beds)
        }),
        (d) => d.service
      ),
      ([service, v]) => ({ service, label: SERVICE_LABELS[service] || service, ...v })
    ).sort((a, b) => b.req - a.req);

    const totalReq = d3.sum(bySvc, (d) => d.req);
    const top = bySvc[0];
    const topPct = totalReq ? (top.req / totalReq) * 100 : 0;

    d3.select("#title-service-share").text(
      `${top.label} Menyerap ${fmtDec(topPct, 1)}% dari ${fmtInt(totalReq)} Permintaan Pasien`
    );

    const width = getBoxWidth(containerSel, 440);
    const height = 275;
    const margin = { top: 18, right: 92, bottom: 24, left: 118 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = createChartSVG(containerSel, width, height);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleLinear().domain([0, d3.max(bySvc, (d) => d.req) || 100]).nice().range([0, innerW]);
    const y = d3.scaleBand().domain(bySvc.map((d) => d.label)).range([0, innerH]).padding(0.36);

    const bars = g
      .selectAll("rect.sh-bar")
      .data(bySvc)
      .join("rect")
      .attr("class", "sh-bar focus-target")
      .attr("x", 0)
      .attr("y", (d) => y(d.label))
      .attr("width", (d) => x(d.req))
      .attr("height", y.bandwidth())
      .attr("rx", 2)
      .attr("fill", (d, i) => {
        if (state.service !== "ALL") return d.service === state.service ? "#0F4C81" : "#CBD5E1";
        return i === 0 ? "#0F4C81" : "#CBD5E1";
      })
      .on("mouseover", function (event, d) {
        bars.style("opacity", 0.3);
        d3.select(this).style("opacity", 1);
        const pct = totalReq ? (d.req / totalReq) * 100 : 0;
        showTooltip(
          event,
          `<div class="tt-head">${d.label}</div>
           <div class="tt-row"><span>Permintaan:</span><strong>${fmtInt(d.req)} (${fmtDec(pct, 1)}%)</strong></div>
           <div class="tt-row"><span>Ditolak:</span><strong>${fmtInt(d.ref)} pasien</strong></div>
           <div class="tt-row"><span>Kapasitas Bed:</span><strong>${fmtInt(d.beds)} slot</strong></div>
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

    // Direct inline count + share label
    g.selectAll("text.sh-val")
      .data(bySvc)
      .join("text")
      .attr("x", (d) => x(d.req) + 6)
      .attr("y", (d) => y(d.label) + y.bandwidth() / 2 + 4)
      .style("font-family", "IBM Plex Mono, monospace")
      .style("font-size", "11px")
      .style("font-weight", (d, i) => (i === 0 ? "600" : "500"))
      .style("fill", (d, i) => (i === 0 ? "#0F4C81" : "#52525B"))
      .text((d) => {
        const pct = totalReq ? (d.req / totalReq) * 100 : 0;
        return `${fmtInt(d.req)} (${fmtDec(pct, 1)}%)`;
      });

    const yAxis = g.append("g").attr("class", "axis").call(d3.axisLeft(y));
    styleMinimalAxis(yAxis, { hideTicks: true });
  };
})(window.BIApp);
