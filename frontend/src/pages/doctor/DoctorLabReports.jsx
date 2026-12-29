import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import "./DoctorLabReports.css";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

const getRows = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.reports)) return response.reports;
  if (Array.isArray(response?.data?.reports)) return response.data.reports;
  return [];
};

export default function DoctorLabReports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest("/lab-reports?reportStatus=FINAL&limit=100");
      setReports(getRows(response));
    } catch (err) {
      setError(err.message || "Unable to load laboratory reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const filtered = reports.filter((report) => {
    const test = report.testId && typeof report.testId === "object"
      ? report.testId
      : {};
    const patient = report.patientId && typeof report.patientId === "object"
      ? report.patientId
      : {};
    const text = [
      report.reportId,
      test.name,
      test.testName,
      patient.name,
      patient.fullName,
      report.result,
      report.interpretation,
    ].join(" ").toLowerCase();

    return text.includes(search.toLowerCase());
  });

  return (
    <main className="doctor-lab-reports">
      <header className="doctor-lab-reports-header">
        <div>

          <h1>Laboratory Reports</h1>
          <p>Review finalized results for your laboratory requests.</p>
        </div>
        <button onClick={loadReports} className="doctor-lab-refresh">
          ↻ Refresh
        </button>
      </header>

      <section className="doctor-lab-summary">
        <div>
          <span>Finalized Reports</span>
          <strong>{reports.length}</strong>
        </div>
        <div>
          <span>Matching Results</span>
          <strong>{filtered.length}</strong>
        </div>
      </section>

      <section className="doctor-lab-panel">
        <div className="doctor-lab-toolbar">
          <div>
            <h2>My Patients' Reports</h2>
            <p>Only reports associated with your own lab requests are shown.</p>
          </div>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search report, test or patient..."
            aria-label="Search laboratory reports"
          />
        </div>

        {loading && <p className="doctor-lab-message">Loading reports...</p>}
        {!loading && error && (
          <div className="doctor-lab-error">
            {error}
            <button onClick={loadReports}>Try again</button>
          </div>
        )}
        {!loading && !error && filtered.length === 0 && (
          <p className="doctor-lab-message">No finalized reports found.</p>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="doctor-lab-table-wrap">
            <table className="doctor-lab-table">
              <thead>
                <tr>
                  <th>Report ID</th>
                  <th>Patient</th>
                  <th>Test</th>
                  <th>Result</th>
                  <th>Reported Date</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((report) => {
                  const test = report.testId && typeof report.testId === "object"
                    ? report.testId
                    : {};
                  const patient = report.patientId && typeof report.patientId === "object"
                    ? report.patientId
                    : {};
                  return (
                    <tr key={report._id}>
                      <td>{report.reportId || "—"}</td>
                      <td>{patient.name || patient.fullName || patient.userId?.name || "Patient"}</td>
                      <td>{test.name || test.testName || "Laboratory Test"}</td>
                      <td>{report.result || "—"} {report.unit || ""}</td>
                      <td>{formatDate(report.reportedAt || report.updatedAt)}</td>
                      <td>
                        <button className="doctor-lab-view" onClick={() => setSelected(report)}>
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <div className="doctor-lab-overlay" onClick={() => setSelected(null)}>
          <section className="doctor-lab-modal" onClick={(event) => event.stopPropagation()}>
            <header>
              <div>
                <span className="doctor-lab-kicker">FINALIZED LAB REPORT</span>
                <h2>{selected.testId?.name || selected.testId?.testName || "Laboratory Report"}</h2>
              </div>
              <button onClick={() => setSelected(null)} aria-label="Close">×</button>
            </header>

            <dl className="doctor-lab-details">
              <div><dt>Report ID</dt><dd>{selected.reportId || "—"}</dd></div>
              <div><dt>Patient</dt><dd>{selected.patientId?.name || selected.patientId?.fullName || "Patient"}</dd></div>
              <div><dt>Result</dt><dd>{selected.result || "—"} {selected.unit || ""}</dd></div>
              <div><dt>Reference Range</dt><dd>{selected.referenceRange || "—"}</dd></div>
              <div><dt>Interpretation</dt><dd>{selected.interpretation || "—"}</dd></div>
              <div><dt>Remarks</dt><dd>{selected.remarks || "—"}</dd></div>
              <div><dt>Reported At</dt><dd>{formatDate(selected.reportedAt || selected.updatedAt)}</dd></div>
            </dl>
            <p className="doctor-lab-note">Use clinical judgment when interpreting laboratory findings.</p>
          </section>
        </div>
      )}
    </main>
  );
}
