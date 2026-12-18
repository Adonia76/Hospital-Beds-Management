/* ==========================================================================
   agePieChart.js — Tab 2: Komposisi Pasien Rawat Inap per Kelompok Usia
   ==========================================================================
   Fungsi file ini (Grafik 2 di Halaman 2):
   - Menggambar Donut Chart khusus untuk 4 kategori kelompok usia (0-17, 18-39, 40-59, 60+)
     dari sampel 1.000 pasien di tabel fact_patient_stay.
   - Angka total sampel ditampilkan di tengah donut; klik segmen atau legenda untuk
     memfilter seluruh dashboard berdasarkan kelompok usia tersebut.
   ========================================================================== */
(function (app) {
  "use strict";

  app.charts.renderAgePie = function (onRender) {
    const {
      state, PALETTE, fmtInt, fmtDec,
      showTooltip, moveTooltip, hideTooltip,
      getBoxWidth, createChartSVG, showEmptyState, getFilteredData
    } = app;

    const containerSel = "#chart-age-pie";
    const rows = getFilteredData().patientSummary;
    if (!rows.length) {
      d3.select("#title-age-pie").text("Tidak ada data pasien untuk filter ini");
      showEmptyState(containerSel);
      return;
    }

    const order = ["0-17", "18-39", "40-59", "60+"];
    const byAge = Array.from(
      d3.rollup(
        rows,
        (v) => {
          const count = d3.sum(v, (d) => +d.patient_count);
          const sumSat = d3.sum(v, (d) => +d.sum_satisfaction);
          return { count, avgSat: count ? sumSat / count : 0 };
        },
        (d) => String(d.age_group)
      ),
      ([ageGroup, v]) => ({ ageGroup, ...v })
    ).sort((a, b) => order.indexOf(a.ageGroup) - order.indexOf(b.ageGroup));

    const totalPt = d3.sum(byAge, (d) => d.count);
    const dominant = byAge.reduce((a, b) => (b.count > a.count ? b : a), byAge[0]);
    const domPct = totalPt ? (dominant.count / totalPt) * 100 : 0;

    d3.select("#title-age-pie").text(
      `Kelompok Usia ${dominant.ageGroup} Tahun Mendominasi Rawat Inap (${fmtDec(domPct, 1)}% dari ${fmtInt(totalPt)} Pasien)`
    );

    const width = getBoxWidth(containerSel, 420);
    const height = 280;
    const svg = createChartSVG(containerSel, width, height);

    const radius = Math.min(width * 0.46, height * 0.78) / 2;
    const cx = Math.min(width * 0.34, radius + 24);
    const cy = height / 2;
    const g = svg.append("g").attr("transform", `translate(${cx},${cy})`);

    const pie = d3.pie().value((d) => d.count).sort(null);
    const arc = d3.arc().innerRadius(radius * 0.56).outerRadius(radius);

    const slices = g
      .selectAll("path")
      .data(pie(byAge))
      .join("path")
      .attr("class", "focus-target")
      .attr("d", arc)
      .attr("fill", (d) => PALETTE.ages[d.data.ageGroup] || "#94A3B8")
      .attr("stroke", "#FFFFFF")
      .attr("stroke-width", 2)
      .on("mouseover", function (event, d) {
        slices.style("opacity", 0.3);
        d3.select(this).style("opacity", 1);
        const pct = totalPt ? (d.data.count / totalPt) * 100 : 0;
        showTooltip(
          event,
          `<div class="tt-head">Usia ${d.data.ageGroup} Tahun</div>
           <div class="tt-row"><span>Jumlah Sampel:</span><strong>${fmtInt(d.data.count)} (${fmtDec(pct, 1)}%)</strong></div>
           <div class="tt-row"><span>Avg Kepuasan:</span><strong>${fmtDec(d.data.avgSat, 2)}</strong></div>
           <div class="tt-note">Klik segmen untuk filter kelompok usia</div>`
        );
      })
      .on("mousemove", moveTooltip)
      .on("mouseout", () => {
        slices.style("opacity", 1);
        hideTooltip();
      })
      .on("click", (event, d) => {
        state.ageGroup = state.ageGroup === d.data.ageGroup ? "ALL" : d.data.ageGroup;
        d3.select("#filter-age").property("value", state.ageGroup);
        if (typeof onRender === "function") onRender();
      });

    g.append("text")
      .attr("text-anchor", "middle")
      .attr("y", -4)
      .style("font-size", "18px")
      .style("font-weight", "700")
      .style("fill", "#0F172A")
      .text(fmtInt(totalPt));

    g.append("text")
      .attr("text-anchor", "middle")
      .attr("y", 14)
      .style("font-size", "11px")
      .style("fill", "#64748B")
      .text("Sampel Pasien");

    const legX = cx + radius + 22;
    const legG = svg.append("g").attr("transform", `translate(${legX}, ${cy - byAge.length * 16})`);
    byAge.forEach((d, i) => {
      const pct = totalPt ? (d.count / totalPt) * 100 : 0;
      const row = legG
        .append("g")
        .attr("class", "focus-target")
        .attr("transform", `translate(0, ${i * 34})`)
        .on("click", () => {
          state.ageGroup = state.ageGroup === d.ageGroup ? "ALL" : d.ageGroup;
          d3.select("#filter-age").property("value", state.ageGroup);
          if (typeof onRender === "function") onRender();
        });

      row.append("rect").attr("width", 10).attr("height", 10).attr("rx", 2).attr("y", 2).attr("fill", PALETTE.ages[d.ageGroup]);
      row.append("text").attr("x", 16).attr("y", 10).style("font-size", "12px").style("font-weight", "600").style("fill", "#0F172A").text(`Usia ${d.ageGroup} th`);
      row.append("text").attr("x", 16).attr("y", 24).style("font-size", "11px").style("fill", "#64748B").text(`${fmtInt(d.count)} (${fmtDec(pct, 1)}%)`);
    });
  };
})(window.BIApp);
