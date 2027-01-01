
import { useEffect, useMemo, useState } from "react";
import {
  getBloodIssues,
  getBloodIssueById,
} from "../../services/api";
import "./BloodIssueHistory.css";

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
    value.email ||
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

function BloodIssueHistory() {
  const [issues, setIssues] = useState([]);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [bloodGroupFilter, setBloodGroupFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadIssues = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getBloodIssues({ limit: 100 });

      const records = Array.isArray(response)
        ? response
        : response.issues || response.data?.issues || [];

      setIssues(records);
    } catch (err) {
      setError(err.message || "Unable to load blood issue history.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIssues();
  }, []);

  const filteredIssues = useMemo(() => {
    const term = search.trim().toLowerCase();

    return issues.filter((issue) => {
      const patient = getName(issue.patientId).toLowerCase();
      const requestId =
        issue.bloodRequestId?.requestId?.toLowerCase() || "";

      const matchesSearch =
        !term ||
        String(issue.issueId || "").toLowerCase().includes(term) ||
        requestId.includes(term) ||
        patient.includes(term);

      const matchesStatus =
        statusFilter === "ALL" || issue.status === statusFilter;

      const matchesBloodGroup =
        bloodGroupFilter === "ALL" ||
        issue.bloodGroup === bloodGroupFilter;

      return matchesSearch && matchesStatus && matchesBloodGroup;
    });
  }, [issues, search, statusFilter, bloodGroupFilter]);

  const openIssueDetails = async (issue) => {
    try {
      setError("");

      const response = await getBloodIssueById(issue._id);

      setSelectedIssue(response.issue || response.data?.issue || response);
    } catch (err) {
      setError(err.message || "Unable to load issue details.");
    }
  };

  const totalUnits = filteredIssues.reduce(
    (total, issue) => total + Number(issue.unitsIssued || 0),
    0
  );

  return (
    <div className="blood-issue-page">
      <header className="blood-issue-header">
        <div>
          <p className="blood-issue-eyebrow">
            MEROASHA • BLOOD BANK MANAGEMENT
          </p>
          <h1>Blood Issue History</h1>
          <p>Track issued blood units and inventory allocations.</p>
        </div>

        <button
          type="button"
          onClick={loadIssues}
          disabled={loading}
        >
          {loading ? "Loading..." : "↻ Refresh"}
        </button>
      </header>

      {error && (
        <div className="blood-issue-alert" role="alert">
          {error}
          <button type="button" onClick={() => setError("")}>×</button>
        </div>
      )}

      <section className="blood-issue-summary">
        <div>
          <span>Total transactions</span>
          <strong>{issues.length}</strong>
        </div>

        <div>
          <span>Issued transactions</span>
          <strong>
            {issues.filter((item) => item.status === "ISSUED").length}
          </strong>
        </div>

        <div>
          <span>Total units issued</span>
          <strong>
            {issues
              .filter((item) => item.status === "ISSUED")
              .reduce(
                (total, item) =>
                  total + Number(item.unitsIssued || 0),
                0
              )}
          </strong>
        </div>
      </section>

      <section className="blood-issue-panel">
        <div className="blood-issue-toolbar">
          <input
            type="search"
            placeholder="Search issue ID, request ID or patient..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            value={bloodGroupFilter}
            onChange={(event) => setBloodGroupFilter(event.target.value)}
          >
            <option value="ALL">All blood groups</option>
            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(
              (group) => (
                <option key={group} value={group}>{group}</option>
              )
            )}
          </select>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="ALL">All statuses</option>
            <option value="ISSUED">Issued</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <p className="blood-issue-empty">Loading issue records...</p>
        ) : filteredIssues.length === 0 ? (
          <p className="blood-issue-empty">No blood issue records found.</p>
        ) : (
          <div className="blood-issue-table-wrap">
            <table className="blood-issue-table">
              <thead>
                <tr>
                  <th>Issue ID</th>
                  <th>Request ID</th>
                  <th>Patient</th>
                  <th>Blood group</th>
                  <th>Component</th>
                  <th>Units issued</th>
                  <th>Issued by</th>
                  <th>Issue date</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredIssues.map((issue) => (
                  <tr key={issue._id}>
                    <td>{issue.issueId || "—"}</td>
                    <td>{issue.bloodRequestId?.requestId || "—"}</td>
                    <td>{getName(issue.patientId)}</td>
                    <td>{issue.bloodGroup || "—"}</td>
                    <td>
                      {componentLabels[issue.componentType] ||
                        issue.componentType ||
                        "—"}
                    </td>
                    <td>{issue.unitsIssued ?? "—"}</td>
                    <td>{getName(issue.issuedBy)}</td>
                    <td>{formatDate(issue.issuedAt)}</td>
                    <td>
                      <span
                        className={`blood-issue-status ${String(
                          issue.status || ""
                        ).toLowerCase()}`}
                      >
                        {issue.status || "—"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => openIssueDetails(issue)}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="blood-issue-total">
        Displaying {filteredIssues.length} transaction(s), representing{" "}
        {totalUnits} unit(s) across the filtered records.
      </p>

      {selectedIssue && (
        <div
          className="blood-issue-modal-backdrop"
          onClick={() => setSelectedIssue(null)}
        >
          <section
            className="blood-issue-modal"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="blood-issue-modal-header">
              <div>
                <p className="blood-issue-eyebrow">ISSUE DETAILS</p>
                <h2>{selectedIssue.issueId || "Blood issue"}</h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedIssue(null)}
              >
                ×
              </button>
            </div>

            <div className="blood-issue-detail-grid">
              <div>
                <span>Patient</span>
                <strong>{getName(selectedIssue.patientId)}</strong>
              </div>
              <div>
                <span>Request ID</span>
                <strong>
                  {selectedIssue.bloodRequestId?.requestId || "—"}
                </strong>
              </div>
              <div>
                <span>Blood group</span>
                <strong>{selectedIssue.bloodGroup || "—"}</strong>
              </div>
              <div>
                <span>Component</span>
                <strong>
                  {componentLabels[selectedIssue.componentType] ||
                    selectedIssue.componentType ||
                    "—"}
                </strong>
              </div>
              <div>
                <span>Units issued</span>
                <strong>{selectedIssue.unitsIssued ?? "—"}</strong>
              </div>
              <div>
                <span>Issued by</span>
                <strong>{getName(selectedIssue.issuedBy)}</strong>
              </div>
              <div>
                <span>Issue date</span>
                <strong>{formatDate(selectedIssue.issuedAt)}</strong>
              </div>
              <div>
                <span>Status</span>
                <strong>{selectedIssue.status || "—"}</strong>
              </div>
            </div>

            <h3>Inventory allocations</h3>

            {selectedIssue.allocations?.length ? (
              <div className="blood-issue-table-wrap">
                <table className="blood-issue-table">
                  <thead>
                    <tr>
                      <th>Inventory ID</th>
                      <th>Units allocated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedIssue.allocations.map((allocation, index) => (
                      <tr key={allocation._id || index}>
                        <td>
                          {allocation.inventoryId?.inventoryId ||
                            allocation.inventoryId?._id ||
                            "—"}
                        </td>
                        <td>{allocation.unitsIssued ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No allocation details available.</p>
            )}

            {selectedIssue.remarks && (
              <>
                <h3>Remarks</h3>
                <p>{selectedIssue.remarks}</p>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default BloodIssueHistory;
