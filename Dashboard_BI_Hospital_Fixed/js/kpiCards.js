/* ==========================================================================
   kpiCards.js — Strip 6 KPI Tipografis Bersih (Tanpa Bar & Pill Berlebihan)
   ========================================================================== */
(function (app) {
  "use strict";

  app.renderKPICards = function (kpi, onTabSwitch) {
    const { KPI_TARGETS, fmtInt, fmtDec, showTooltip, moveTooltip, hideTooltip, state } = app;
    const container = d3.select("#kpi-cards");
    container.html("");

    const cards = [
      {
        title: "Tingkat Pemenuhan",
        valueText: `${fmtDec(kpi.fulfillmentRate, 2)}%`,
        target: KPI_TARGETS.fulfillmentRate,
        rawVal: kpi.fulfillmentRate,
        diffText: `${kpi.fulfillmentRate - KPI_TARGETS.fulfillmentRate.target >= 0 ? "+" : ""}${fmtDec(kpi.fulfillmentRate - KPI_TARGETS.fulfillmentRate.target, 1)} pp`,
        context: `${fmtInt(kpi.adm)} dari ${fmtInt(kpi.req)} permintaan`,
        targetTab: "executive",
        tip: "Persentase permintaan pasien yang diterima terhadap total permintaan."
      },
      {
        title: "Tingkat Penolakan",
        valueText: `${fmtDec(kpi.refusalRate, 2)}%`,
        target: KPI_TARGETS.refusalRate,
        rawVal: kpi.refusalRate,
        diffText: `${kpi.refusalRate - KPI_TARGETS.refusalRate.target >= 0 ? "+" : ""}${fmtDec(kpi.refusalRate - KPI_TARGETS.refusalRate.target, 1)} pp`,
        context: `${fmtInt(kpi.ref)} pasien ditolak`,
        targetTab: "executive",
        tip: "Persentase permintaan yang terpaksa ditolak akibat kapasitas penuh."
      },
      {
        title: "Rasio Beban / Bed",
        valueText: `${fmtDec(kpi.demandBedRatio, 2)}x`,
        target: KPI_TARGETS.demandBedRatio,
        rawVal: kpi.demandBedRatio,
        diffText: `${kpi.demandBedRatio - KPI_TARGETS.demandBedRatio.target >= 0 ? "+" : ""}${fmtDec(kpi.demandBedRatio - KPI_TARGETS.demandBedRatio.target, 2)}x`,
        context: `${fmtInt(kpi.beds)} slot tempat tidur`,
        targetTab: "executive",
        tip: "Rasio volume permintaan pasien dibanding jumlah tempat tidur tersedia."
      },
      {
        title: "Kepuasan Pasien",
        valueText: fmtDec(kpi.satisfaction, 2),
        target: KPI_TARGETS.satisfaction,
        rawVal: kpi.satisfaction,
        diffText: `${kpi.satisfaction - KPI_TARGETS.satisfaction.target >= 0 ? "+" : ""}${fmtDec(kpi.satisfaction - KPI_TARGETS.satisfaction.target, 2)}`,
        context: `ALOS ${fmtDec(kpi.avgLos, 1)} hari (n=${fmtInt(kpi.ptCount)})`,
        targetTab: "analytical",
        tip: "Skor rata-rata kepuasan pasien rawat inap (skala 0–100)."
      },
      {
        title: state.recordedOnly ? "Kehadiran (35 Mgg)" : "Kehadiran Staf",
        valueText: `${fmtDec(kpi.attendanceRate, 2)}%`,
        target: KPI_TARGETS.attendanceRate,
        rawVal: kpi.attendanceRate,
        diffText: `${kpi.attendanceRate - KPI_TARGETS.attendanceRate.target >= 0 ? "+" : ""}${fmtDec(kpi.attendanceRate - KPI_TARGETS.attendanceRate.target, 1)} pp`,
        context: state.recordedOnly ? "Minggu tercatat aktif" : "Tercatat bersih: 89,12%",
        targetTab: "diagnostic",
        tip: "Persentase presensi tenaga medis. Catatan: 17 minggu kelipatan 3 tercatat 0%."
      },
      {
        title: "Moral Staf",
        valueText: fmtDec(kpi.staffMorale, 2),
        target: KPI_TARGETS.staffMorale,
        rawVal: kpi.staffMorale,
        diffText: `${kpi.staffMorale - KPI_TARGETS.staffMorale.target >= 0 ? "+" : ""}${fmtDec(kpi.staffMorale - KPI_TARGETS.staffMorale.target, 2)}`,
        context: "Rentang normal ~73,1",
        targetTab: "diagnostic",
        tip: "Rata-rata indeks moral staf mingguan (turun tajam saat mogok kerja)."
      }
    ];

    cards.forEach((c) => {
      const ok = c.target.dir === "up" ? c.rawVal >= c.target.target : c.rawVal <= c.target.target;
      const gap = Math.abs(c.rawVal - c.target.target);
      const isNear = !ok && ((c.target.dir === "up" && gap <= 2) || (c.target.dir === "down" && gap <= 0.35));
      const cls = ok ? "is-ok" : isNear ? "is-warn" : "is-critical";

      const cell = container.append("div").attr("class", `kpi-cell ${cls}`);
      cell
        .on("mouseover", (event) => {
          showTooltip(
            event,
            `<div class="tt-head">${c.title}</div>
             <div>${c.tip}</div>
             <div class="tt-note">Klik untuk membuka halaman terkait.</div>`
          );
        })
        .on("mousemove", moveTooltip)
        .on("mouseout", hideTooltip)
        .on("click", () => {
          if (typeof onTabSwitch === "function") onTabSwitch(c.targetTab);
        });

      cell.append("div").attr("class", "kpi-label").text(c.title);
      cell.append("div").attr("class", "kpi-number").text(c.valueText);

      const trow = cell.append("div").attr("class", "kpi-target-row");
      trow.append("span").text(`Target ${c.target.label}`);
      trow.append("span").attr("class", `kpi-diff ${ok ? "good" : "bad"}`).text(c.diffText);

      cell.append("div").attr("class", "kpi-context").text(c.context);
    });
  };
})(window.BIApp);
