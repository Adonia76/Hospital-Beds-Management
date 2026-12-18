/* ==========================================================================
   weeklyTrendChart.js — Tab 1: Tren Mingguan + Direct Labels & Anotasi D3
   ==========================================================================
   Fungsi file ini (Grafik 1 di Halaman 1):
   - Menggambar Multi-Series Line Chart sepanjang 52 minggu (dapat berganti 4 mode:
     Volume, Rasio %, Kepuasan & Moral, Demand/Bed) dengan label langsung di ujung garis.
   - Menampilkan garis penanda event (Flu/Strike/Donation) dan anotasi titik puncak (W5).
   - Menyediakan D3 BrushX (seret area grafik untuk memilih rentang minggu W1-W52) serta
     crosshair tooltip saat kursor digeser sepanjang sumbu waktu.
   ========================================================================== */
(function (app) {
  "use strict";

  const MODES = {
    volume: {
      yFormat: (d) => app.fmtCompact(d),
      series: [
        { key: "request",  label: "Permintaan", color: "#0078D4" },
        { key: "refused",  label: "Ditolak",    color: "#D64550" },
        { key: "admitted", label: "Diterima",   color: "#008272" }
      ]
    },
    rates: {
      yDomain: [0, 100],
      yFormat: (d) => `${d}%`,
      series: [
        { key: "fulfillmentRate", label: "Pemenuhan", color: "#008272" },
        { key: "refusalRate",     label: "Penolakan", color: "#D64550" }
      ]
    },
    quality: {
      yDomain: [40, 100],
      yFormat: (d) => String(d),
      series: [
        { key: "satisfaction", label: "Kepuasan", color: "#0078D4" },
        { key: "morale",       label: "Moral",    color: "#008272" }
      ]
    },
    ratio: {
      yFormat: (d) => `${app.fmtDec(d, 1)}x`,
      series: [
        { key: "demandBed", label: "Demand/Bed", color: "#0078D4" }
      ]
    }
  };

  app.charts.renderWeeklyTrend = function (onRender) {
    const {
      state, PALETTE, EVENT_LABELS, fmtInt, fmtDec,
      showTooltip, moveTooltip, hideTooltip,
      styleMinimalAxis, drawHorizontalGrid, getBoxWidth, createChartSVG, showEmptyState,
      getFilteredData
    } = app;

    const containerSel = "#chart-weekly-trend";
    const rows = getFilteredData(true).serviceWeek;
    if (!rows.length) {
      d3.select("#title-weekly-trend").text("Tidak ada data tren untuk filter ini");
      showEmptyState(containerSel);
      return;
    }

    const weekly = Array.from(
      d3.rollup(
        rows,
        (v) => {
          const req = d3.sum(v, (d) => +d.patients_request);
          const adm = d3.sum(v, (d) => +d.patients_admitted);
          const ref = d3.sum(v, (d) => +d.patients_refused);
          const beds = d3.sum(v, (d) => +d.available_beds);
          const evPriority = ["strike", "flu", "donation", "none"];
          const ev = evPriority.find((e) => v.some((x) => x.event === e)) || "none";
          return {
            monthName: v[0].month_name,
            request: req,
            admitted: adm,
            refused: ref,
            beds,
            fulfillmentRate: req ? (adm / req) * 100 : 0,
            refusalRate: req ? (ref / req) * 100 : 0,
            satisfaction: d3.mean(v, (d) => +d.patient_satisfaction),
            morale: d3.mean(v, (d) => +d.staff_morale),
            demandBed: beds ? req / beds : 0,
            event: ev
          };
        },
        (d) => +d.week
      ),
      ([week, val]) => ({ week, ...val })
    ).sort((a, b) => a.week - b.week);

    const [wMin, wMax] = state.weekRange;
    const inRange = weekly.filter((d) => d.week >= wMin && d.week <= wMax);
    const activeSet = inRange.length ? inRange : weekly;
    const peak = activeSet.reduce((a, b) => (b.refused > a.refused ? b : a), activeSet[0]);
    d3.select("#title-weekly-trend").text(
      `Penolakan Tertinggi Terjadi di Minggu ke-${peak.week} (${peak.monthName}) Sebanyak ${fmtInt(peak.refused)} Pasien`
    );

    const mode = MODES[state.trendMetric] || MODES.volume;

    // Interactive legend toggles
    const leg = d3.select("#legend-weekly-trend");
    leg.html("");
    mode.series.forEach((s) => {
      const hidden = state.hiddenSeries.has(s.key);
      const item = leg
        .append("span")
        .attr("class", `legend-item-toggle ${hidden ? "muted" : ""}`)
        .on("click", () => {
          if (state.hiddenSeries.has(s.key)) state.hiddenSeries.delete(s.key);
          else if (mode.series.filter((x) => !state.hiddenSeries.has(x.key)).length > 1) {
            state.hiddenSeries.add(s.key);
          }
          app.charts.renderWeeklyTrend(onRender);
        });
      item.append("i").attr("class", "dot").style("background", s.color);
      item.append("span").text(s.label);
    });

    const visibleSeries = mode.series.filter((s) => !state.hiddenSeries.has(s.key));
    const width = getBoxWidth(containerSel, 760);
    const height = 275;
    const margin = { top: 24, right: 78, bottom: 26, left: 42 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = createChartSVG(containerSel, width, height);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleLinear().domain(d3.extent(weekly, (d) => d.week)).range([0, innerW]);
    if (weekly.length === 1) x.domain([weekly[0].week - 1, weekly[0].week + 1]);

    const yMaxVal = d3.max(weekly, (d) => d3.max(visibleSeries, (s) => d[s.key])) || 100;
    const yDom = mode.yDomain ? mode.yDomain : [0, yMaxVal * 1.15];
    const y = d3.scaleLinear().domain(yDom).nice().range([innerH, 0]);

    drawHorizontalGrid(g, y, innerW, 5);

    if (state.showEvents) {
      const evWeeks = weekly.filter((d) => d.event !== "none");
      g.selectAll(".ev-band")
        .data(evWeeks)
        .join("line")
        .attr("x1", (d) => x(d.week))
        .attr("x2", (d) => x(d.week))
        .attr("y1", 0)
        .attr("y2", innerH)
        .attr("stroke", (d) => PALETTE.events[d.event])
        .attr("stroke-width", 1)
        .attr("stroke-opacity", 0.32)
        .attr("stroke-dasharray", "2,3");
    }

    visibleSeries.forEach((s) => {
      const lineGen = d3
        .line()
        .x((d) => x(d.week))
        .y((d) => y(d[s.key]))
        .curve(d3.curveMonotoneX);

      g.append("path")
        .datum(weekly)
        .attr("fill", "none")
        .attr("stroke", s.color)
        .attr("stroke-width", s.key === "request" || visibleSeries.length === 1 ? 2.3 : 1.75)
        .attr("d", lineGen);
    });

    // Direct end-of-line labels (Financial Times editorial style)
    const lastPt = weekly[weekly.length - 1];
    if (lastPt && weekly.length > 2) {
      const labelPts = visibleSeries
        .map((s) => ({ label: s.label, color: s.color, yPos: y(lastPt[s.key]) }))
        .sort((a, b) => a.yPos - b.yPos);

      for (let i = 1; i < labelPts.length; i++) {
        if (labelPts[i].yPos - labelPts[i - 1].yPos < 13) {
          labelPts[i].yPos = labelPts[i - 1].yPos + 13;
        }
      }

      labelPts.forEach((lp) => {
        g.append("text")
          .attr("x", x(lastPt.week) + 7)
          .attr("y", lp.yPos + 3.5)
          .style("font-size", "11px")
          .style("font-weight", "600")
          .style("fill", lp.color)
          .text(lp.label);
      });
    }

    // Editorial SVG Peak Callout Annotation (volume mode)
    if (state.trendMetric === "volume" && weekly.length > 10) {
      const pkMetric = visibleSeries.some((s) => s.key === "request") ? "request" : visibleSeries[0].key;
      const pkX = x(peak.week);
      const pkY = y(peak[pkMetric]);
      const alignRight = peak.week > 38;
      const dx = alignRight ? -16 : 16;

      g.append("circle")
        .attr("cx", pkX)
        .attr("cy", pkY)
        .attr("r", 4)
        .attr("fill", "#D64550")
        .attr("stroke", "#FFFFFF")
        .attr("stroke-width", 1.5);

      g.append("line")
        .attr("x1", pkX)
        .attr("y1", pkY - 4)
        .attr("x2", pkX + dx)
        .attr("y2", Math.max(8, pkY - 14))
        .attr("stroke", "#71717A")
        .attr("stroke-width", 1);

      g.append("text")
        .attr("x", pkX + dx + (alignRight ? -4 : 4))
        .attr("y", Math.max(10, pkY - 12))
        .attr("text-anchor", alignRight ? "end" : "start")
        .style("font-size", "10.5px")
        .style("font-weight", "600")
        .style("fill", "#18181B")
        .text(`Puncak W${peak.week}: ${fmtInt(peak.refused)} ditolak${peak.event !== "none" ? ` (${EVENT_LABELS[peak.event]})` : ""}`);
    }

    const brush = d3
      .brushX()
      .extent([[0, 0], [innerW, innerH]])
      .on("end", (event) => {
        if (!event.sourceEvent) return;
        if (!event.selection) state.weekRange = [1, 52];
        else {
          const [x0, x1] = event.selection;
          const a = Math.max(1, Math.round(x.invert(x0)));
          const b = Math.min(52, Math.round(x.invert(x1)));
          state.weekRange = a <= b ? [a, b] : [b, a];
        }
        if (typeof onRender === "function") onRender();
      });

    const brushG = g.append("g").attr("class", "brush").call(brush);
    if (wMin !== 1 || wMax !== 52) brushG.call(brush.move, [x(wMin), x(wMax)]);

    const crosshair = g.append("line").attr("y1", 0).attr("y2", innerH).attr("stroke", "#94A3B8").attr("stroke-width", 1).style("opacity", 0).style("pointer-events", "none");
    const bisect = d3.bisector((d) => d.week).left;

    brushG.select(".overlay")
      .on("mousemove", function (event) {
        const [mx] = d3.pointer(event);
        const wg = x.invert(mx);
        const idx = Math.min(weekly.length - 1, Math.max(0, bisect(weekly, wg)));
        const d0 = weekly[Math.max(0, idx - 1)];
        const d1 = weekly[idx];
        const pt = !d0 ? d1 : !d1 ? d0 : (wg - d0.week > d1.week - wg ? d1 : d0);
        if (!pt) return;

        crosshair.attr("x1", x(pt.week)).attr("x2", x(pt.week)).style("opacity", 1);
        const rowsHtml = visibleSeries
          .map((s) => {
            const val = s.key === "demandBed"
              ? `${fmtDec(pt[s.key], 2)}x`
              : s.key.includes("Rate")
              ? `${fmtDec(pt[s.key], 1)}%`
              : s.key === "satisfaction" || s.key === "morale"
              ? fmtDec(pt[s.key], 1)
              : fmtInt(pt[s.key]);
            return `<div class="tt-row"><span>${s.label}:</span><strong>${val}</strong></div>`;
          })
          .join("");

        showTooltip(
          event,
          `<div class="tt-head">Minggu ke-${pt.week} (${pt.monthName})</div>
           ${rowsHtml}
           ${pt.event !== "none" ? `<div class="tt-row"><span>Event:</span><strong>${EVENT_LABELS[pt.event]}</strong></div>` : ""}
           <div class="tt-note">Seret area grafik untuk memilih rentang minggu</div>`
        );
      })
      .on("mouseleave", () => {
        crosshair.style("opacity", 0);
        hideTooltip();
      });

    const xAxis = g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(
      d3.axisBottom(x).ticks(12).tickFormat((w) => `W${w}`)
    );
    styleMinimalAxis(xAxis);

    const yAxis = g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5).tickFormat(mode.yFormat));
    styleMinimalAxis(yAxis, { hideTicks: true });
  };
})(window.BIApp);
