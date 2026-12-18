"""
DATA UNDERSTANDING: profiling data mentah Hospital Beds Management.

Catatan alur untuk presentasi (Tahap 1 ETL):
- Membaca 4 file mentah dari data/raw/ (patients, services_weekly, staff, staff_schedule).
- Memeriksa jumlah baris/kolom, missing value, duplikasi kunci (grain), serta aturan bisnis
  (misal: patients_request == patients_admitted + patients_refused).
- Menemukan 2 temuan kualitas data utama: (1) 17 minggu kelipatan 3 kehadiran staf 0%,
  dan (2) ID staf pada staff.csv (110 baris) tidak cocok dengan staff_schedule.csv (126 staf).
"""
import os
import numpy as np
import pandas as pd

RAW_DIR = "data/raw"
YEAR_START = pd.Timestamp("2025-01-01")  # ASUMSI: data mingguan = tahun 2025 (dataset tidak memuat tahun)

FILES = {
    "patients": "patients.csv",
    "services_weekly": "services_weekly.csv",
    "staff": "staff.csv",
    "staff_schedule": "staff_schedule.csv",
}
# Kunci yang seharusnya unik pada tiap tabel (grain tabel)
GRAIN = {
    "patients": ["patient_id"],
    "services_weekly": ["week", "service"],
    "staff": ["staff_id"],
    "staff_schedule": ["week", "staff_id"],
}

print("=== 1. MEMUAT DATA MENTAH ===")
dfs = {}
for name, fname in FILES.items():
    dfs[name] = pd.read_csv(os.path.join(RAW_DIR, fname))
    r, c = dfs[name].shape
    print(f"- {name:<16} ({fname}): {r:,} baris, {c} kolom")

pat, sw, st, ss = dfs["patients"], dfs["services_weekly"], dfs["staff"], dfs["staff_schedule"]

print("\n=== 2. PROFILING KUALITAS DATA ===")
for name, df in dfs.items():
    print(f"\n--- {name.upper()} ---")
    print(f"Baris duplikat penuh      : {df.duplicated().sum():,}")
    print(f"Duplikat grain {GRAIN[name]} : {df.duplicated(GRAIN[name]).sum():,}")
    miss = df.isna().sum()
    miss = miss[miss > 0]
    if miss.empty:
        print("Missing value             : tidak ada (0%)")
    else:
        for col, n in miss.items():
            print(f"Missing {col}: {n:,} ({n / len(df) * 100:.2f}%)")
    print("Kolom dan tipe            : " + ", ".join(f"{c} ({t})" for c, t in df.dtypes.items()))

print("\n=== 3. UJI ATURAN BISNIS ===")
dep = pd.to_datetime(pat["departure_date"])
arr = pd.to_datetime(pat["arrival_date"])
rules = {
    "patients_admitted + patients_refused = patients_request":
        (sw.patients_admitted + sw.patients_refused == sw.patients_request).all(),
    "patients_admitted <= available_beds":
        (sw.patients_admitted <= sw.available_beds).all(),
    "departure_date >= arrival_date":
        (dep >= arr).all(),
    "present hanya bernilai 0 atau 1":
        ss.present.isin([0, 1]).all(),
}
for rule, ok in rules.items():
    print(f"- {'LULUS' if ok else 'GAGAL':<5} | {rule}")

print("\n=== 4. AUDIT INTEGRASI KUNCI (MATCH RATE) ===")
id_match = ss["staff_id"].isin(st["staff_id"]).sum()
print(f"- staff_schedule.staff_id -> staff.staff_id : {id_match:,} dari {len(ss):,} baris "
      f"({id_match / len(ss) * 100:.2f}%)")
print(f"- Jumlah staf unik: jadwal {ss.staff_id.nunique()} vs master {st.staff_id.nunique()}")
sched_staff = ss.drop_duplicates("staff_id")
comp = sched_staff.merge(st, on=["staff_name", "role", "service"], how="inner")
print(f"- Cocok lewat nama+role+service            : {len(comp)} dari {len(sched_staff)} staf "
      f"({len(comp) / len(sched_staff) * 100:.2f}%)")
print(f"- Nama staf master yang ada di jadwal       : "
      f"{st.staff_name.isin(ss.staff_name).sum()} dari {len(st)}")
sw_keys = set(zip(sw.week, sw.service))
sched_keys = set(zip(ss.week, ss.service))
print(f"- Kunci (week, service) jadwal ada di mingguan: "
      f"{len(sched_keys & sw_keys) / len(sched_keys) * 100:.2f}%")
