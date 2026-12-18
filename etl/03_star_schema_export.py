"""
DATA MODELING: bentuk star schema (fact constellation) dan ekspor ke data/processed/.

Catatan alur untuk presentasi (Tahap 3 ETL):
- Membentuk 4 tabel dimensi (dim_service, dim_event, dim_staff 126 unik, dim_date 52 minggu)
  serta 3 tabel fakta (fact_patient_stay, fact_service_week, fact_staff_attendance).
- Mengekspor hasil bersih ke data/processed/ beserta kpi_summary.csv (angka acuan uji akurasi),
  dq_attendance_week.csv, dan dq_integration.csv sebagai sumber audit di dashboard.
"""
import os
import pandas as pd

STAGE_DIR = "data/staging"
PROC_DIR = "data/processed"
YEAR_START = pd.Timestamp("2025-01-01")  # ASUMSI: data mingguan = tahun 2025
os.makedirs(PROC_DIR, exist_ok=True)

# Target KPI diambil dari Tugas 1 (persentil historis bulanan, bukan dikarang)
TARGET_TUGAS1 = {"KPI_1": 51.28, "KPI_2": 48.72, "KPI_3": 80.37,
                 "KPI_4": 67.26, "KPI_5": 74.06, "KPI_6": 1.83}

print("=== MEMULAI PEMODELAN STAR SCHEMA DAN EKSPOR (FASE 4) ===")

pat = pd.read_csv(os.path.join(STAGE_DIR, "clean_patients.csv"), parse_dates=["arrival_date", "departure_date"])
sw = pd.read_csv(os.path.join(STAGE_DIR, "clean_services_weekly.csv"))
st = pd.read_csv(os.path.join(STAGE_DIR, "clean_staff.csv"))
ss = pd.read_csv(os.path.join(STAGE_DIR, "clean_staff_schedule.csv"))

# ---------- 1. DIMENSI ----------
dim_service = pd.DataFrame({"service": sorted(sw["service"].unique())})
dim_event = pd.DataFrame({"event": sorted(sw["event"].unique())})

# dim_staff dari staff_schedule (staff.csv tidak dipakai karena ID tidak cocok). Nama tidak disertakan (privasi).
dim_staff = (ss[["staff_id", "role"]].drop_duplicates().sort_values("staff_id").reset_index(drop=True))
assert dim_staff["staff_id"].is_unique, "satu staff_id memiliki lebih dari satu role"

dim_date = pd.DataFrame({"week": range(1, 53)})
week_start = pd.to_datetime([YEAR_START + pd.Timedelta(days=7 * (w - 1)) for w in dim_date["week"]])
dim_date["week_start"] = week_start.strftime("%Y-%m-%d")
dim_date["month"] = week_start.month
dim_date["month_name"] = week_start.strftime("%b")
dim_date["quarter"] = "Q" + week_start.quarter.astype(str)

# ---------- 2. TABEL FAKTA (grain masing-masing dijaga, tidak saling di-join) ----------
fact_patient_stay = pat[["patient_id", "age", "age_group", "arrival_date", "departure_date",
                         "service", "week", "length_of_stay", "satisfaction"]].copy()
fact_patient_stay["arrival_date"] = fact_patient_stay["arrival_date"].dt.strftime("%Y-%m-%d")
fact_patient_stay["departure_date"] = fact_patient_stay["departure_date"].dt.strftime("%Y-%m-%d")

fact_service_week = sw[["week", "service", "event", "available_beds", "patients_request",
                        "patients_admitted", "patients_refused", "patient_satisfaction",
                        "staff_morale", "refusal_rate", "demand_capacity_ratio"]].copy()

fact_staff_attendance = ss[["week", "staff_id", "service", "present"]].copy()

# ---------- 3. VALIDASI KUNCI ASING (tidak boleh ada fan-out maupun kunci yatim) ----------
fk_checks = [
    (fact_patient_stay, "service", dim_service, "service"), (fact_patient_stay, "week", dim_date, "week"),
    (fact_service_week, "service", dim_service, "service"), (fact_service_week, "week", dim_date, "week"),
    (fact_service_week, "event", dim_event, "event"),
    (fact_staff_attendance, "service", dim_service, "service"), (fact_staff_attendance, "week", dim_date, "week"),
    (fact_staff_attendance, "staff_id", dim_staff, "staff_id"),
]
for fact, fcol, dim, dcol in fk_checks:
    assert fact[fcol].isin(dim[dcol]).all(), f"kunci yatim pada {fcol}"
    assert dim[dcol].is_unique, f"kunci dimensi {dcol} tidak unik"
assert (len(fact_patient_stay), len(fact_service_week), len(fact_staff_attendance)) == (len(pat), len(sw), len(ss))
print("[VALIDASI] semua kunci asing 100% cocok, jumlah baris fakta tidak berubah")

# ---------- 4. PANEL KUALITAS DATA (untuk ditampilkan di dashboard) ----------
att_week = ss.groupby("week").agg(staff_records=("present", "size"), present_count=("present", "sum")).reset_index()
att_week["attendance_rate"] = (att_week["present_count"] / att_week["staff_records"]).round(4)
att_week["is_recorded"] = (att_week["present_count"] > 0).astype(int)
dq_attendance_week = att_week

