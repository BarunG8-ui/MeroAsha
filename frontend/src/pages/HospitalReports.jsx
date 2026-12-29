
import { useCallback, useEffect, useState } from "react";
import { getHospitalReports } from "../services/api";
import { useNotifications } from "../context/NotificationContext";
import "./HospitalReports.css";

const summaryCards = [
  { key: "totalUsers", label: "Total Users", icon: "👥" },
  { key: "totalPatients", label: "Patients", icon: "🧑‍⚕️" },
  { key: "totalDoctors", label: "Doctors", icon: "🩺" },
  { key: "totalDepartments", label: "Departments", icon: "🏥" },
  { key: "totalAppointments", label: "Appointments", icon: "📅" },
  { key: "totalLabRequests", label: "Lab Requests", icon: "🧪" },
  { key: "totalLabReports", label: "Lab Reports", icon: "📋" },
  { key: "totalPrescriptions", label: "Prescriptions", icon: "💊" },
  { key: "totalPregnancyProfiles", label: "Pregnancy Profiles", icon: "🤰" },
  { key: "totalBloodRequests", label: "Blood Requests", icon: "🩸" },
];

function formatLabel(value) {
  if (!value) return "Unknown";

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function StatusPanel({ title, subtitle, data, color = "blue" }) {
  const records = Array.isArray(data) ? data : [];

  const total = records.reduce(
    (sum, item) => sum + (Number(item.count) || 0),
    0
  );

  return (
    <section className="hr-panel">
      <div className="hr-panel-heading">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>

        <span className="hr-total">
          {total.toLocaleString()} Total
        </span>
      </div>

      {records.length > 0 ? (
        <div className="hr-chart">
          {records.map((item, index) => {
            const count = Number(item.count) || 0;

            const percentage = total
              ? (count / total) * 100
              : 0;

            return (
              <div
                className="hr-chart-item"
                key={`${item._id}-${index}`}
              >
                <div className="hr-chart-label">
                  <span>{formatLabel(item._id)}</span>
                  <strong>{count.toLocaleString()}</strong>
                </div>

                <div
                  className="hr-progress-track"
                  role="progressbar"
                  aria-valuenow={count}
                  aria-valuemin={0}
                  aria-valuemax={total}
                  aria-label={`${formatLabel(item._id)}: ${count}`}
                >
                  <div
                    className={`hr-progress-fill ${color}`}
                    style={{ width: `${percentage}%` }}
                  />
                </div>

                <span className="hr-percentage">
                  {percentage.toFixed(1)}%
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="hr-empty">
          No records available.
        </div>
      )}
    </section>
  );
}

function HospitalReports() {
  const { reportsUpdateVersion } = useNotifications();

  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // =========================================================
  // LOAD HOSPITAL REPORTS
  // =========================================================

  const loadReports = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getHospitalReports();

      if (!response.success) {
        throw new Error(
          response.message ||
            "Unable to fetch hospital reports."
        );
      }

      setReportData(response);
    } catch (err) {
      console.error("Hospital reports error:", err);

      setError(
        err.message || "Unable to load hospital reports."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // =========================================================
  // INITIAL LOAD AND REAL-TIME REFRESH
  // =========================================================

  useEffect(() => {
    loadReports();
  }, [loadReports, reportsUpdateVersion]);

  // =========================================================
  // LOADING STATE
  // =========================================================

  if (loading && !reportData) {
    return (
      <main className="hospital-reports-state">
        <div className="hr-loader" />
        <h2>Loading Hospital Reports</h2>
        <p>
          Please wait while we collect hospital statistics.
        </p>
      </main>
    );
  }

  // =========================================================
  // ERROR STATE
  // =========================================================

  if (error && !reportData) {
    return (
      <main className="hospital-reports-state">
        <div className="hr-error-icon">!</div>
        <h2>Reports Unavailable</h2>
        <p>{error}</p>

        <button
          className="hr-primary-btn"
          onClick={loadReports}
          disabled={loading}
        >
          {loading ? "Loading..." : "Try Again"}
        </button>
      </main>
    );
  }

  const summary = reportData?.summary || {};
  const reports = reportData?.reports || {};

  return (
    <main className="hospital-reports">

      {/* HEADER */}
      <header className="hr-header">
        <div>
          <p className="hr-eyebrow">
            MEROASHA / ADMINISTRATION
          </p>

          <h1>Hospital Reports</h1>

          <p>
            Monitor hospital activities, patient services and
            operational statistics.
          </p>
        </div>

        <button
          className="hr-primary-btn"
          onClick={loadReports}
          disabled={loading}
        >
          {loading ? "↻ Updating..." : "↻ Refresh Reports"}
        </button>
      </header>

      {/* BACKGROUND REFRESH STATUS */}
      {loading && reportData && (
        <p className="hr-refresh-status">
          Updating hospital statistics...
        </p>
      )}

      {/* REFRESH ERROR */}
      {error && reportData && (
        <p role="alert" className="hr-refresh-status">
          Unable to refresh reports: {error}
        </p>
      )}

      {/* SUMMARY */}
      <section className="hr-section">
        <div className="hr-section-title">
          <div>
            <h2>Hospital Overview</h2>
            <p>
              Overall records available in the database.
            </p>
          </div>
        </div>

        <div className="hr-summary-grid">
          {summaryCards.map((card) => (
            <article
              className="hr-summary-card"
              key={card.key}
            >
              <div className="hr-summary-icon">
                {card.icon}
              </div>

              <div>
                <h3>
                  {Number(
                    summary[card.key] ?? 0
                  ).toLocaleString()}
                </h3>

                <p>{card.label}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* APPOINTMENTS */}
      <section className="hr-section">
        <div className="hr-section-title">
          <div>
            <h2>Appointment Analytics</h2>
            <p>
              Appointment distribution by current status.
            </p>
          </div>
        </div>

        <StatusPanel
          title="Appointment Status"
          subtitle="Appointment records"
          data={reports.appointmentStatus}
          color="blue"
        />
      </section>

      {/* LABORATORY */}
      <section className="hr-section">
        <div className="hr-section-title">
          <div>
            <h2>Laboratory Analytics</h2>
            <p>
              Laboratory requests and generated reports.
            </p>
          </div>
        </div>

        <div className="hr-panels-grid">
          <StatusPanel
            title="Lab Request Status"
            subtitle="Requests by status"
            data={reports.labRequestStatus}
            color="purple"
          />

          <StatusPanel
            title="Lab Report Status"
            subtitle="Reports by status"
            data={reports.labReportStatus}
            color="green"
          />
        </div>
      </section>

      {/* PRESCRIPTIONS */}
      <section className="hr-section">
        <div className="hr-section-title">
          <div>
            <h2>Pharmacy Analytics</h2>
            <p>
              Prescription distribution and status.
            </p>
          </div>
        </div>

        <StatusPanel
          title="Prescription Status"
          subtitle="Prescription records"
          data={reports.prescriptionStatus}
          color="orange"
        />
      </section>

      {/* PREGNANCY */}
      <section className="hr-section">
        <div className="hr-section-title">
          <div>
            <h2>Pregnancy Care Analytics</h2>
            <p>
              Pregnancy profiles and risk distribution.
            </p>
          </div>
        </div>

        <div className="hr-panels-grid">
          <StatusPanel
            title="Pregnancy Status"
            subtitle="Profile status distribution"
            data={reports.pregnancyStatus}
            color="blue"
          />

          <StatusPanel
            title="Pregnancy Risk Levels"
            subtitle="Risk classification"
            data={reports.pregnancyRiskLevel}
            color="red"
          />
        </div>
      </section>

      {/* BLOOD BANK */}
      <section className="hr-section">
        <div className="hr-section-title">
          <div>
            <h2>Blood Bank Analytics</h2>
            <p>
              Blood request distribution by status.
            </p>
          </div>
        </div>

        <StatusPanel
          title="Blood Request Status"
          subtitle="Blood bank request records"
          data={reports.bloodRequestStatus}
          color="red"
        />
      </section>

      {/* FOOTER */}
      <footer className="hr-footer">
        <p>
          MeroAsha Hospital Management System ·
          Administrative Reports
        </p>
      </footer>

    </main>
  );
}

export default HospitalReports;
