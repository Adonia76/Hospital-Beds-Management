"""
ETL Pipeline — Tugas Besar Business Intelligence (Kelompok 3)
Mengubah dataset bersih (Star Schema Excel) menjadi CSV ringan siap-visualisasi D3.js v7.
"""
import os
import pandas as pd

CLEAN_XLSX = "(Clean)Dataset Hospital Beds Management.xlsx"
OUT_DIR = "data"

def run_etl():
    os.makedirs(OUT_DIR, exist_ok=True)

    fps = pd.read_excel(CLEAN_XLSX, sheet_name="fact_patient_stay")
    fsw = pd.read_excel(CLEAN_XLSX, sheet_name="fact_service_week")
    fsa = pd.read_excel(CLEAN_XLSX, sheet_name="fact_staff_attendance")
    ds = pd.read_excel(CLEAN_XLSX, sheet_name="dim_staff")
    dd = pd.read_excel(CLEAN_XLSX, sheet_name="dim_date")

    dd["week_start"] = pd.to_datetime(dd["week_start"]).dt.strftime("%Y-%m-%d")
    dd.to_csv(f"{OUT_DIR}/dim_date.csv", index=False)

    # 1. Fact Service Week + Fulfillment Rate
    fsw_out = fsw.merge(dd[["week", "month", "month_name", "quarter", "week_start"]], on="week", how="left")
    fsw_out["fulfillment_rate"] = (fsw_out["patients_admitted"] / fsw_out["patients_request"]).round(4)
    fsw_out["refusal_rate"] = fsw_out["refusal_rate"].round(4)
    fsw_out["demand_capacity_ratio"] = fsw_out["demand_capacity_ratio"].round(4)
    fsw_out.to_csv(f"{OUT_DIR}/fact_service_week.csv", index=False)

    # 2. Pre-aggregated Staff Weekly Attendance (6.552 -> 624 baris)
    fsa_merged = fsa.merge(ds, on="staff_id", how="left").merge(dd[["week", "month", "month_name", "quarter"]], on="week", how="left")
    staff_agg = fsa_merged.groupby(["week", "month", "month_name", "quarter", "service", "role"], as_index=False).agg(
        scheduled=("present", "count"),
        present=("present", "sum")
    )
    staff_agg["attendance_rate"] = (staff_agg["present"] / staff_agg["scheduled"]).round(4)
    staff_agg.to_csv(f"{OUT_DIR}/fact_staff_weekly_agg.csv", index=False)

    # 3. Fact Patient Stay
    fps_out = fps.merge(dd[["week", "month", "month_name", "quarter"]], on="week", how="left")
    fps_out.to_csv(f"{OUT_DIR}/fact_patient_stay.csv", index=False)
    print("ETL selesai! File CSV berhasil diekspor ke folder data/.")

if __name__ == "__main__":
    run_etl()
