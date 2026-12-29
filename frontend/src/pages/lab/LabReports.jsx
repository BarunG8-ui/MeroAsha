
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import "./LabReports.css";

function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString();
}

function LabReports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await apiRequest("/lab-reports/my");

      // The existing backend returns { success, count, reports }.
      const receivedReports = Array.isArray(data.reports)
        ? data.reports
        : [];

      // Never display a draft in the patient portal.
      setReports(
        receivedReports.filter(
          (report) => report.reportStatus === "FINAL"
        )
      );
    } catch (err) {
      setError(
        err.message ||
          "Unable to load your laboratory reports."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  if (loading) {
    return (
      <main className="lab-reports-page">
        <div className="lab-page-heading">
          <p className="lab-eyebrow">PATIENT PORTAL</p>
          <h1>Laboratory Reports</h1>
          <p>Loading your finalized test results...</p>
        </div>

        <div className="lab-state-card" role="status">
          Please wait while we retrieve your reports.
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="lab-reports-page">
        <div className="lab-page-heading">
          <p className="lab-eyebrow">PATIENT PORTAL</p>
          <h1>Laboratory Reports</h1>
        </div>

        <div className="lab-error" role="alert">
          <h2>Unable to load reports</h2>
          <p>{error}</p>

          <button
            className="lab-button"
            type="button"
            onClick={fetchReports}
          >
            Try again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="lab-reports-page">
      <header className="lab-page-heading">
        <div>
          <p className="lab-eyebrow">PATIENT PORTAL</p>
          <h1>Laboratory Reports</h1>
          <p>
            Review your finalized laboratory test results.
          </p>
        </div>

        <div className="lab-count-card">
          <span className="lab-count-number">
            {reports.length}
          </span>
          <span>
            Finalized report{reports.length !== 1 ? "s" : ""}
          </span>
        </div>
      </header>

      {reports.length === 0 ? (
        <section className="lab-empty">
          <div className="lab-empty-icon" aria-hidden="true">
            +
          </div>

          <h2>No finalized reports yet</h2>

          <p>
            Your reports will appear here after the laboratory
            has completed and finalized them.
          </p>

          <button
            className="lab-button lab-button-secondary"
            type="button"
            onClick={fetchReports}
          >
            Refresh reports
          </button>
        </section>
      ) : (
        <section className="lab-reports-list">
          {reports.map((report) => {
            const test = report.testId || {};
            const request = report.labRequestId || {};

            return (
              <article
                className="lab-report-card"
                key={report._id}
              >
                <div className="lab-report-card-header">
                  <div>
                    <p className="lab-field-label">
                      REPORT ID
                    </p>

                    <h2>
                      {report.reportId || "Laboratory report"}
                    </h2>

                    <p className="lab-test-name">
                      {test.name || "Laboratory test"}
                    </p>

                    {test.code && (
                      <p className="lab-test-code">
                        Test code: {test.code}
                      </p>
                    )}
                  </div>

                  <span className="lab-status lab-status-final">
                    Finalized
                  </span>
                </div>

                <div className="lab-report-meta">
                  <div>
                    <span className="lab-field-label">
                      REQUEST ID
                    </span>
                    <p>{request.requestId || "—"}</p>
                  </div>

                  <div>
                    <span className="lab-field-label">
                      PRIORITY
                    </span>
                    <p>{request.priority || "NORMAL"}</p>
                  </div>

                  <div>
                    <span className="lab-field-label">
                      REPORTED AT
                    </span>
                    <p>{formatDate(report.reportedAt)}</p>
                  </div>
                </div>

                <div className="lab-result-panel">
                  <span className="lab-field-label">
                    TEST RESULT
                  </span>

                  <p className="lab-result-value">
                    {report.result || "Not recorded"}
                    {report.unit ? ` ${report.unit}` : ""}
                  </p>
                </div>

                <div className="lab-report-details">
                  <div>
                    <span className="lab-field-label">
                      REFERENCE RANGE
                    </span>
                    <p>{report.referenceRange || "—"}</p>
                  </div>

                  <div>
                    <span className="lab-field-label">
                      INTERPRETATION
                    </span>
                    <p>{report.interpretation || "—"}</p>
                  </div>

                  <div>
                    <span className="lab-field-label">
                      REMARKS
                    </span>
                    <p>{report.remarks || "—"}</p>
                  </div>

                  <div>
                    <span className="lab-field-label">
                      CREATED
                    </span>
                    <p>{formatDate(report.createdAt)}</p>
                  </div>
                </div>

                <footer className="lab-report-footer">
                  <span>
                    Report finalized on{" "}
                    {formatDate(report.reportedAt)}
                  </span>
                  <span className="lab-footer-status">
                    Final report
                  </span>
                </footer>
              </article>
            );
          })}
        </section>
      )}

      <div className="lab-refresh-row">
        <button
          className="lab-button lab-button-secondary"
          type="button"
          onClick={fetchReports}
        >
          Refresh reports
        </button>
      </div>
    </main>
  );
}

export default LabReports;
