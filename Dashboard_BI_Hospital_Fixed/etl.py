"""
ETL Sync & Bundle Script — Dashboard BI Rumah Sakit X (Kelompok 3)
Menyinkronkan data bersih dari ../data/processed/ ke folder data/ dan data.js (anti-CORS).

Penjelasan fungsi:
- Membaca CSV hasil ETL final dari ../data/processed/ (output 03_star_schema_export.py).
- Menyalin tabel dimensi & audit kualitas data ke Dashboard_BI_Hospital_Fixed/data/.
- Mengagregasi data kehadiran staf (6.552 -> 624 baris) & ringkasan pasien agar ringan di browser.
- Membentuk data.js (window.EMBEDDED_BI_DATA) supaya index.html bisa dibuka offline lewat file://
  tanpa terblokir kebijakan CORS browser.
"""
import json
import os
import pandas as pd

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROC_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "data", "processed"))
OUT_DIR = os.path.join(BASE_DIR, "data")


def run_sync():
    os.makedirs(OUT_DIR, exist_ok=True)

    # Read authoritative processed star-schema CSVs
    fps = pd.read_csv(os.path.join(PROC_DIR, "fact_patient_stay.csv"))
    fsw = pd.read_csv(os.path.join(PROC_DIR, "fact_service_week.csv"))
    fsa = pd.read_csv(os.path.join(PROC_DIR, "fact_staff_attendance.csv"))
    ds = pd.read_csv(os.path.join(PROC_DIR, "dim_staff.csv"))
    dd = pd.read_csv(os.path.join(PROC_DIR, "dim_date.csv"))
    de = pd.read_csv(os.path.join(PROC_DIR, "dim_event.csv"))
    dsvc = pd.read_csv(os.path.join(PROC_DIR, "dim_service.csv"))
    dq_att = pd.read_csv(os.path.join(PROC_DIR, "dq_attendance_week.csv"))
    dq_int = pd.read_csv(os.path.join(PROC_DIR, "dq_integration.csv"))
    kpi_sum = pd.read_csv(os.path.join(PROC_DIR, "kpi_summary.csv"))

    # Export clean dimension & quality CSVs
    dd.to_csv(os.path.join(OUT_DIR, "dim_date.csv"), index=False)
    de.to_csv(os.path.join(OUT_DIR, "dim_event.csv"), index=False)
    dsvc.to_csv(os.path.join(OUT_DIR, "dim_service.csv"), index=False)
    dq_att.to_csv(os.path.join(OUT_DIR, "dq_attendance_week.csv"), index=False)
    dq_int.to_csv(os.path.join(OUT_DIR, "dq_integration.csv"), index=False)
    kpi_sum.to_csv(os.path.join(OUT_DIR, "kpi_summary.csv"), index=False)

    # 1. Fact Service Week + Date Attributes + Fulfillment Rate
    fsw_out = fsw.merge(dd[["week", "month", "month_name", "quarter", "week_start"]], on="week", how="left")
    fsw_out["fulfillment_rate"] = (fsw_out["patients_admitted"] / fsw_out["patients_request"]).round(4)
    fsw_out["refusal_rate"] = fsw_out["refusal_rate"].round(4)
    fsw_out["demand_capacity_ratio"] = fsw_out["demand_capacity_ratio"].round(4)
    fsw_out.to_csv(os.path.join(OUT_DIR, "fact_service_week.csv"), index=False)

    # 2. Pre-aggregated Staff Weekly Attendance (6.552 -> 624 rows)
    fsa_merged = (
        fsa.merge(ds, on="staff_id", how="left")
        .merge(dd[["week", "month", "month_name", "quarter"]], on="week", how="left")
    )
    staff_agg = (
        fsa_merged.groupby(["week", "month", "month_name", "quarter", "service", "role"], as_index=False)
        .agg(scheduled=("present", "count"), present=("present", "sum"))
    )
    staff_agg["attendance_rate"] = (staff_agg["present"] / staff_agg["scheduled"]).round(4)
    staff_agg.to_csv(os.path.join(OUT_DIR, "fact_staff_weekly_agg.csv"), index=False)

    # 3. Fact Patient Stay + Date Attributes
    fps_out = fps.merge(dd[["week", "month", "month_name", "quarter"]], on="week", how="left")
    fps_out.to_csv(os.path.join(OUT_DIR, "fact_patient_stay.csv"), index=False)

    # 4. Pre-aggregated Patient Summary for lightweight data.js (anti-CORS fallback)
    pt_summary = (
        fps_out.groupby(["week", "month", "month_name", "quarter", "service", "age_group"], as_index=False)
        .agg(
            patient_count=("patient_id", "count"),
            sum_satisfaction=("satisfaction", "sum"),
            avg_satisfaction=("satisfaction", "mean"),
            sum_los=("length_of_stay", "sum"),
            avg_los=("length_of_stay", "mean"),
        )
    )
    pt_summary["avg_satisfaction"] = pt_summary["avg_satisfaction"].round(4)
    pt_summary["avg_los"] = pt_summary["avg_los"].round(4)

    bundle = {
        "serviceWeek": fsw_out.to_dict(orient="records"),
        "staffWeekly": staff_agg.to_dict(orient="records"),
        "patientSummary": pt_summary.to_dict(orient="records"),
        "dimDate": dd.to_dict(orient="records"),
        "dqAttendance": dq_att.to_dict(orient="records"),
        "dqIntegration": dq_int.to_dict(orient="records"),
        "kpiSummary": kpi_sum.where(pd.notnull(kpi_sum), None).to_dict(orient="records"),
    }

    with open(os.path.join(BASE_DIR, "data.js"), "w", encoding="utf-8") as f:
        f.write("window.EMBEDDED_BI_DATA = ")
        json.dump(bundle, f, ensure_ascii=False)
        f.write(";\n")

    print("Sinkronisasi ETL -> data/ dan data.js selesai!")


if __name__ == "__main__":
    run_sync()
