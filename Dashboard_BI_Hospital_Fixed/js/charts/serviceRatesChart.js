/* ==========================================================================
   serviceRatesChart.js — Tab 1: Pemenuhan (#008272) vs Penolakan (#CBD5E1)
   ==========================================================================
   Fungsi file ini (Grafik 3 di Halaman 1):
   - Menggambar Grouped Bar Chart yang membandingkan persentase pasien diterima vs ditolak
     pada tiap unit layanan terhadap garis horizontal target minimal pemenuhan (51,28%).
   - Mendukung hover tooltip rincian jumlah pasien dan klik batang untuk cross-filter unit.
   ========================================================================== */
(function (app) {
  "use strict";

  app.charts.renderServiceRates = function (onRender) {
    const {
      state, SERVICE_LABELS, KPI_TARGETS, fmtInt, fmtDec,
      showTooltip, moveTooltip, hideTooltip,
      styleMinimalAxis, drawHorizontalGrid, getBoxWidth, createChartSVG, showEmptyState,
      getFilteredData
    } = app;

    const containerSel = "#chart-service-rates";
    const rows = getFilteredData().serviceWeek;
    if (!rows.length) {
      d3.select("#title-service-rates").text("Tidak ada data unit layanan");
      showEmptyState(containerSel);
      return;
    }

    const data = Array.from(
      d3.rollup(
        rows,
        (v) => {
          const req = d3.sum(v, (d) => +d.patients_request);
          const adm = d3.sum(v, (d) => +d.patients_admitted);
          const ref = d3.sum(v, (d) => +d.patients_refused);
          return {
            req, adm, ref,
            fulfill: req ? (adm / req) * 100 : 0,
            refusal: req ? (ref / req) * 100 : 0
          };
        },
        (d) => d.service
      ),
      ([service, v]) => ({ service, label: SERVICE_LABELS[service] || service, ...v })
    ).sort((a, b) => a.fulfill - b.fulfill);

    const lowest = data[0];
    d3.select("#title-service-rates").text(
      `Hanya ${fmtDec(lowest.fulfill, 1)}% Permintaan ${lowest.label} Tertampung (${fmtDec(lowest.refusal, 1)}% Ditolak)`
    );

    const width = getBoxWidth(containerSel, 540);
    const height = 255;
    const margin = { top: 20, right: 16, bottom: 28, left: 40 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = createChartSVG(containerSel, width, height);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x0 = d3.scaleBand().domain(data.map((d) => d.label)).range([0, innerW]).padding(0.3);
    const x1 = d3.scaleBand().domain(["fulfill", "refusal"]).range([0, x0.bandwidth()]).padding(0.12);
    const y = d3.scaleLinear().domain([0, 100]).range([innerH, 0]);

    drawHorizontalGrid(g, y, innerW, 5);

    const bars = [];
    data.forEach((d) => {
      bars.push({ ...d, metric: "fulfill", val: d.fulfill, color: "#008272" });
      bars.push({ ...d, metric: "refusal", val: d.refusal, color: "#CBD5E1" });
    });

    const rectSel = g
      .selectAll("rect.rate-bar")
      .data(bars)
      .join("rect")
      .attr("class", "rate-bar focus-target")
      .attr("x", (d) => x0(d.label) + x1(d.metric))
      .attr("y", (d) => y(d.val))
      .attr("width", x1.bandwidth())
      .attr("height", (d) => innerH - y(d.val))
      .attr("rx", 2)
      .attr("fill", (d) => d.color)
      .on("mouseover", function (event, d) {
        rectSel.style("opacity", 0.3);
        d3.select(this).style("opacity", 1);
        showTooltip(
          event,
          `<div class="tt-head">${d.label}</div>
           <div class="tt-row"><span>Diterima:</span><strong>${fmtDec(d.fulfill, 1)}% (${fmtInt(d.adm)})</strong></div>
           <div class="tt-row"><span>Ditolak:</span><strong>${fmtDec(d.refusal, 1)}% (${fmtInt(d.ref)})</strong></div>
           <div class="tt-note">Klik batang untuk filter unit</div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseout", () => {
        rectSel.style("opacity", 1);
        hideTooltip();
      })
      .on("click", (event, d) => {
        state.service = state.service === d.service ? "ALL" : d.service;
        d3.select("#filter-service").property("value", state.service);
        if (typeof onRender === "function") onRender();
      });

    g.selectAll("text.bar-lbl")
      .data(bars)
      .join("text")
      .attr("x", (d) => x0(d.label) + x1(d.metric) + x1.bandwidth() / 2)
      .attr("y", (d) => y(d.val) - 5)
      .attr("text-anchor", "middle")
      .style("font-family", "IBM Plex Mono, monospace")
      .style("font-size", "10.5px")
      .style("font-weight", "600")
      .style("fill", (d) => (d.metric === "fulfill" ? "#008272" : "#64748B"))
      .text((d) => `${fmtDec(d.val, 0)}%`);

    const tgt = KPI_TARGETS.fulfillmentRate.target;
    g.append("line").attr("class", "threshold-line").attr("x1", 0).attr("x2", innerW).attr("y1", y(tgt)).attr("y2", y(tgt));

    const xAxis = g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x0));
    styleMinimalAxis(xAxis, { hideTicks: true });

    const yAxis = g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5).tickFormat((v) => `${v}%`));
    styleMinimalAxis(yAxis, { hideTicks: true });
  };
})(window.BIApp);