print(f"- Layanan pasien ada di services_weekly       : "
      f"{pat.service.isin(sw.service).mean() * 100:.2f}%")

print("\n=== 5. RENTANG WAKTU DAN KEJANGGALAN ===")
print(f"- arrival_date   : {arr.min().date()} s.d. {arr.max().date()}")
print(f"- departure_date : {dep.min().date()} s.d. {dep.max().date()} "
      f"({(dep.dt.year > 2025).sum()} pasien pulang di 2026)")
print(f"- week           : {sw.week.min()} s.d. {sw.week.max()} (tanpa kolom tahun)")
print("- Pemetaan kolom month asli (minggu awal-akhir per bulan):")
mm = sw.groupby("month").week.agg(["min", "max"])
print("  " + "; ".join(f"bulan {m}: minggu {r['min']}-{r['max']}" for m, r in mm.iterrows()))
print(f"  -> bulan 12 berisi {mm.loc[12, 'max'] - mm.loc[12, 'min'] + 1} minggu "
      f"(bukan bulan kalender)")
weekly_att = ss.groupby("week").present.mean()
zero_weeks = weekly_att[weekly_att == 0].index.tolist()
print(f"- Minggu dengan kehadiran 0% untuk SEMUA staf: {len(zero_weeks)} minggu -> {zero_weeks}")
nz = ss[~ss.week.isin(zero_weeks)]
print(f"  Kehadiran semua minggu: {ss.present.mean() * 100:.2f}% | "
      f"tanpa minggu bernilai 0: {nz.present.mean() * 100:.2f}% "
      f"(rentang {weekly_att[weekly_att > 0].min() * 100:.0f}-{weekly_att.max() * 100:.0f}% per minggu)")
print(f"- Kolom nama (data pribadi): patients.name terisi {pat.name.notna().sum():,} baris")

print("\n=== 6. BASELINE KPI AWAL (BANDING DENGAN TUGAS 1) ===")
print(f"- KPI 1 Admission fulfillment rate : {sw.patients_admitted.sum() / sw.patients_request.sum() * 100:.2f}%")
print(f"- KPI 2 Patient refusal rate       : {sw.patients_refused.sum() / sw.patients_request.sum() * 100:.2f}%")
print(f"- KPI 3 Avg patient satisfaction   : {pat.satisfaction.mean():.2f}")
print(f"- KPI 4 Staff attendance rate      : {ss.present.mean() * 100:.2f}%")
print(f"- KPI 5 Avg staff morale           : {sw.staff_morale.mean():.2f}")
print(f"- KPI 6 Demand-to-bed ratio        : {sw.patients_request.sum() / sw.available_beds.sum():.2f}x")


def p_targets(month_of_week, label):
    """Hitung ulang target Tugas 1 (persentil dari 12 nilai bulanan) dengan pemetaan bulan tertentu."""
    g = sw.assign(m=sw.week.map(month_of_week)).groupby("m").agg(
        req=("patients_request", "sum"), adm=("patients_admitted", "sum"),
        ref=("patients_refused", "sum"), beds=("available_beds", "sum"),
        mor=("staff_morale", "mean"))
    att = ss.assign(m=ss.week.map(month_of_week)).groupby("m").present.mean()
    sat = pat.assign(m=pd.to_datetime(pat.arrival_date).dt.month).groupby("m").satisfaction.mean()
    print(f"  [{label}] P75 fulfillment={np.percentile(g.adm / g.req, 75) * 100:.2f}% | "
          f"P25 refusal={np.percentile(g.ref / g.req, 25) * 100:.2f}% | "
          f"P75 satisfaction={np.percentile(sat, 75):.2f} | P75 attendance={np.percentile(att, 75) * 100:.2f}% | "
          f"P75 morale={np.percentile(g.mor, 75):.2f} | P25 ratio={np.percentile(g.req / g.beds, 25):.2f}x")


print("\n=== 7. REPRODUKSI TARGET TUGAS 1 (PERSENTIL BULANAN) ===")
print("Target Tugas 1: 51,28% | 48,72% | 80,37 | 67,26% | 74,06 | 1,83x")
raw_month = sw.groupby("week").month.first()
cal_month = pd.Series({w: (YEAR_START + pd.Timedelta(days=7 * (w - 1))).month for w in range(1, 53)})
p_targets(raw_month, "month asli    ")
p_targets(cal_month, "bulan kalender")
print("\nSelesai. Lanjut ke: python etl/02_cleaning_etl.py")
