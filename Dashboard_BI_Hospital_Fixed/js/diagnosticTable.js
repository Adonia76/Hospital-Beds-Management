/* ==========================================================================
   diagnosticTable.js — Tab 3: Panel Kualitas Data, Tabel Diagnostik & Modal Drill-Down
   ==========================================================================
   Fungsi file ini (khusus Halaman 3 - Detail & Diagnostik):
   1. renderDataQualityPanel(): Menampilkan tabel hasil audit integrasi antar-tabel
      (dq_integration.csv) serta penjelasan anomali 17 minggu kehadiran staf bernilai 0%.
   2. openWeekServiceDrilldown(): Membuka jendela pop-up (Modal Drill-Down) ketika salah
      satu baris tabel diklik untuk melihat rincian SDM per peran & sampel usia pasien.
   3. renderDiagnosticTable(): Merender tabel mingguan yang bisa dicari (search), diurutkan
      (sort per kolom), dibatasi jumlah barisnya (Top 15 / Top 50 / Semua), dan diberi badge aksi.
   ========================================================================== */
(function (app) {
  "use strict";

  app.renderDataQualityPanel = function () {
    const raw = app.state.raw;
    const panel = d3.select("#dq-audit-panel");
    if (!raw || !panel.node()) return;

    const dqInt = raw.dqIntegration || [];
    const dqAtt = raw.dqAttendance || [];
    const zeroWeeks = dqAtt.filter((d) => +d.is_recorded === 0).map((d) => `W${d.week}`);

    panel.html(`
      <div class="card-header" style="margin-bottom:6px;display:flex;justify-content:space-between;align-items:flex-start;">
        <div>
          <h3 class="insight-title">Audit Kualitas Data &amp; Integrasi Antar-Tabel (Sinkron ETL)</h3>
          <p class="panel-sub">Hasil pemeriksaan kunci penghubung (<em>dq_integration.csv</em>) dan kekosongan pencatatan presensi staf (<em>dq_attendance_week.csv</em>).</p>
        </div>
        <span class="pill pill-focus">Integrasi Level 3</span>
      </div>
      <div class="dq-grid">
        <div class="dq-box">
          <h4>1. Pemeriksaan Integrasi &amp; Match Rate</h4>
          <table class="dq-mini-table">
            <thead>
              <tr><th>Pemeriksaan Relasi</th><th>Cocok / Total</th><th>Match Rate</th><th>Catatan ETL</th></tr>
            </thead>
            <tbody>
              ${dqInt.map((r) => `
                <tr>
                  <td><strong>${r.check}</strong></td>
                  <td>${app.fmtInt(r.matched)} / ${app.fmtInt(r.total)}</td>
                  <td><span class="pill ${+r.match_rate_pct === 100 ? "pill-ok" : "pill-warn"}">${app.fmtDec(r.match_rate_pct, 1)}%</span></td>
                  <td>${r.note}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
        <div class="dq-box">
          <h4>2. Anomali Pencatatan Kehadiran Staf (17 Minggu Bernilai 0%)</h4>
          <p style="margin:0 0 8px;font-size:12px;color:#475569;">
            Sebanyak <strong>17 dari 52 minggu</strong> (setiap minggu kelipatan 3) mencatat kehadiran <strong>0%</strong> untuk seluruh 126 staf.
            Jika dihitung rata-rata penuh, kehadiran terbaca <strong>59,98%</strong>; namun pada <strong>35 minggu yang tercatat aktif</strong>, kehadirannya mencapai <strong>89,12%</strong>.
          </p>
          <div style="font-size:11px;color:#64748B;">
            <strong>Minggu tidak tercatat (is_recorded = 0):</strong><br/>
            <span style="display:inline-block;margin-top:4px;line-height:1.6;">${zeroWeeks.join(", ")}</span>
          </div>
        </div>
      </div>
    `);
  };

  app.openWeekServiceDrilldown = function (week, service) {
    const { state, SERVICE_LABELS, EVENT_LABELS, ROLE_LABELS, fmtDec, fmtInt } = app;
    const modal = document.getElementById("bi-drilldown-modal");
    if (!modal || !state.raw) return;

    const sw = (state.raw.serviceWeek || []).find((d) => +d.week === +week && d.service === service);
    if (!sw) return;

    const staffRows = (state.raw.staffWeekly || []).filter((d) => +d.week === +week && d.service === service);
    const ptRows = (state.raw.patientSummary || []).filter((d) => +d.week === +week && d.service === service);

    document.getElementById("bi-modal-title").textContent =
      `Drill-Down: ${SERVICE_LABELS[service] || service} — Minggu ke-${week} (${sw.month_name} ${sw.quarter})`;
    document.getElementById("bi-modal-subtitle").innerHTML =
      `Mulai Minggu: <strong>${sw.week_start}</strong> &bull; Event: <span class="pill pill-muted">${EVENT_LABELS[sw.event] || sw.event}</span>`;

    const body = document.getElementById("bi-modal-body");
    const staffHtml = staffRows.length
      ? staffRows.map((s) => {
          const pct = (+s.attendance_rate * 100);
          return `
            <div style="margin-bottom:8px;">
              <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px;">
                <strong>${ROLE_LABELS[s.role] || s.role}</strong>
                <span>${s.present}/${s.scheduled} hadir (<strong>${fmtDec(pct, 1)}%</strong>)</span>
              </div>
              <div class="kpi-bar-track"><div class="kpi-bar-fill" style="width:${Math.min(100, pct)}%;background:${pct >= 67.26 ? "#10B981" : "#2563EB"};"></div></div>
            </div>
          `;
        }).join("")
      : `<p style="font-size:12px;color:#64748B;">Tidak ada data staf pada minggu ini.</p>`;

    const ptHtml = ptRows.length
      ? `<table class="dq-mini-table">
          <thead><tr><th>Kelompok Usia</th><th>Pasien</th><th>Avg Kepuasan</th><th>Avg LOS</th></tr></thead>
          <tbody>
            ${ptRows.map((p) => `
              <tr>
                <td><strong>${p.age_group} Tahun</strong></td>
                <td>${p.patient_count} pasien</td>
                <td>${fmtDec(p.avg_satisfaction, 1)}</td>
                <td>${fmtDec(p.avg_los, 1)} hari</td>
              </tr>
            `).join("")}
          </tbody>
        </table>`
      : `<p style="font-size:12px;color:#64748B;">Tidak ada sampel pasien rawat inap pada unit &amp; minggu ini.</p>`;

    body.innerHTML = `
      <div class="bi-modal-grid">
        <div class="bi-mini-stat"><span>Tempat Tidur</span><strong>${fmtInt(sw.available_beds)}</strong></div>
        <div class="bi-mini-stat"><span>Permintaan</span><strong>${fmtInt(sw.patients_request)}</strong></div>
        <div class="bi-mini-stat"><span>Diterima (${fmtDec(+sw.fulfillment_rate * 100, 1)}%)</span><strong style="color:#059669;">${fmtInt(sw.patients_admitted)}</strong></div>
        <div class="bi-mini-stat"><span>Ditolak (${fmtDec(+sw.refusal_rate * 100, 1)}%)</span><strong style="color:#DC2626;">${fmtInt(sw.patients_refused)}</strong></div>
        <div class="bi-mini-stat"><span>Demand / Bed</span><strong>${fmtDec(sw.demand_capacity_ratio, 2)}x</strong></div>
        <div class="bi-mini-stat"><span>Moral Staf</span><strong>${sw.staff_morale}</strong></div>
      </div>
      <div class="dq-box" style="margin-bottom:12px;">
        <h4>Kehadiran SDM per Peran (fact_staff_weekly_agg)</h4>
        ${staffHtml}
      </div>
      <div class="dq-box">
        <h4>Sampel Demografi Pasien (fact_patient_stay)</h4>
        ${ptHtml}
      </div>
    `;

    modal.classList.add("open");
  };

  app.renderDiagnosticTable = function () {
    const { state, SERVICE_LABELS, EVENT_LABELS, fmtInt, fmtDec, getFilteredData } = app;
    let rows = [...getFilteredData().serviceWeek];
    const q = state.tableSearch.toLowerCase();

    if (q) {
      rows = rows.filter((d) =>
        `w${d.week}`.includes(q) ||
        (d.month_name || "").toLowerCase().includes(q) ||
        (SERVICE_LABELS[d.service] || d.service).toLowerCase().includes(q) ||
        (EVENT_LABELS[d.event] || d.event).toLowerCase().includes(q)
      );
    }

    const { key, dir } = state.tableSort;
    rows.sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      if (typeof av === "number" || !isNaN(+av)) {
        return dir === "asc" ? +av - +bv : +bv - +av;
      }
      return dir === "asc"
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });

    const totalFiltered = rows.length;
    if (state.tableLimit !== "ALL") {
      rows = rows.slice(0, +state.tableLimit);
    }

    const tbody = d3.select("#diagnostic-table tbody");
    tbody.html("");

    rows.forEach((d) => {
      const refPct = +d.refusal_rate * 100;
      const ratio = +d.demand_capacity_ratio;
      const statusBadge =
        ratio > 3
          ? `<span class="pill pill-alert">Relokasi Bed</span>`
          : refPct > 48.72
          ? `<span class="pill pill-warn">Evaluasi Kapasitas</span>`
          : `<span class="pill pill-ok">Terkendali</span>`;

      const tr = tbody.append("tr").on("click", () => app.openWeekServiceDrilldown(d.week, d.service));
      tr.append("td").text(`W${d.week}`);
      tr.append("td").text(d.month_name);
      tr.append("td").html(`<span class="pill ${d.service === "emergency" ? "pill-focus" : "pill-muted"}">${SERVICE_LABELS[d.service] || d.service}</span>`);
      tr.append("td").html(`<span class="pill ${d.event === "strike" ? "pill-alert" : d.event === "flu" ? "pill-warn" : d.event === "donation" ? "pill-ok" : "pill-muted"}">${EVENT_LABELS[d.event] || d.event}</span>`);
      tr.append("td").text(fmtInt(d.available_beds));
      tr.append("td").text(fmtInt(d.patients_request));
      tr.append("td").text(fmtInt(d.patients_admitted));
      tr.append("td").text(fmtInt(d.patients_refused));
      tr.append("td").style("font-weight", "600").style("color", refPct > 50 ? "#DC2626" : "#0F172A").text(`${fmtDec(refPct, 1)}%`);
      tr.append("td").text(`${fmtDec(ratio, 2)}x`);
      tr.append("td").text(d.staff_morale);
      tr.append("td").html(statusBadge);
    });

    d3.select("#table-meta-info").text(
      `Menampilkan ${fmtInt(rows.length)} dari ${fmtInt(totalFiltered)} baris mingguan terfilter. Klik salah satu baris untuk membuka detail SDM & pasien.`
    );
  };
})(window.BIApp);
