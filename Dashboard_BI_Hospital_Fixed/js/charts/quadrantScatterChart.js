/* ==========================================================================
   quadrantScatterChart.js — Tab 2: Kuadran Demand/Bed vs Kepuasan (Anti-Overlap)
   Perbaikan UX: hanya memberi label pada titik outlier/fokus agar nol tumpang tindih
   ==========================================================================
   Fungsi file ini (Grafik 4 di Halaman 2):
   - Menggambar Scatter Plot korelasi antara Beban Kapasitas (sumbu X) vs Kepuasan Pasien
     (sumbu Y) untuk setiap kombinasi Unit x Kuartal (16 segmen).
   - Area kanan-bawah diberi latar merah muda lembut (Zona Kritis: Demand/Bed > 1,83x dan
     Kepuasan < 80,37); klik titik langsung memfilter unit dan kuartal sekaligus.
   ========================================================================== */
(function (app) {
  "use strict";

  app.charts.renderQuadrant = function (onRender) {
    const {
      state, SERVICE_LABELS, KPI_TARGETS, fmtInt, fmtDec,
      showTooltip, moveTooltip, hideTooltip,
      styleMinimalAxis, drawHorizontalGrid, getBoxWidth, createChartSVG, showEmptyState,
      getFilteredData
    } = app;

    const containerSel = "#chart-quadrant";
    const { serviceWeek, patientSummary } = getFilteredData();
    if (!serviceWeek.length) {
      d3.select("#title-quadrant").text("Tidak ada data kuadran untuk filter ini");
      showEmptyState(containerSel);
      return;
    }

    const satMap = d3.rollup(
      patientSummary,
      (v) => {
        const n = d3.sum(v, (d) => +d.patient_count);
        const s = d3.sum(v, (d) => +d.sum_satisfaction);
        return n ? s / n : null;
      },
      (d) => `${d.service}|${d.quarter}`
    );

    const points = Array.from(
      d3.rollup(
        serviceWeek,
        (v) => {
          const req = d3.sum(v, (d) => +d.patients_request);
          const beds = d3.sum(v, (d) => +d.available_beds);
          const ref = d3.sum(v, (d) => +d.patients_refused);
          return {
            req, beds, ref,
            ratio: beds ? req / beds : 0,
            satWeekly: d3.mean(v, (d) => +d.patient_satisfaction)
          };
        },
        (d) => `${d.service}|${d.quarter}`
      ),
      ([key, v]) => {
        const [service, quarter] = key.split("|");
        const ptSat = satMap.get(key);
        return {
          service,
          quarter,
          svcLabel: SERVICE_LABELS[service] || service,
          shortLabel: `${service === "emergency" ? "Emer" : service === "general_medicine" ? "GenMed" : service === "surgery" ? "Surg" : "ICU"} ${quarter}`,
          sat: ptSat !== undefined && ptSat !== null ? ptSat : v.satWeekly,
          ...v
        };
      }
    );

    const tgtRatio = KPI_TARGETS.demandBedRatio.target;
    const tgtSat = KPI_TARGETS.satisfaction.target;
    const dangerPts = points.filter((p) => p.ratio > tgtRatio && p.sat < tgtSat);

    d3.select("#title-quadrant").text(
      dangerPts.length
        ? `${dangerPts.length} Segmen Berada di Kuadran Kritis (Beban > 1,83x & Kepuasan < 80,37)`
        : `Sebaran Tekanan Kapasitas vs Kepuasan Pasien (${points.length} Segmen Kuartal)`
    );

    const width = getBoxWidth(containerSel, 540);
    const height = 270;
    const margin = { top: 22, right: 24, bottom: 38, left: 46 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = createChartSVG(containerSel, width, height);
    const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

    const maxX = Math.max(3, d3.max(points, (d) => d.ratio) * 1.1);
    const x = d3.scaleLinear().domain([0, maxX]).nice().range([0, innerW]);
    const y = d3.scaleLinear().domain([72, 85]).range([innerH, 0]);

    drawHorizontalGrid(g, y, innerW, 4);

    // Subtle critical quadrant highlight (bottom-right: high ratio, low satisfaction)
    g.append("rect")
      .attr("x", x(tgtRatio))
      .attr("y", y(tgtSat))
      .attr("width", Math.max(0, innerW - x(tgtRatio)))
      .attr("height", Math.max(0, innerH - y(tgtSat)))
      .attr("fill", "#FDE7E9")
      .attr("opacity", 0.75);

    g.append("text")
      .attr("x", innerW - 6)
      .attr("y", innerH - 8)
      .attr("text-anchor", "end")
      .style("font-size", "10.5px")
      .style("font-weight", "600")
      .style("fill", "#D64550")
      .text("Zona Kritis: Beban Tinggi & Kepuasan Rendah");

    // Threshold crosshairs
    g.append("line").attr("class", "threshold-line").attr("x1", x(tgtRatio)).attr("x2", x(tgtRatio)).attr("y1", 0).attr("y2", innerH);
    g.append("line").attr("class", "threshold-line").attr("x1", 0).attr("x2", innerW).attr("y1", y(tgtSat)).attr("y2", y(tgtSat));

    const dots = g
      .selectAll("circle.q-pt")
      .data(points)
      .join("circle")
      .attr("class", "q-pt focus-target")
      .attr("cx", (d) => x(d.ratio))
      .attr("cy", (d) => y(d.sat))
      .attr("r", (d) => (d.ratio > tgtRatio ? 6.5 : 5))
      .attr("fill", (d) =>
        d.ratio > tgtRatio && d.sat < tgtSat
          ? "#D64550"
          : d.ratio > tgtRatio
          ? "#0078D4"
          : "#94A3B8"
      )
      .attr("stroke", "#FFFFFF")
      .attr("stroke-width", 1.5)
      .on("mouseover", function (event, d) {
        dots.style("opacity", 0.3);
        d3.select(this).style("opacity", 1);
        showTooltip(
          event,
          `<div class="tt-head">${d.svcLabel} &bull; ${d.quarter}</div>
           <div class="tt-row"><span>Demand/Bed:</span><strong>${fmtDec(d.ratio, 2)}x</strong></div>
           <div class="tt-row"><span>Avg Kepuasan:</span><strong>${fmtDec(d.sat, 2)}</strong></div>
           <div class="tt-row"><span>Ditolak:</span><strong>${fmtInt(d.ref)} pasien</strong></div>
           <div class="tt-note">Klik titik untuk filter kuartal &amp; unit ini</div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseout", () => {
        dots.style("opacity", 1);
        hideTooltip();
      })
      .on("click", (event, d) => {
        state.service = d.service;
        state.quarter = d.quarter;
        state.month = "ALL";
        d3.select("#filter-service").property("value", state.service);
        d3.select("#filter-quarter").property("value", state.quarter);
        d3.select("#filter-month").property("value", "ALL");
        if (typeof onRender === "function") onRender();
      });

    // ONLY label spread-out focus/outlier points (ratio > 1.83) with smart vertical offset to prevent dot collisions
    const labeledPts = points.filter((d) => d.ratio > tgtRatio);
    g.selectAll("text.q-lbl")
      .data(labeledPts)
      .join("text")
      .attr("x", (d) => x(d.ratio))
      .attr("y", (d) => (d.quarter === "Q4" ? y(d.sat) + 16 : y(d.sat) - 10))
      .attr("text-anchor", "middle")
      .style("font-size", "10px")
      .style("font-weight", "600")
      .style("fill", "#334155")
      .style("pointer-events", "none")
      .text((d) => d.shortLabel);

    const xAxis = g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(
      d3.axisBottom(x).ticks(6).tickFormat((v) => `${v}x`)
    );
    styleMinimalAxis(xAxis);

    const yAxis = g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(4));
    styleMinimalAxis(yAxis, { hideTicks: true });

    g.append("text")
      .attr("x", innerW / 2)
      .attr("y", innerH + 30)
      .attr("text-anchor", "middle")
      .style("font-size", "11px")
      .style("fill", "#64748B")
      .text("Rasio Permintaan / Kapasitas Bed (x)");
  };
})(window.BIApp);
