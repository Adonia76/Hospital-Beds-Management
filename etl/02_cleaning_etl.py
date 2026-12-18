"""
DATA PREPARATION: pembersihan, transformasi, dan feature engineering.

Catatan alur untuk presentasi (Tahap 2 ETL):
- Menghapus kolom patients.name demi privasi (tidak memakai data pribadi).
- Membersihkan spasi teks (strip) dan menyeragamkan format tanggal (arrival_date, departure_date).
- Membuat kolom turunan (feature engineering): length_of_stay, age_group (0-17, 18-39, 40-59, 60+),
  week, refusal_rate, dan demand_capacity_ratio, lalu menyimpannya ke folder staging.
"""
import os
import pandas as pd

RAW_DIR = "data/raw"
STAGE_DIR = "data/staging"
YEAR_START = pd.Timestamp("2025-01-01")  # ASUMSI: data mingguan = tahun 2025
os.makedirs(STAGE_DIR, exist_ok=True)

print("=== MEMULAI CLEANING DAN TRANSFORMASI (FASE 3) ===")

pat = pd.read_csv(os.path.join(RAW_DIR, "patients.csv"))
sw = pd.read_csv(os.path.join(RAW_DIR, "services_weekly.csv"))
st = pd.read_csv(os.path.join(RAW_DIR, "staff.csv"))
ss = pd.read_csv(os.path.join(RAW_DIR, "staff_schedule.csv"))
print(f"[LOAD] patients={len(pat):,} services_weekly={len(sw):,} staff={len(st):,} staff_schedule={len(ss):,}")

# 1. Privasi: hapus nama pasien (data pribadi). patient_id tetap dipakai sebagai kunci.
pat = pat.drop(columns=["name"], errors="ignore")
print("[PRIVASI] kolom patients.name dihapus")

# 2. Standardisasi teks: buang spasi di awal dan akhir pada semua kolom teks
for df in (pat, sw, st, ss):
    for col in df.select_dtypes(include=["object", "string"]).columns:
        df[col] = df[col].astype(str).str.strip()
print("[CLEAN] kolom teks di-trim")

# 3. Standardisasi tipe tanggal
pat["arrival_date"] = pd.to_datetime(pat["arrival_date"], format="%Y-%m-%d")
pat["departure_date"] = pd.to_datetime(pat["departure_date"], format="%Y-%m-%d")

# 4. Feature engineering - pasien
pat["length_of_stay"] = (pat["departure_date"] - pat["arrival_date"]).dt.days
pat["age_group"] = pd.cut(pat["age"], bins=[-1, 17, 39, 59, 200],
                          labels=["0-17", "18-39", "40-59", "60+"]).astype(str)
# nomor minggu dari tanggal masuk (selaras dengan week 1-52 pada data mingguan)
pat["week"] = (((pat["arrival_date"] - YEAR_START).dt.days // 7) + 1).clip(upper=52)
print("[FEATURE] patients: length_of_stay, age_group, week")

# 5. Feature engineering - layanan mingguan; kolom month asli dibuang (bukan bulan kalender)
sw = sw.drop(columns=["month"])
sw["refusal_rate"] = (sw["patients_refused"] / sw["patients_request"]).round(4)
sw["demand_capacity_ratio"] = (sw["patients_request"] / sw["available_beds"]).round(4)
print("[CLEAN] services_weekly.month dibuang; bulan kalender dibuat di dim_date (tahap 03)")
print("[FEATURE] services_weekly: refusal_rate, demand_capacity_ratio")

# 6. Deduplikasi pada grain masing-masing tabel
for name, df, keys in (("patients", pat, ["patient_id"]), ("services_weekly", sw, ["week", "service"]),
                       ("staff", st, ["staff_id"]), ("staff_schedule", ss, ["week", "staff_id"])):
    before = len(df)
    df.drop_duplicates(subset=keys, keep="first", inplace=True)
    print(f"[DEDUP] {name}: {before:,} -> {len(df):,} baris")

# 7. Validasi aturan bisnis dan rentang
assert (sw.patients_admitted + sw.patients_refused == sw.patients_request).all()
assert (sw.patients_admitted <= sw.available_beds).all()
assert pat["length_of_stay"].between(0, 60).all() and (pat["length_of_stay"] >= 0).all()
assert pat["week"].between(1, 52).all()
assert ss["present"].isin([0, 1]).all()
print("[VALIDASI] aturan bisnis dan rentang nilai lolos")

# 8. Simpan ke staging
pat.to_csv(os.path.join(STAGE_DIR, "clean_patients.csv"), index=False)
sw.to_csv(os.path.join(STAGE_DIR, "clean_services_weekly.csv"), index=False)
st.to_csv(os.path.join(STAGE_DIR, "clean_staff.csv"), index=False)
ss.to_csv(os.path.join(STAGE_DIR, "clean_staff_schedule.csv"), index=False)
print("\nSelesai! Data bersih tersimpan di data/staging/. Lanjut ke: python etl/03_star_schema_export.py")
