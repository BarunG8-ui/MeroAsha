import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import "./PatientLabPortal.css";

const statusLabel = (status) =>
  String(status || "REQUESTED").replaceAll("_", " ");

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

export default function PatientLabPortal() {
  const [requests, setRequests] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedReport, setSelectedReport] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [requestResponse, reportResponse] = await Promise.all([
        apiRequest("/lab-requests/my"),
        apiRequest("/lab-reports/my"),
      ]);

      setRequests(
        Array.isArray(requestResponse?.data) ? requestResponse.data : []
      );

      setReports(
        Array.isArray(reportResponse?.data) ? reportResponse.data : []
      );
    } catch (err) {
      setError(err.message || "Unable to load your laboratory records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const completed = requests.filter(
    (item) => item.status === "COMPLETED"
  ).length;

  return (
    <main className="patient-lab-page">
      <header className="patient-lab-header">
        <div>
          <span className="patient-lab-eyebrow">PATIENT PORTAL</span>
          <h1>Laboratory Reports</h1>
          <p>Track your laboratory tests and view your finalized reports.</p>
        </div>

        <button
          className="patient-lab-refresh"
          onClick={loadData}
          disabled={loading}
        >
          {loading ? "Loading..." : "↻ Refresh"}
        </button>
      </header>

      <section className="patient-lab-stats">
        <article>
          <span>Total Requests</span>
          <strong>{requests.length}</strong>
        </article>
        <article>
          <span>Completed</span>
          <strong>{completed}</strong>
        </article>
        <article>
          <span>Reports Available</span>
          <strong>{reports.length}</strong>
        </article>
      </section>

      {loading && (
        <div className="patient-lab-message">
          Loading your laboratory records...
        </div>
      )}

      {!loading && error && (
        <div className="patient-lab-error">
          {error}
          <button onClick={loadData}>Try again</button>
        </div>
      )}

      {!loading && !error && (
        <>
          <section className="patient-lab-section">
            <div className="patient-lab-section-heading">
              <div>
                <h2>My Lab Requests</h2>
                <p>Follow the progress of tests requested by your doctor.</p>
              </div>
              <span>{requests.length} requests</span>
            </div>

            {requests.length === 0 ? (
              <div className="patient-lab-empty">
                You do not have any laboratory requests yet.
              </div>
            ) : (
              <div className="patient-lab-list">
                {requests.map((request) => (
                  <article
                    className="patient-lab-request"
                    key={request._id}
                  >
                    <div className="patient-lab-request-top">
                      <div>
                        <h3>{request.requestId || "Lab Request"}</h3>
                        <small>
                          Requested: {formatDate(request.requestedAt)}
                        </small>
                      </div>

                      <span
                        className={`patient-lab-status status-${String(
                          request.status || "REQUESTED"
                        ).toLowerCase()}`}
                      >
                        {statusLabel(request.status)}
                      </span>
                    </div>

                    <div className="patient-lab-test-list">
                      {(request.tests || []).map((entry, index) => {
                        const test =
                          entry.testId && typeof entry.testId === "object"
                            ? entry.testId
                            : null;

                        return (
                          <div
                            className="patient-lab-test"
                            key={entry._id || test?._id || index}
                          >
                            <div>
                              <strong>
                                {test?.name ||
                                  test?.testName ||
                                  "Laboratory Test"}
                              </strong>
                              {test?.code && <small>Code: {test.code}</small>}
                            </div>
                            <span>{statusLabel(entry.status)}</span>
                          </div>
                        );
                      })}
                    </div>

                    {request.priority && (
                      <p className="patient-lab-meta">
                        Priority: <strong>{request.priority}</strong>
                      </p>
                    )}

                    {request.clinicalNotes && (
                      <p className="patient-lab-notes">
                        {request.clinicalNotes}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="patient-lab-section">
            <div className="patient-lab-section-heading">
              <div>
                <h2>My Finalized Reports</h2>
                <p>
                  Reports become available here after laboratory staff
                  finalize them.
                </p>
              </div>
              <span>{reports.length} reports</span>
            </div>

            {reports.length === 0 ? (
              <div className="patient-lab-empty">
                No finalized laboratory reports are available yet.
              </div>
            ) : (
              <div className="patient-lab-report-grid">
                {reports.map((report) => {
                  const test =
                    report.testId && typeof report.testId === "object"
                      ? report.testId
                      : null;

                  return (
                    <article
                      className="patient-lab-report"
                      key={report._id}
                    >
                      <div className="patient-lab-report-icon">LAB</div>

                      <div className="patient-lab-report-content">
                        <h3>
                          {test?.name ||
                            test?.testName ||
                            "Laboratory Report"}
                        </h3>
                        <p>Report ID: {report.reportId || "—"}</p>
                        <p>Finalized: {formatDate(report.reportedAt)}</p>
                        {report.result && <p>Result: {report.result}</p>}
                      </div>

                      <button onClick={() => setSelectedReport(report)}>
                        View report
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {selectedReport && (
        <div
          className="patient-lab-modal-backdrop"
          onClick={() => setSelectedReport(null)}
        >
          <section
            className="patient-lab-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="patient-lab-modal-heading">
              <div>
                <span className="patient-lab-eyebrow">
                  FINALIZED REPORT
                </span>
                <h2>
                  {selectedReport.testId?.name ||
                    selectedReport.testId?.testName ||
                    "Laboratory Report"}
                </h2>
              </div>

              <button
                onClick={() => setSelectedReport(null)}
                aria-label="Close report"
              >
                ×
              </button>
            </div>

            <p>
              <strong>Report ID:</strong>{" "}
              {selectedReport.reportId || "—"}
            </p>

            <p>
              <strong>Report date:</strong>{" "}
              {formatDate(selectedReport.reportedAt)}
            </p>

            <div className="patient-lab-result">
              <h3>Test Result</h3>
              <p>
                <strong>Result:</strong>{" "}
                {selectedReport.result || "Not provided"}
              </p>
              <p>
                <strong>Unit:</strong>{" "}
                {selectedReport.unit || "—"}
              </p>
              <p>
                <strong>Reference Range:</strong>{" "}
                {selectedReport.referenceRange || "—"}
              </p>
            </div>

            {selectedReport.interpretation && (
              <p>
                <strong>Interpretation:</strong>{" "}
                {selectedReport.interpretation}
              </p>
            )}

            {selectedReport.remarks && (
              <p>
                <strong>Remarks:</strong> {selectedReport.remarks}
              </p>
            )}

            <p className="patient-lab-disclaimer">
              For medical decisions, discuss this report with your doctor.
            </p>
          </section>
        </div>
      )}
    </main>
  );
}
