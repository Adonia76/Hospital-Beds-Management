# Dashboard BI Operasional Rumah Sakit — Rumah Sakit X

Proyek Tugas Besar mata kuliah **Business Intelligence (Kelas B — Kelompok 3)** dengan tema *"Dari Data ke Keputusan: Merancang Solusi BI dan Dashboard Interaktif dengan D3.js"*.

- **Organisasi (Asumsi Skenario):** Rumah Sakit X (Fiktif) — Bidang Pelayanan Kesehatan (4 unit layanan: `emergency`, `surgery`, `general_medicine`, dan `ICU`)
- **Live Dashboard (GitHub Pages):** *(menyusul)*

---

## Tim Penyusun & Peran

| Anggota | Nama Lengkap | NIM | Peran Utama | Tanggung Jawab / Review |
| :---: | :--- | :---: | :--- | :--- |
| 1 | Firni Fauziah Ramadhini | 10231038 | Business Analyst dan Ketua Proyek | Penanggung jawab Fase 1 dan Fase 2 |
| 2 | Shabrina Putri Az-Zahra | 10241066 | Data Engineer dan Data Modeler | Validasi kelayakan dataset dan kolom sumber |
| 3 | Marchelino Senduk Kaunang | 10241040 | Dashboard Developer | Meninjau kelayakan KPI dibangun di D3.js |
| 4 | Adonia Azarya Tamalonggehe | 10231007 | UX Designer dan Penguji Kegunaan | Meninjau keterbacaan KPI dan kebutuhan pengguna |

---

## Sumber Dataset & Lisensi

- **Dataset:** *Hospital Beds Management*
- **Link Kaggle:** https://www.kaggle.com/datasets/jaderz/hospital-beds-management
- **Pemilik:** Weiwei Zhu
- **Periode Data:**
  - `patients.csv` (1.000 baris, 7 kolom): `arrival_date` `2025-01-02` s.d. `2025-12-31`, `departure_date` `2025-01-06` s.d. `2026-01-13`
  - `services_weekly.csv` (208 baris, 10 kolom): `week` 1–52, `month` 1–12 (4 layanan × 52 minggu, tanpa kolom tahun)
  - `staff.csv` (110 baris, 4 kolom): daftar staf berdasarkan layanan dan peran
  - `staff_schedule.csv` (6.552 baris, 6 kolom): `week` 1–52 (126 ID staf unik)

> **Catatan Data:** `services_weekly.csv` menjadi tabel utama analisis permintaan, penerimaan, penolakan, kapasitas tempat tidur, kepuasan mingguan, dan *morale* staf. Data hasil pembersihan/agregasi untuk dashboard D3.js dijaga berukuran ≤ 10 MB agar tetap ringan di peramban.

---

## KPI Utama yang Dipantau

1. **Admission Fulfillment Rate** *(Hasil)* — `(Σ patients_admitted ÷ Σ patients_request) × 100%` | Baseline: `43,36%` → Target: `≥ 51,28%`
2. **Patient Refusal Rate** *(Hasil)* — `(Σ patients_refused ÷ Σ patients_request) × 100%` | Baseline: `56,64%` → Target: `≤ 48,72%`
3. **Average Patient Satisfaction** *(Hasil)* — `AVG(patients.satisfaction)` | Baseline: `79,60` → Target: `≥ 80,37`
4. **Staff Attendance Rate** *(Pendorong)* — `(Σ present ÷ jumlah catatan jadwal) × 100%` | Baseline: `59,98%` → Target: `≥ 67,26%`
5. **Average Staff Morale** *(Pendorong)* — `AVG(services_weekly.staff_morale)` | Baseline: `72,57` → Target: `≥ 74,06`
6. **Demand-to-Bed Capacity Ratio** *(Pendorong / Indikator Kapasitas)* — `Σ patients_request ÷ Σ available_beds` | Baseline: `2,14x` → Target: `≤ 1,83x`
