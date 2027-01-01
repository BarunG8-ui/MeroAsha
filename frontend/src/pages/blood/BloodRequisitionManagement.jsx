
import { useEffect, useMemo, useState } from "react";
import {
  getBloodRequests,
  getBloodIssues,
  issueBlood,
  updateBloodRequestStatus,
} from "../../services/api";
import "./BloodRequisitionManagement.css";

const formatDate = (value) => {
  if (!value) return "—";

  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const getName = (value) => {
  if (!value) return "—";
  if (typeof value === "string") return value;

  return (
    value.name ||
    value.userId?.name ||
    [value.firstName, value.lastName].filter(Boolean).join(" ") ||
    value.email ||
    value.userId?.email ||
    "—"
  );
};

const componentLabels = {
  WHOLE_BLOOD: "Whole Blood",
  RED_CELLS: "Red Cells",
  PLASMA: "Plasma",
  PLATELETS: "Platelets",
  CRYOPRECIPITATE: "Cryoprecipitate",
};

function BloodRequisitionManagement() {
  const [requests, setRequests] = useState([]);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [remarks, setRemarks] = useState("");
  const [issueUnits, setIssueUnits] = useState("1");
  const [issueRemarks, setIssueRemarks] = useState("");
  const [issuedUnits, setIssuedUnits] = useState(0);
  const [loadingIssues, setLoadingIssues] = useState(false);

  const loadRequests = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getBloodRequests({ limit: 100 });

      const records = Array.isArray(response)
        ? response
        : response.requests || response.data?.requests || [];

      setRequests(
        records.filter(
          (request) => request.requestSource === "DOCTOR"
        )
      );
    } catch (err) {
      setError(err.message || "Unable to load doctor requisitions.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, []);

  const filteredRequests = useMemo(() => {
    const term = search.trim().toLowerCase();

    return requests.filter((request) => {
      const patientName = getName(request.patientId).toLowerCase();
      const doctorName = getName(request.requestedBy).toLowerCase();

      const matchesSearch =
        !term ||
        String(request.requestId || "").toLowerCase().includes(term) ||
        patientName.includes(term) ||
        doctorName.includes(term);

      const matchesStatus =
        statusFilter === "ALL" || request.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [requests, search, statusFilter]);

  const openDetails = async (request) => {
    setSelectedRequest(request);
    setRemarks("");
    setIssueUnits("1");
    setIssueRemarks("");
    setIssuedUnits(0);
    setError("");
    setSuccess("");

    if (
      !["APPROVED", "PARTIALLY_FULFILLED"].includes(request.status)
    ) {
      return;
    }

    try {
      setLoadingIssues(true);

      const response = await getBloodIssues({
        bloodRequestId: request._id,
        status: "ISSUED",
      });

      const issues = Array.isArray(response)
        ? response
        : response.issues || response.data?.issues || [];

      const totalIssued = issues.reduce(
        (total, issue) => total + Number(issue.unitsIssued || 0),
        0
      );

      setIssuedUnits(totalIssued);
    } catch (err) {
      setError(err.message || "Unable to load previous blood issues.");
    } finally {
      setLoadingIssues(false);
    }
  };

  const handleReview = async (status) => {
    if (!selectedRequest) return;

    if (!remarks.trim()) {
      setError("Please enter reviewer remarks before continuing.");
      return;
    }

    const action = status === "APPROVED" ? "approve" : "reject";

    if (!window.confirm(`Are you sure you want to ${action} this requisition?`)) {
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      await updateBloodRequestStatus(selectedRequest._id, {
        status,
        reviewRemarks: remarks.trim(),
      });

      setSuccess(`Doctor requisition ${action}d successfully.`);
      setSelectedRequest(null);
      setRemarks("");

      await loadRequests();
    } catch (err) {
      setError(err.message || `Unable to ${action} requisition.`);
    } finally {
      setSaving(false);
    }
  };

  const handleIssueBlood = async () => {
    if (!selectedRequest) return;

    const remainingUnits =
      Number(selectedRequest.unitsRequired || 0) - issuedUnits;

    const units = Number(issueUnits);

    if (!Number.isInteger(units) || units <= 0) {
      setError("Enter a valid positive number of units.");
      return;
    }

    if (units > remainingUnits) {
      setError(`Only ${remainingUnits} unit(s) remain to be issued.`);
      return;
    }

    if (
      !window.confirm(
        `Issue ${units} unit(s) for ${selectedRequest.requestId}?`
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await issueBlood({
        bloodRequestId: selectedRequest._id,
        unitsToIssue: units,
        remarks: issueRemarks.trim(),
      });

      setSuccess(response.message || "Blood issued successfully.");

      await loadRequests();

      const refreshed = await getBloodIssues({
        bloodRequestId: selectedRequest._id,
        status: "ISSUED",
      });

      const issues = Array.isArray(refreshed)
        ? refreshed
        : refreshed.issues || refreshed.data?.issues || [];

      const totalIssued = issues.reduce(
        (total, issue) => total + Number(issue.unitsIssued || 0),
        0
      );

      setIssuedUnits(totalIssued);

      setSelectedRequest((current) =>
        current
          ? {
              ...current,
              status:
                totalIssued >= Number(current.unitsRequired)
                  ? "FULFILLED"
                  : "PARTIALLY_FULFILLED",
            }
          : current
      );

      setIssueUnits("1");
      setIssueRemarks("");
    } catch (err) {
      setError(err.message || "Unable to issue blood.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="requisition-page">
      <header className="requisition-header">
        <div>
          <p className="requisition-eyebrow">
            MEROASHA • BLOOD BANK MANAGEMENT
          </p>
          <h1>Doctor Blood Requisitions</h1>
          <p>
            Review clinical blood requests submitted by doctors.
          </p>
        </div>

        <button
          type="button"
          className="requisition-refresh"
          onClick={loadRequests}
          disabled={loading}
        >
          {loading ? "Loading..." : "↻ Refresh"}
        </button>
      </header>

      {error && (
        <div className="requisition-alert error" role="alert">
          {error}
          <button type="button" onClick={() => setError("")}>×</button>
        </div>
      )}

      {success && (
        <div className="requisition-alert success" role="status">
          {success}
          <button type="button" onClick={() => setSuccess("")}>×</button>
        </div>
      )}

      <section className="requisition-summary">
        <div>
          <span>Total doctor requests</span>
          <strong>{requests.length}</strong>
        </div>
        <div>
          <span>Awaiting review</span>
          <strong>
            {requests.filter((item) => item.status === "REQUESTED").length}
          </strong>
        </div>
        <div>
          <span>Approved</span>
          <strong>
            {requests.filter((item) => item.status === "APPROVED").length}
          </strong>
        </div>
        <div>
          <span>Rejected</span>
          <strong>
            {requests.filter((item) => item.status === "REJECTED").length}
          </strong>
        </div>
      </section>

      <section className="requisition-panel">
        <div className="requisition-toolbar">
          <input
            type="search"
            placeholder="Search request ID, patient or doctor..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="ALL">All statuses</option>
            <option value="REQUESTED">Requested</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="PARTIALLY_FULFILLED">Partially fulfilled</option>
            <option value="FULFILLED">Fulfilled</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <p className="requisition-empty">Loading requisitions...</p>
        ) : filteredRequests.length === 0 ? (
          <p className="requisition-empty">
            No doctor requisitions found.
          </p>
        ) : (
          <div className="requisition-table-wrap">
            <table className="requisition-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Blood group</th>
                  <th>Component</th>
                  <th>Units</th>
                  <th>Urgency</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredRequests.map((request) => (
                  <tr key={request._id}>
                    <td>{request.requestId || request._id}</td>
                    <td>{getName(request.patientId)}</td>
                    <td>{getName(request.requestedBy)}</td>
                    <td>{request.bloodGroup || "—"}</td>
                    <td>
                      {componentLabels[request.componentType] ||
                        request.componentType ||
                        "—"}
                    </td>
                    <td>{request.unitsRequired ?? "—"}</td>
                    <td>{request.urgency || "—"}</td>
                    <td>
                      <span
                        className={`requisition-status ${String(
                          request.status || ""
                        ).toLowerCase()}`}
                      >
                        {request.status || "—"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="requisition-view-btn"
                        onClick={() => openDetails(request)}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedRequest && (
        <div
          className="requisition-modal-backdrop"
          onClick={() => setSelectedRequest(null)}
        >
          <section
            className="requisition-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="requisition-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="requisition-modal-header">
              <div>
                <p className="requisition-eyebrow">REQUISITION REVIEW</p>
                <h2 id="requisition-modal-title">
                  {selectedRequest.requestId || "Blood requisition"}
                </h2>
              </div>

              <button
                type="button"
                className="requisition-close"
                onClick={() => setSelectedRequest(null)}
              >
                ×
              </button>
            </div>

            <div className="requisition-details">
              <div>
                <span>Patient</span>
                <strong>{getName(selectedRequest.patientId)}</strong>
              </div>
              <div>
                <span>Requested by</span>
                <strong>{getName(selectedRequest.requestedBy)}</strong>
              </div>
              <div>
                <span>Blood group</span>
                <strong>{selectedRequest.bloodGroup || "—"}</strong>
              </div>
              <div>
                <span>Component</span>
                <strong>
                  {componentLabels[selectedRequest.componentType] ||
                    selectedRequest.componentType ||
                    "—"}
                </strong>
              </div>
              <div>
                <span>Units required</span>
                <strong>{selectedRequest.unitsRequired ?? "—"}</strong>
              </div>
              <div>
                <span>Urgency</span>
                <strong>{selectedRequest.urgency || "—"}</strong>
              </div>
              <div>
                <span>Current status</span>
                <strong>{selectedRequest.status || "—"}</strong>
              </div>
              <div>
                <span>Submitted</span>
                <strong>
                  {formatDate(
                    selectedRequest.createdAt || selectedRequest.requestedAt
                  )}
                </strong>
              </div>
            </div>

            <div className="requisition-clinical">
              <h3>Reason for requisition</h3>
              <p>{selectedRequest.reason || "No reason provided."}</p>

              <h3>Clinical indication</h3>
              <p>
                {selectedRequest.clinicalIndication ||
                  "No clinical indication provided."}
              </p>

              {selectedRequest.remarks && (
                <>
                  <h3>Additional remarks</h3>
                  <p>{selectedRequest.remarks}</p>
                </>
              )}

              {selectedRequest.reviewRemarks && (
                <>
                  <h3>Previous reviewer remarks</h3>
                  <p>{selectedRequest.reviewRemarks}</p>
                </>
              )}
            </div>

            {selectedRequest.status === "REQUESTED" && (
              <div className="requisition-review-form">
                <label htmlFor="reviewRemarks">
                  Reviewer remarks (required)
                </label>

                <textarea
                  id="reviewRemarks"
                  rows="4"
                  value={remarks}
                  onChange={(event) => setRemarks(event.target.value)}
                  placeholder="Enter the reason for approval or rejection..."
                />

                <div className="requisition-review-actions">
                  <button
                    type="button"
                    className="requisition-reject-btn"
                    disabled={saving}
                    onClick={() => handleReview("REJECTED")}
                  >
                    {saving ? "Saving..." : "Reject"}
                  </button>

                  <button
                    type="button"
                    className="requisition-approve-btn"
                    disabled={saving}
                    onClick={() => handleReview("APPROVED")}
                  >
                    {saving ? "Saving..." : "Approve"}
                  </button>
                </div>
              </div>
            )}

            {["APPROVED", "PARTIALLY_FULFILLED"].includes(
              selectedRequest.status
            ) && (
              <div className="requisition-review-form">
                <h3>Issue Blood</h3>

                <p>
                  Units required: {selectedRequest.unitsRequired}
                </p>

                <p>
                  Already issued: {loadingIssues ? "Loading..." : issuedUnits}
                </p>

                <p>
                  Remaining units:{" "}
                  {loadingIssues
                    ? "Loading..."
                    : Math.max(
                        0,
                        Number(selectedRequest.unitsRequired || 0) - issuedUnits
                      )}
                </p>

                {!loadingIssues && (
                  <>
                    <label htmlFor="issueUnits">Units to issue</label>

                    <input
                      id="issueUnits"
                      type="number"
                      min="1"
                      max={Math.max(
                        0,
                        Number(selectedRequest.unitsRequired || 0) - issuedUnits
                      )}
                      value={issueUnits}
                      onChange={(event) => setIssueUnits(event.target.value)}
                    />

                    <label htmlFor="issueRemarks">Issue remarks (optional)</label>

                    <textarea
                      id="issueRemarks"
                      rows="3"
                      value={issueRemarks}
                      onChange={(event) => setIssueRemarks(event.target.value)}
                      placeholder="Enter issue remarks..."
                    />

                    <div className="requisition-review-actions">
                      <button
                        type="button"
                        className="requisition-approve-btn"
                        disabled={
                          saving ||
                          Number(selectedRequest.unitsRequired || 0) - issuedUnits <= 0
                        }
                        onClick={handleIssueBlood}
                      >
                        {saving ? "Processing..." : "Issue Blood"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default BloodRequisitionManagement;