id_hit = int(ss["staff_id"].isin(st["staff_id"]).sum())
sched_staff = ss.drop_duplicates("staff_id")
comp_hit = len(sched_staff.merge(st, on=["staff_name", "role", "service"], how="inner"))
sw_keys = set(zip(sw["week"], sw["service"]))
sched_keys = list(zip(ss["week"], ss["service"]))
pat_keys = list(zip(pat["week"], pat["service"]))
dq_rows = [
    ("patients.service -> services_weekly.service", int(pat["service"].isin(sw["service"]).sum()), len(pat), "Terhubung"),
    ("patients (week, service) -> services_weekly", sum(k in sw_keys for k in pat_keys), len(pat), "Terhubung"),
    ("staff_schedule (week, service) -> services_weekly", sum(k in sw_keys for k in sched_keys), len(ss), "Terhubung"),
    ("staff_schedule.staff_id -> staff.staff_id", id_hit, len(ss), "Gagal: ID tidak seragam; dim_staff dari jadwal"),
    ("staff_schedule nama+role+service -> staff", comp_hit, len(sched_staff), "Sebagian: hanya informasi"),
]
dq_integration = pd.DataFrame(dq_rows, columns=["check", "matched", "total", "note"])
dq_integration["match_rate_pct"] = (dq_integration["matched"] / dq_integration["total"] * 100).round(2)

# ---------- 5. RINGKASAN KPI (nilai acuan uji akurasi dashboard) ----------
req, adm, ref = sw["patients_request"].sum(), sw["patients_admitted"].sum(), sw["patients_refused"].sum()
nz_att = ss[ss["week"].isin(att_week.loc[att_week["is_recorded"] == 1, "week"])]
kpi_rows = [
    ("KPI_1", "Admission fulfillment rate", "hasil", adm / req * 100, "%"),
    ("KPI_2", "Patient refusal rate", "hasil", ref / req * 100, "%"),
    ("KPI_3", "Average patient satisfaction", "hasil", pat["satisfaction"].mean(), "skor"),
    ("KPI_4", "Staff attendance rate (semua minggu)", "pendorong", ss["present"].mean() * 100, "%"),
    ("KPI_5", "Average staff morale", "pendorong", sw["staff_morale"].mean(), "skor"),
    ("KPI_6", "Demand-to-bed capacity ratio", "pendorong", req / sw["available_beds"].sum(), "x"),
    ("REF_KPI_4_RECORDED", "Staff attendance rate (tanpa minggu bernilai 0)", "referensi", nz_att["present"].mean() * 100, "%"),
    ("REF_TOTAL_REQUEST", "Total patients_request", "referensi", req, "pasien"),
    ("REF_TOTAL_ADMITTED", "Total patients_admitted", "referensi", adm, "pasien"),
    ("REF_TOTAL_REFUSED", "Total patients_refused", "referensi", ref, "pasien"),
]
kpi_summary = pd.DataFrame(kpi_rows, columns=["kpi_id", "kpi_name", "jenis", "value", "unit"])
kpi_summary["value"] = kpi_summary["value"].round(2)
kpi_summary["target_tugas1"] = kpi_summary["kpi_id"].map(TARGET_TUGAS1)

# ---------- 6. EKSPOR ----------
for old in os.listdir(PROC_DIR):
    if old != ".gitkeep":
        os.remove(os.path.join(PROC_DIR, old))

exports = {
    "dim_date.csv": dim_date, "dim_service.csv": dim_service, "dim_event.csv": dim_event,
    "dim_staff.csv": dim_staff,
    "fact_patient_stay.csv": fact_patient_stay, "fact_service_week.csv": fact_service_week,
    "fact_staff_attendance.csv": fact_staff_attendance,
    "dq_attendance_week.csv": dq_attendance_week, "dq_integration.csv": dq_integration,
    "kpi_summary.csv": kpi_summary,
}
for fname, df in exports.items():
    df.to_csv(os.path.join(PROC_DIR, fname), index=False, encoding="utf-8")

print("\n=== AUDIT UKURAN FILE DI data/processed/ ===")
total = 0
for fname, df in exports.items():
    size = os.path.getsize(os.path.join(PROC_DIR, fname))
    total += size
    print(f"- {fname:<27}: {len(df):>6,} baris x {df.shape[1]:>2} kolom | {size / 1024:7.1f} KB")
total_mb = total / (1024 * 1024)
print(f"\nTOTAL UKURAN processed : {total_mb:.3f} MB -> {'AMAN (<= 10 MB)' if total_mb <= 10 else 'MELEBIHI BATAS!'}")

print("\n=== RINGKASAN KPI (ACUAN UJI AKURASI DASHBOARD) ===")
print(kpi_summary.to_string(index=False))
print("\n=== PANEL KUALITAS INTEGRASI ===")
print(dq_integration.to_string(index=False))
