# Pipeline ETL dan Data Modeling

Folder ini berisi skrip pemrosesan data yang terpisah dari dashboard D3.js (dikelola oleh Data Engineer dan Data Modeler).

## Tugas Utama di Folder Ini
1. Membaca dataset mentah **Hospital Beds Management** dari `../data/raw/` (`patients.csv`, `services_weekly.csv`, `staff.csv`, `staff_schedule.csv`; tidak di-push ke GitHub).
2. Melakukan *data profiling*, pembersihan, dan *feature engineering*: hapus data pribadi (nama pasien), standarisasi tipe data, buat `length_of_stay`, `age_group`, `week`, `refusal_rate`, `demand_capacity_ratio`.
3. Menjaga *grain* tiga tabel fakta (kunjungan pasien, layanan-minggu, staf-minggu) agar tidak saling di-join dan tidak terjadi *double counting* atau *fan-out*.
4. Mengekspor star schema (3 tabel fakta, 4 dimensi) ke `../data/processed/` dalam format CSV dengan total ukuran jauh di bawah 10 MB (saat ini sekitar 0,25 MB).
5. Menyediakan `kpi_summary.csv` sebagai nilai acuan uji akurasi 6 KPI dashboard, serta dua tabel panel kualitas data (`dq_attendance_week.csv`, `dq_integration.csv`).

## Cara Menjalankan
Jalankan dari **root repositori** (bukan dari dalam folder `etl`):

```bash
pip install -r etl/requirements.txt
# letakkan 4 file CSV dari Kaggle di data/raw/
python etl/01_profiling.py          # laporan profiling (hanya membaca, tidak mengubah data)
python etl/02_cleaning_etl.py       # cleaning dan feature engineering -> data/staging/
python etl/03_star_schema_export.py # star schema dan ekspor -> data/processed/
```

## Isi Folder
| File | Fase | Fungsi |
|---|---|---|
| `01_profiling.py` | 3 | Profiling kualitas data, uji aturan bisnis, audit match rate kunci, rentang waktu, baseline KPI, dan reproduksi target Tugas 1 |
| `02_cleaning_etl.py` | 3 | Hapus data pribadi, standarisasi tipe, kolom turunan, deduplikasi, validasi; hasil ke `data/staging/` |
| `03_star_schema_export.py` | 4 | Bentuk dimensi dan fakta, validasi kunci asing, panel kualitas data, ringkasan KPI, audit ukuran file |
| `requirements.txt` | | Dependensi Python (pandas, numpy) |

## Keluaran di `data/processed/`
| File | Isi | Grain |
|---|---|---|
| `fact_patient_stay.csv` | Lama rawat, kepuasan, usia, kelompok usia | 1 kunjungan pasien |
| `fact_service_week.csv` | Kapasitas, permintaan, diterima, ditolak, kepuasan, morale, event, rasio turunan | 1 layanan per minggu |
| `fact_staff_attendance.csv` | Kehadiran staf (`present` 0/1) | 1 staf per minggu |
| `dim_date.csv` | Minggu 1-52, `week_start`, bulan kalender, kuartal | 1 minggu |
| `dim_service.csv`, `dim_event.csv`, `dim_staff.csv` | Layanan, jenis kejadian, staf (`staff_id`, `role`) | 1 nilai unik |
| `dq_attendance_week.csv` | Tingkat kehadiran per minggu dan penanda minggu tercatat | 1 minggu |
| `dq_integration.csv` | Match rate kunci antartabel | 1 pemeriksaan |
| `kpi_summary.csv` | Nilai acuan KPI 1-6, referensi total, dan target dari Tugas 1 | 1 KPI |

## Keputusan dan Catatan Penting
- **Asumsi tahun:** data mingguan tidak memuat tahun, sehingga diasumsikan 2025 (sesuai `arrival_date` pasien). `week_start` dihitung dari 1 Januari 2025.
- **Data pribadi:** `patients.name` dihapus. Nama staf hanya ada di `data/staging/` (tidak di-push) dan tidak masuk `dim_staff`.
- **Kolom `month` asli dibuang:** pemetaannya blok 4 minggu dan bulan 12 berisi minggu 45-52, bukan bulan kalender. Bulan kalender tersedia di `dim_date`. Target Tugas 1 dihitung dari `month` asli (kecuali rasio kapasitas), sehingga persentilnya sedikit berbeda bila memakai bulan kalender. `01_profiling.py` bagian 7 mencetak kedua versi untuk dibandingkan.
- **ID staf tidak cocok:** 0 dari 6.552 baris `staff_schedule.staff_id` ada di `staff.csv`. `dim_staff` dibentuk dari `staff_schedule` (126 staf) dan `staff.csv` tidak dimuat ke model.
- **Kehadiran 0% pada 17 minggu:** seluruh staf tercatat tidak hadir pada minggu 3, 6, 9, ..., 51. Kehadiran 59,98% mencakup minggu tersebut, sedangkan tanpa minggu itu 89,12% (lihat `REF_KPI_4_RECORDED` di `kpi_summary.csv` dan `is_recorded` di `dq_attendance_week.csv`). Perlakuan pada KPI 4 menunggu keputusan tim.
- **Tabel pasien adalah sampel:** 1.000 baris tidak mewakili 5.851 pasien diterima pada data mingguan, sehingga keduanya tidak dijumlahkan atau direkonsiliasi.
- **Folder `data/staging/` dan `data/raw/`** diabaikan oleh `.gitignore`.
