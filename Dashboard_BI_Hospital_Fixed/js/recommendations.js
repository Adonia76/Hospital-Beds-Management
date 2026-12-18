/* ==========================================================================
   recommendations.js — Ringkasan Situasi & Rekomendasi Alami (Tanpa Kartu AI)
   ==========================================================================
   Fungsi file ini:
   - Mengisi kotak "Rekomendasi Prioritas" di kanan atas kanvas secara dinamis.
   - Mencari unit layanan dengan penolakan pasien tertinggi pada cakupan filter aktif,
     lalu menampilkan saran tindakan manajerial (misalnya relokasi bed fleksibel atau
     penyiagaan kapasitas saat gelombang puncak).
   ========================================================================== */
(function (app) {
  "use strict";

  app.renderRecommendations = function (filtered, kpi) {
    const { SERVICE_LABELS, fmtDec, KPI_TARGETS } = app;
    const box = d3.select("#recommendation-strip");
    if (!box.node()) return;

    const topCap = Array.from(
      d3.rollup(
        filtered.serviceWeek,
        (v) => ({
          req: d3.sum(v, (d) => +d.patients_request),
          ref: d3.sum(v, (d) => +d.patients_refused),
          beds: d3.sum(v, (d) => +d.available_beds)
        }),
        (d) => d.service
      ),
      ([svc, v]) => ({
        svc,
        label: SERVICE_LABELS[svc] || svc,
        ratio: v.beds ? v.req / v.beds : 0,
        refPct: v.req ? (v.ref / v.req) * 100 : 0,
        ref: v.ref
      })
    ).sort((a, b) => b.ref - a.ref)[0];

    if (!topCap) {
      box.html("<strong>Catatan Situasi:</strong> Data tidak tersedia untuk kombinasi filter ini.");
      return;
    }

    if (kpi.refusalRate > KPI_TARGETS.refusalRate.target) {
      box.html(
        `<strong>Rekomendasi Prioritas:</strong> Unit <strong>${topCap.label}</strong> mencatat penolakan tertinggi (${fmtDec(topCap.refPct, 1)}%; rasio ${fmtDec(topCap.ratio, 2)}x). ` +
        `Relokasi tempat tidur fleksibel dari Surgery/ICU dan siagakan kapasitas ekstra pada periode puncak (Q1 &amp; Des).`
      );
    } else {
      box.html(
        `<strong>Status Operasional:</strong> Pemenuhan pada cakupan ini mencapai <strong>${fmtDec(kpi.fulfillmentRate, 1)}%</strong> (memenuhi target &ge; 51,28%). ` +
        `Fokus selanjutnya adalah menjaga kepuasan kelompok usia 60+ dan stabilitas moral staf.`
      );
    }
  };
})(window.BIApp);
