import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import "./LabManagement.css";

const STATUSES = [
  "REQUESTED",
  "SAMPLE_COLLECTION",
  "PROCESSING",
  "COMPLETED",
  "CANCELLED",
];

const initialResult = {
  result: "",
  unit: "",
  referenceRange: "",
  interpretation: "",
  remarks: "",
};

function displayName(value) {
  if (!value) return "Not available";
  if (typeof value === "string") return value;

  return (
    value.name ||
    value.fullName ||
    value.userId?.name ||
    value.userId?.fullName ||
    value.patientName ||
    value.doctorName ||
    value.email ||
    "Not available"
  );
}

function getTest(test) {
  return test?.testId || test || {};
}

function createInitialResult(test = {}) {
  return {
    ...initialResult,
    parameters: (Array.isArray(test.parameters) ? test.parameters : []).map(
      (parameter) => ({
        key: parameter.key,
        value: "",
      })
    ),
  };
}

function LabManagement() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [results, setResults] = useState({});
  const [draftReports, setDraftReports] = useState({});

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await apiRequest("/lab-requests?limit=100");

      const rows = Array.isArray(data.data)
        ? data.data
        : Array.isArray(data.requests)
        ? data.requests
        : Array.isArray(data.labRequests)
        ? data.labRequests
        : Array.isArray(data.data?.requests)
        ? data.data.requests
        : [];

      setRequests(rows);
    } catch (err) {
      setError(err.message || "Unable to load laboratory requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchDrafts = useCallback(async () => {
    try {
      const response = await apiRequest("/lab-reports?reportStatus=DRAFT");

      const reports = Array.isArray(response.data)
        ? response.data
        : Array.isArray(response.reports)
        ? response.reports
        : [];

      const draftMap = {};
      const resultsMap = {};

      reports.forEach((report) => {
        const requestId =
          report.labRequestId?._id || report.labRequestId;
        const testId = report.testId?._id || report.testId;

        if (!requestId || !testId) return;

        const key = `${requestId}:${testId}`;

        draftMap[key] = report;
        resultsMap[key] = {
          result: report.result || "",
          unit: report.unit || "",
          referenceRange: report.referenceRange || "",
          interpretation: report.interpretation || "",
          remarks: report.remarks || "",
          parameters: (report.parameters || []).map((parameter) => ({
            key: parameter.key,
            value: parameter.value || "",
          })),
        };
      });

      setDraftReports(draftMap);
      setResults((current) => ({ ...current, ...resultsMap }));
    } catch (err) {
      setError(err.message || "Unable to load draft reports.");
    }
  }, []);

  useEffect(() => {
    fetchRequests();
    fetchDrafts();
  }, [fetchRequests, fetchDrafts]);

  function updateResult(key, field, value) {
    setResults((current) => ({
      ...current,
      [key]: {
        ...(current[key] || initialResult),
        [field]: value,
      },
    }));
  }

  function updateParameterResult(key, parameterKey, value, test) {
    setResults((current) => {
      const existing = current[key] || createInitialResult(test);
      const parameters = [...(existing.parameters || [])];
      const index = parameters.findIndex(
        (parameter) => parameter.key === parameterKey
      );

      if (index >= 0) {
        parameters[index] = { ...parameters[index], value };
      } else {
        parameters.push({ key: parameterKey, value });
      }

      return {
        ...current,
        [key]: { ...existing, parameters },
      };
    });
  }

  async function updateStatus(request, nextStatus) {
    const key = request._id;

    try {
      setBusy(key);
      setError("");
      setMessage("");

      await apiRequest(`/lab-requests/${key}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });

      setMessage(`Request status updated to ${nextStatus}.`);
      await fetchRequests();
    } catch (err) {
      setError(err.message || "Unable to update request status.");
    } finally {
      setBusy("");
    }
  }

  async function saveDraftReport(request, requestedTest) {
    const test = getTest(requestedTest);
    const testId = test._id;
    const requestId = request._id;
    const key = `${requestId}:${testId}`;
    const values = results[key] || createInitialResult(test);

    if (!testId) {
      setError("The requested test does not have a valid test ID.");
      return;
    }

    const definitions = Array.isArray(test.parameters)
      ? test.parameters
      : [];

    let reportPayload = {
      labRequestId: requestId,
      testId,
      interpretation: values.interpretation || "",
      remarks: values.remarks || "",
    };

    if (definitions.length > 0) {
      reportPayload.parameters = definitions.map((definition) => {
        const entered = (values.parameters || []).find(
          (parameter) => parameter.key === definition.key
        );

        return {
          key: definition.key,
          value: String(entered?.value ?? "").trim(),
        };
      });
    } else {
      reportPayload = {
        ...reportPayload,
        result: values.result || "",
        unit: values.unit || "",
        referenceRange: values.referenceRange || "",
      };
    }

    try {
      setBusy(key);
      setError("");
      setMessage("");

      const existingDraft = draftReports[key];

      const response = existingDraft?._id
        ? await apiRequest(`/lab-reports/${existingDraft._id}`, {
            method: "PATCH",
            body: JSON.stringify(reportPayload),
          })
        : await apiRequest("/lab-reports", {
            method: "POST",
            body: JSON.stringify(reportPayload),
          });

      const report =
        response.report ||
        response.data?.report ||
        response.data ||
        null;

      if (!report?._id) {
        throw new Error("The server did not return the saved draft report.");
      }

      setDraftReports((current) => ({
        ...current,
        [key]: report,
      }));

      setMessage(`Draft saved for ${test.name || "the requested test"}.`);
    } catch (err) {
      setError(err.message || "Unable to save the draft report.");
    } finally {
      setBusy("");
    }
  }

  function statusClass(status) {
    return `lab-work-status status-${String(status || "")
      .toLowerCase()
      .replaceAll("_", "-")}`;
  }

  return (
    <main className="lab-work-page">
      <header className="lab-work-header">
        <div>
          <p className="lab-work-eyebrow">MEROASHA · PHASE 9</p>
          <h1>Laboratory Management</h1>
          <p>Manage requests, samples, test processing and reports.</p>
        </div>

        <button
          type="button"
          className="lab-work-refresh"
          onClick={fetchRequests}
          disabled={loading}
        >
          Refresh requests
        </button>
      </header>

      <section className="lab-work-summary">
        <article>
          <span>Total requests</span>
          <strong>{requests.length}</strong>
        </article>
        <article>
          <span>Awaiting sample</span>
          <strong>
            {requests.filter((r) => r.status === "REQUESTED").length}
          </strong>
        </article>
        <article>
          <span>Processing</span>
          <strong>
            {requests.filter((r) => r.status === "PROCESSING").length}
          </strong>
        </article>
        <article>
          <span>Completed</span>
          <strong>
            {requests.filter((r) => r.status === "COMPLETED").length}
          </strong>
        </article>
      </section>

      {message && (
        <div className="lab-work-success" role="status">{message}</div>
      )}

      {error && (
        <div className="lab-work-error" role="alert">{error}</div>
      )}

      {loading ? (
        <div className="lab-work-empty">Loading laboratory requests...</div>
      ) : requests.length === 0 ? (
        <div className="lab-work-empty">
          <h2>No laboratory requests found</h2>
          <p>New requests from doctors will appear here.</p>
        </div>
      ) : (
        <section className="lab-work-list">
          {requests.map((request) => {
            const patient = request.patientId;
            const doctor = request.doctorId;
            const tests = Array.isArray(request.tests) ? request.tests : [];
            const closed = ["COMPLETED", "CANCELLED"].includes(request.status);

            return (
              <article className="lab-work-card" key={request._id}>
                <header className="lab-work-card-header">
                  <div>
                    <span className="lab-work-label">REQUEST ID</span>
                    <h2>{request.requestId || request._id}</h2>
                  </div>

                  <span className={statusClass(request.status)}>
                    {request.status || "UNKNOWN"}
                  </span>
                </header>

                <div className="lab-work-patient-grid">
                  <div>
                    <span className="lab-work-label">PATIENT</span>
                    <strong>{displayName(patient)}</strong>
                  </div>
                  <div>
                    <span className="lab-work-label">DOCTOR</span>
                    <strong>{displayName(doctor)}</strong>
                  </div>
                  <div>
                    <span className="lab-work-label">PRIORITY</span>
                    <strong>{request.priority || "NORMAL"}</strong>
                  </div>
                  <div>
                    <span className="lab-work-label">REQUESTED</span>
                    <strong>
                      {request.createdAt
                        ? new Date(request.createdAt).toLocaleString()
                        : "Not available"}
                    </strong>
                  </div>
                </div>

                {request.clinicalNotes && (
                  <div className="lab-work-notes">
                    <span className="lab-work-label">CLINICAL NOTES</span>
                    <p>{request.clinicalNotes}</p>
                  </div>
                )}

                <div className="lab-work-tests">
                  <h3>Requested tests ({tests.length})</h3>

                  {tests.map((requestedTest, index) => {
                    const test = getTest(requestedTest);
                    const testId = test._id;
                    const key = `${request._id}:${testId}`;
                    const values = results[key] || createInitialResult(test);
                    const testStatus =
                      requestedTest.status || "REQUESTED";

                    return (
                      <section className="lab-work-test" key={testId || index}>
                        <div className="lab-work-test-heading">
                          <div>
                            <strong>{test.name || "Laboratory test"}</strong>
                            <p>
                              {test.code ? `Code: ${test.code} · ` : ""}
                              Status: {testStatus}
                              {draftReports[key] && " · Draft saved"}
                            </p>
                          </div>
                        </div>

                        {!closed && request.status === "PROCESSING" && (
                          <form
                            className="lab-result-form"
                            onSubmit={(event) => {
                              event.preventDefault();
                              saveDraftReport(request, requestedTest);
                            }}
                          >
                            {Array.isArray(test.parameters) &&
                            test.parameters.length > 0 ? (
                              <div className="lab-parameter-grid lab-result-wide">
                                {test.parameters.map((parameter) => {
                                  const enteredValue =
                                    (values.parameters || []).find(
                                      (item) => item.key === parameter.key
                                    )?.value ?? "";

                                  return (
                                    <label key={parameter.key}>
                                      {parameter.name}
                                      {parameter.required !== false ? " *" : ""}
                                      {parameter.unit
                                        ? ` (${parameter.unit})`
                                        : ""}
                                      <input
                                        type="number"
                                        step="any"
                                        value={enteredValue}
                                        onChange={(event) =>
                                          updateParameterResult(
                                            key,
                                            parameter.key,
                                            event.target.value,
                                            test
                                          )
                                        }
                                        placeholder={
                                          parameter.referenceRange
                                            ? `Reference: ${parameter.referenceRange}`
                                            : "Enter measured value"
                                        }
                                        
                                      />
                                      {parameter.referenceRange && (
                                        <small>
                                          Reference range: {parameter.referenceRange}
                                        </small>
                                      )}
                                    </label>
                                  );
                                })}
                              </div>
                            ) : (
                              <>
                                <label>
                                  Test result *
                                  <input
                                    value={values.result}
                                    onChange={(e) =>
                                      updateResult(key, "result", e.target.value)
                                    }
                                    placeholder="Enter result"
                                    
                                  />
                                </label>

                                <label>
                                  Unit
                                  <input
                                    value={values.unit}
                                    onChange={(e) =>
                                      updateResult(key, "unit", e.target.value)
                                    }
                                    placeholder="e.g. mg/dL"
                                  />
                                </label>

                                <label>
                                  Reference range
                                  <input
                                    value={values.referenceRange}
                                    onChange={(e) =>
                                      updateResult(key, "referenceRange", e.target.value)
                                    }
                                    placeholder="e.g. 70–100"
                                  />
                                </label>
                              </>
                            )}

                            <label>
                              Interpretation
                              <input
                                value={values.interpretation}
                                onChange={(e) =>
                                  updateResult(key, "interpretation", e.target.value)
                                }
                                placeholder="Enter interpretation"
                              />
                            </label>

                            <label className="lab-result-wide">
                              Remarks
                              <textarea
                                value={values.remarks}
                                onChange={(e) =>
                                  updateResult(key, "remarks", e.target.value)
                                }
                                placeholder="Additional laboratory remarks"
                                rows="2"
                              />
                            </label>

                            <button
                              className="lab-work-primary"
                              type="submit"
                              disabled={busy === key}
                            >
                              {busy === key ? "Saving..." : "Save Draft"}
                            </button>
                          </form>
                        )}
                      </section>
                    );
                  })}
                </div>

                {!closed && (
                  <footer className="lab-work-actions">
                    {request.status === "REQUESTED" && (
                      <button
                        className="lab-work-primary"
                        disabled={busy === request._id}
                        onClick={() => updateStatus(request, "SAMPLE_COLLECTION")}
                      >
                        Mark Sample Collection
                      </button>
                    )}

                    {request.status === "SAMPLE_COLLECTION" && (
                      <button
                        className="lab-work-primary"
                        disabled={busy === request._id}
                        onClick={() => updateStatus(request, "PROCESSING")}
                      >
                        Start Processing
                      </button>
                    )}

                    {request.status === "PROCESSING" && (
                      <span className="lab-work-hint">
                        Enter results and save drafts. A pathologist will verify and finalize reports.
                      </span>
                    )}
                  </footer>
                )}
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}

export default LabManagement;
