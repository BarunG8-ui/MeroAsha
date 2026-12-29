import { useCallback, useEffect, useState } from "react";
import { apiRequest, apiUpload } from "../../services/api";
import "./DoctorCredentials.css";

const initialForm = {
  registrationNumber: "",
  issuingAuthority: "",
  qualification: "",
  specialty: "",
  registrationExpiryDate: "",
};

const getCredentials = (response) => {
  if (Array.isArray(response)) return response;
  return (
    response?.credentials ||
    response?.doctorCredentials ||
    response?.data?.credentials ||
    response?.data ||
    []
  );
};

const formatDate = (value) => {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN");
};

function DoctorCredentials() {
  const [form, setForm] = useState(initialForm);
  const [documents, setDocuments] = useState([]);
  const [credentials, setCredentials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadCredentials = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/doctor-credentials/my");
      setCredentials(getCredentials(response));
    } catch (err) {
      setError(err.message || "Unable to load credential submissions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCredentials();
  }, [loadCredentials]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleFiles = (event) => {
    setDocuments(Array.from(event.target.files || []));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (documents.length < 1 || documents.length > 3) {
      setError("Please select between 1 and 3 supporting documents.");
      return;
    }

    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
    ];

    if (documents.some((file) => !allowedTypes.includes(file.type))) {
      setError("Only PDF, JPEG and PNG documents are accepted.");
      return;
    }

    if (documents.some((file) => file.size > 5 * 1024 * 1024)) {
      setError("Each document must be 5 MB or smaller.");
      return;
    }

    const payload = new FormData();

    Object.entries(form).forEach(([key, value]) => {
      if (value.trim()) payload.append(key, value.trim());
    });

    documents.forEach((file) => payload.append("documents", file));

    try {
      setSubmitting(true);

      await apiUpload("/doctor-credentials/submit", payload);

      setSuccess("Credential documents submitted for verification.");
      setForm(initialForm);
      setDocuments([]);

      const fileInput = document.getElementById("credential-documents");
      if (fileInput) fileInput.value = "";

      await loadCredentials();
    } catch (err) {
      setError(err.message || "Credential submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const statusClass = (status) =>
    `credential-status credential-status-${String(status || "unknown").toLowerCase()}`;

  return (
    <main className="doctor-credentials">
      <header className="credential-page-header">
        <div>
          <span className="credential-eyebrow">PROFESSIONAL PROFILE</span>
          <h1>Doctor Credentials</h1>
          <p>
            Submit your professional registration and supporting documents
            for institutional verification.
          </p>
        </div>

        <button
          type="button"
          className="credential-refresh"
          onClick={loadCredentials}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "↻ Refresh"}
        </button>
      </header>

      {error && <div className="credential-alert credential-alert-error">{error}</div>}
      {success && <div className="credential-alert credential-alert-success">{success}</div>}

      <section className="credential-notice">
        <strong>Verification process</strong>
        <p>
          Submission does not automatically verify your professional
          registration or grant clinical privileges. The hospital
          administrator must review the submitted information.
        </p>
      </section>

      <section className="credential-card">
        <div className="credential-section-heading">
          <div>
            <h2>Professional registration</h2>
            <p>Enter the details exactly as they appear on your documents.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="credential-form-grid">
            <div className="credential-field">
              <label htmlFor="registrationNumber">Registration number *</label>
              <input
                id="registrationNumber"
                name="registrationNumber"
                value={form.registrationNumber}
                onChange={handleChange}
                maxLength={150}
                required
                placeholder="Professional registration number"
              />
            </div>

            <div className="credential-field">
              <label htmlFor="issuingAuthority">Issuing authority *</label>
              <input
                id="issuingAuthority"
                name="issuingAuthority"
                value={form.issuingAuthority}
                onChange={handleChange}
                maxLength={150}
                required
                placeholder="Medical council or authority"
              />
            </div>

            <div className="credential-field">
              <label htmlFor="qualification">Qualification *</label>
              <input
                id="qualification"
                name="qualification"
                value={form.qualification}
                onChange={handleChange}
                maxLength={150}
                required
                placeholder="e.g. MBBS, MD"
              />
            </div>

            <div className="credential-field">
              <label htmlFor="specialty">Specialty *</label>
              <input
                id="specialty"
                name="specialty"
                value={form.specialty}
                onChange={handleChange}
                maxLength={150}
                required
                placeholder="Registered specialty"
              />
            </div>

            <div className="credential-field">
              <label htmlFor="registrationExpiryDate">Registration expiry date</label>
              <input
                id="registrationExpiryDate"
                type="date"
                name="registrationExpiryDate"
                value={form.registrationExpiryDate}
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="credential-field credential-file-field">
            <label htmlFor="credential-documents">Supporting documents *</label>
            <input
              id="credential-documents"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              multiple
              onChange={handleFiles}
              required
            />
            <small>
              Upload 1–3 documents. PDF, JPEG or PNG. Maximum 5 MB per file.
            </small>

            {documents.length > 0 && (
              <ul className="credential-selected-files">
                {documents.map((file, index) => (
                  <li key={`${file.name}-${index}`}>
                    {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="credential-form-actions">
            <button
              type="submit"
              className="credential-submit"
              disabled={submitting}
            >
              {submitting ? "Submitting..." : "Submit for verification"}
            </button>
          </div>
        </form>
      </section>

      <section className="credential-card credential-history">
        <div className="credential-section-heading">
          <div>
            <h2>Verification history</h2>
            <p>Track the review status of your submissions.</p>
          </div>
          <strong>{credentials.length} Submissions</strong>
        </div>

        {loading ? (
          <div className="credential-empty">Loading submissions...</div>
        ) : credentials.length === 0 ? (
          <div className="credential-empty">
            No credential submissions found.
          </div>
        ) : (
          <div className="credential-table-wrap">
            <table className="credential-table">
              <thead>
                <tr>
                  <th>Registration number</th>
                  <th>Qualification</th>
                  <th>Specialty</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Review details</th>
                </tr>
              </thead>
              <tbody>
                {credentials.map((item) => (
                  <tr key={item._id}>
                    <td>{item.registrationNumber || "—"}</td>
                    <td>{item.qualification || "—"}</td>
                    <td>{item.specialty || "—"}</td>
                    <td>{formatDate(item.submittedAt || item.createdAt)}</td>
                    <td>
                      <span className={statusClass(item.status)}>
                        {String(item.status || "UNKNOWN").replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>{item.reviewReason || "Awaiting review"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default DoctorCredentials;
