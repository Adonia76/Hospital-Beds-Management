/* ==========================================================================
   eventImpactChart.js — Tab 3: Dampak Kejadian Operasional pada Moral Staf
   ==========================================================================
   Fungsi file ini (Grafik 2 di Halaman 3):
   - Menggambar Horizontal Lollipop Chart untuk membandingkan rata-rata Staff Morale pada
     4 kondisi operasional (Donasi, Normal, Wabah Flu, Mogok Kerja) vs target 74,06.
   - Klik titik kejadian langsung memfilter seluruh halaman berdasarkan event tersebut.
   ========================================================================== */
(function (app) {
  "use strict";

  app.charts.renderEventImpact = function (onRender) {
    const {
      state, EVENT_LABELS, KPI_TARGETS, PALETTE, fmtInt, fmtDec,
      showTooltip, moveTooltip, hideTooltip,
      styleMinimalAxis, getBoxWidth, createChartSVG, showEmptyState,
      getFilteredData
    } = app;

    const containerSel = "#chart-event-impact";
    const rows = getFilteredData().serviceWeek;
    if (!rows.length) {
      d3.select("#title-event-impact").text("Tidak ada data event operasional");
      showEmptyState(containerSel);
      return;
    }

    const byEv = Array.from(
      d3.rollup(
        rows,
        (v) => {
          const req = d3.sum(v, (d) => +d.patients_request);
          const ref = d3.sum(v, (d) => +d.patients_refused);
          return {
            count: v.length,
            morale: d3.mean(v, (d) => +d.staff_morale),
            refusalPct: req ? (ref / req) * 100 : 0
          };
        },
        (d) => d.event
      ),
      ([event, v]) => ({ event, label: EVENT_LABELS[event] || event, ...v })
    ).sort((a, b) => b.morale - a.morale);

    const best = byEv[0];
    const worst = byEv[byEv.length - 1];
    d3.select("#title-event-impact").text(
      `Mogok Kerja Menekan Moral Staf ke ${fmtDec(worst.morale, 1)}, Sebaliknya Donasi Mendorong ke ${fmtDec(best.morale, 1)}`
    );

    const width = getBoxWidth(containerSel, 420);
    const height = 285;
    const margin = { top: 28, right: 36, bottom: 30, left: 100 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = createChartSVG(containerSel, width, height);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleLinear().domain([40, 92]).range([0, innerW]);
    const y = d3.scaleBand().domain(byEv.map((d) => d.label)).range([0, innerH]).padding(0.45);

    const tgt = KPI_TARGETS.staffMorale.target;

    // Lollipop stems
    g.selectAll("line.lolli-stem")
      .data(byEv)
      .join("line")
      .attr("x1", x(40))
      .attr("x2", (d) => x(d.morale))
      .attr("y1", (d) => y(d.label) + y.bandwidth() / 2)
      .attr("y2", (d) => y(d.label) + y.bandwidth() / 2)
      .attr("stroke", "#CBD5E1")
      .attr("stroke-width", 2.5);

    // Target vertical line cleanly labeled above top row
    g.append("line").attr("class", "threshold-line").attr("x1", x(tgt)).attr("x2", x(tgt)).attr("y1", -4).attr("y2", innerH);
    g.append("text").attr("class", "threshold-label").attr("x", x(tgt)).attr("y", -9).attr("text-anchor", "middle").text(`Target ≥ ${fmtDec(tgt, 2)}`);

    const dots = g
      .selectAll("circle.lolli-dot")
      .data(byEv)
      .join("circle")
      .attr("class", "lolli-dot focus-target")
      .attr("cx", (d) => x(d.morale))
      .attr("cy", (d) => y(d.label) + y.bandwidth() / 2)
      .attr("r", 7.5)
      .attr("fill", (d) => PALETTE.events[d.event] || "#2563EB")
      .attr("stroke", "#FFFFFF")
      .attr("stroke-width", 1.5)
      .on("mouseover", function (event, d) {
        dots.style("opacity", 0.3);
        d3.select(this).style("opacity", 1);
        showTooltip(
          event,
          `<div class="tt-head">Kondisi: ${d.label}</div>
           <div class="tt-row"><span>Jumlah Observasi:</span><strong>${fmtInt(d.count)} unit-mgg</strong></div>
           <div class="tt-row"><span>Avg Moral Staf:</span><strong>${fmtDec(d.morale, 2)}</strong></div>
           <div class="tt-row"><span>Penolakan Pasien:</span><strong>${fmtDec(d.refusalPct, 1)}%</strong></div>
           <div class="tt-note">Klik titik untuk filter event ini</div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseout", () => {
        dots.style("opacity", 1);
        hideTooltip();
      })
      .on("click", (event, d) => {
        state.event = state.event === d.event ? "ALL" : d.event;
        d3.select("#filter-event").property("value", state.event);
        if (typeof onRender === "function") onRender();
      });

    g.selectAll("text.lolli-val")
      .data(byEv)
      .join("text")
      .attr("x", (d) => x(d.morale) + 12)
      .attr("y", (d) => y(d.label) + y.bandwidth() / 2 + 4)
      .style("font-size", "11.5px")
      .style("font-weight", "700")
      .style("fill", "#0F172A")
      .text((d) => fmtDec(d.morale, 1));

    const xAxis = g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x).ticks(5));
    styleMinimalAxis(xAxis);

    const yAxis = g.append("g").attr("class", "axis").call(d3.axisLeft(y));
    styleMinimalAxis(yAxis, { hideTicks: true });
  };
})(window.BIApp);
