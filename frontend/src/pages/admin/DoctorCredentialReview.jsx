import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import "./DoctorCredentialReview.css";

const API_BASE = (
  import.meta.env.VITE_API_URL || "http://localhost:5001/api"
).replace(/\/+$/, "");

export default function DoctorCredentialReview() {
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState("");
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const [openingDocument, setOpeningDocument] = useState("");

  const loadCredentials = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await apiRequest("/doctor-credentials/pending");
      setCredentials(response.credentials || []);
    } catch (err) {
      setError(err.message || "Unable to load pending credentials.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCredentials();
  }, [loadCredentials]);

  const openDocument = async (credential, document) => {
    try {
      setOpeningDocument(document._id);
      setError("");

      const token = localStorage.getItem("meroasha_token");
      const response = await fetch(
        `${API_BASE}/doctor-credentials/${credential._id}/documents/${document._id}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );

      if (!response.ok) {
        let message = "Unable to retrieve this document.";
        try {
          const data = await response.json();
          message = data.message || message;
        } catch {}
        throw new Error(message);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = document.originalName || "credential-document";
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || "Document download failed.");
    } finally {
      setOpeningDocument("");
    }
  };

  const submitReview = async (event) => {
    event.preventDefault();

    if (!selected || !decision || !reason.trim()) {
      setError("Select a decision and enter a mandatory review reason.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const response = await apiRequest(
        `/doctor-credentials/${selected._id}/review`,
        {
          method: "PATCH",
          body: JSON.stringify({
            decision,
            reviewReason: reason.trim(),
            verificationReference: reference.trim(),
          }),
        }
      );

      setNotice(response.message || "Review submitted successfully.");
      setSelected(null);
      setDecision("");
      setReason("");
      setReference("");
      await loadCredentials();
    } catch (err) {
      setError(err.message || "Unable to submit review.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="credential-review-page">
      <header className="credential-review-header">
        <div>
          <span className="credential-eyebrow">ADMINISTRATION</span>
          <h1>Doctor Credential Verification</h1>
          <p>Review professional registration details and supporting documents.</p>
        </div>
        <button
          className="credential-refresh"
          type="button"
          onClick={loadCredentials}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </header>

      <section className="credential-review-notice">
        <strong>Important:</strong> Verify professional registration with the
        appropriate issuing authority before approving. Credential verification
        does not independently grant clinical privileges.
      </section>

      {notice && <div className="credential-success">{notice}</div>}
      {error && <div className="credential-error">{error}</div>}

      <section className="credential-review-summary">
        <div>
          <span>Pending submissions</span>
          <strong>{credentials.length}</strong>
        </div>
        <div>
          <span>Awaiting administrator review</span>
          <strong>{credentials.filter(c => c.status === "PENDING_VERIFICATION").length}</strong>
        </div>
        <div>
          <span>Under review</span>
          <strong>{credentials.filter(c => c.status === "UNDER_REVIEW").length}</strong>
        </div>
      </section>

      <section className="credential-review-card">
        <div className="credential-card-heading">
          <div>
            <h2>Pending submissions</h2>
            <p>Open a submission to inspect its details and documents.</p>
          </div>
        </div>

        {loading ? (
          <p className="credential-empty">Loading submissions...</p>
        ) : credentials.length === 0 ? (
          <p className="credential-empty">No pending credential submissions.</p>
        ) : (
          <div className="credential-table-wrap">
            <table className="credential-review-table">
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Registration number</th>
                  <th>Qualification</th>
                  <th>Specialty</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {credentials.map(item => (
                  <tr key={item._id}>
                    <td>
                      <strong>{item.doctorId?.userId?.name || "Doctor"}</strong>
                      <small>{item.doctorId?.userId?.email || "Email unavailable"}</small>
                    </td>
                    <td>{item.registrationNumber}</td>
                    <td>{item.qualification}</td>
                    <td>{item.specialty}</td>
                    <td>{item.submittedAt ? new Date(item.submittedAt).toLocaleDateString() : "—"}</td>
                    <td>
                      <span className="credential-pending">{item.status.replaceAll("_", " ")}</span>
                    </td>
                    <td>
                      <button
                        className="credential-view-button"
                        type="button"
                        onClick={() => {
                          setSelected(item);
                          setDecision("");
                          setReason("");
                          setReference("");
                          setError("");
                          setNotice("");
                        }}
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

      {selected && (
        <section className="credential-review-card credential-detail-card">
          <div className="credential-card-heading">
            <div>
              <h2>Review submission</h2>
              <p>{selected.doctorId?.userId?.name || "Doctor"} · {selected.registrationNumber}</p>
            </div>
            <button
              type="button"
              className="credential-close"
              onClick={() => setSelected(null)}
            >
              Close
            </button>
          </div>

          <div className="credential-detail-grid">
            <div><span>Issuing authority</span><strong>{selected.issuingAuthority}</strong></div>
            <div><span>Qualification</span><strong>{selected.qualification}</strong></div>
            <div><span>Specialty</span><strong>{selected.specialty}</strong></div>
            <div><span>Registration expiry</span><strong>{selected.registrationExpiryDate ? new Date(selected.registrationExpiryDate).toLocaleDateString() : "Not provided"}</strong></div>
            <div><span>Doctor ID</span><strong>{selected.doctorId?.doctorId || "—"}</strong></div>
            <div><span>Department</span><strong>{selected.doctorId?.departmentId?.name || "See doctor profile"}</strong></div>
          </div>

          <h3>Supporting documents</h3>
          <div className="credential-document-list">
            {(selected.documents || []).map(doc => (
              <div className="credential-document" key={doc._id}>
                <span>▤ {doc.originalName}</span>
                <button
                  type="button"
                  disabled={openingDocument === doc._id}
                  onClick={() => openDocument(selected, doc)}
                >
                  {openingDocument === doc._id ? "Opening..." : "Download"}
                </button>
              </div>
            ))}
            {!selected.documents?.length && <p>No documents are listed.</p>}
          </div>

          <form className="credential-review-form" onSubmit={submitReview}>
            <h3>Administrator decision</h3>

            <label htmlFor="credential-decision">Decision *</label>
            <select
              id="credential-decision"
              value={decision}
              onChange={e => setDecision(e.target.value)}
              required
            >
              <option value="">Select decision</option>
              <option value="VERIFIED">Verify credential</option>
              <option value="REJECTED">Reject credential</option>
            </select>

            <label htmlFor="credential-reference">Verification reference</label>
            <input
              id="credential-reference"
              value={reference}
              onChange={e => setReference(e.target.value)}
              maxLength={150}
              placeholder="Official verification reference (optional)"
            />

            <label htmlFor="credential-reason">Review reason *</label>
            <textarea
              id="credential-reason"
              value={reason}
              onChange={e => setReason(e.target.value)}
              maxLength={1000}
              rows={4}
              required
              placeholder="Record what was checked and the reason for this decision..."
            />

            <button
              className="credential-submit-review"
              type="submit"
              disabled={saving || !decision || !reason.trim()}
            >
              {saving ? "Submitting..." : "Submit decision"}
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
