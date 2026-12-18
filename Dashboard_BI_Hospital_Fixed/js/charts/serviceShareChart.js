/* ==========================================================================
   serviceShareChart.js — Tab 1: Ranked Horizontal Bar Pangsa Permintaan Unit
   Menggantikan Donut generik agar perbandingan akurat (FT Visual Vocabulary)
   ==========================================================================
   Fungsi file ini (Grafik 2 di Halaman 1):
   - Mengurutkan pangsa permintaan pasien dari unit terbesar (Emergency 45,9%) ke terkecil.
   - Menerapkan Power BI Cross-Highlighting: saat satu unit diklik, keempat unit tetap
     tampil tetapi unit yang tidak dipilih diredupkan (opacity 0.3) sementara KPI & grafik
     lain ikut terfilter ke unit tersebut.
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
    const [wMin, wMax] = state.weekRange;
    // Keep all 4 units visible so clicking a unit applies Power BI cross-highlighting (opacity 0.3)
    const rows = (state.raw?.serviceWeek || []).filter((d) => {
      if (state.quarter !== "ALL" && d.quarter !== state.quarter) return false;
      if (state.month !== "ALL" && +d.month !== +state.month) return false;
      if (state.event !== "ALL" && d.event !== state.event) return false;
      if (+d.week < wMin || +d.week > wMax) return false;
      return true;
    });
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
    const focusItem = state.service !== "ALL" ? (bySvc.find((d) => d.service === state.service) || bySvc[0]) : bySvc[0];
    const focusPct = totalReq ? (focusItem.req / totalReq) * 100 : 0;

    d3.select("#title-service-share").text(
      `${focusItem.label} Menyerap ${fmtDec(focusPct, 1)}% dari ${fmtInt(totalReq)} Permintaan Pasien`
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
        if (state.service !== "ALL") return d.service === state.service ? "#0078D4" : "#CBD5E1";
        return i === 0 ? "#0078D4" : "#CBD5E1";
      })
      .style("opacity", (d) => (state.service === "ALL" || d.service === state.service ? 1 : 0.3))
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
           <div class="tt-note">Klik batang untuk cross-filter unit ini</div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseout", () => {
        bars.style("opacity", (d) => (state.service === "ALL" || d.service === state.service ? 1 : 0.3));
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
      .style("font-weight", (d, i) => {
        if (state.service !== "ALL") return d.service === state.service ? "600" : "500";
        return i === 0 ? "600" : "500";
      })
      .style("fill", (d, i) => {
        if (state.service !== "ALL") return d.service === state.service ? "#0078D4" : "#605E5C";
        return i === 0 ? "#0078D4" : "#605E5C";
      })
      .style("opacity", (d) => (state.service === "ALL" || d.service === state.service ? 1 : 0.45))
      .text((d) => {
        const pct = totalReq ? (d.req / totalReq) * 100 : 0;
        return `${fmtInt(d.req)} (${fmtDec(pct, 1)}%)`;
      });

    const yAxis = g.append("g").attr("class", "axis").call(d3.axisLeft(y));
    styleMinimalAxis(yAxis, { hideTicks: true });
  };
})(window.BIApp);
