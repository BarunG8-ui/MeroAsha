import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../../services/api";
import "./DoctorLabRequests.css";

function extractArray(response, keys = []) {
  if (Array.isArray(response)) return response;

  for (const key of keys) {
    if (Array.isArray(response?.[key])) return response[key];
  }

  if (response?.data) {
    if (Array.isArray(response.data)) return response.data;

    for (const key of keys) {
      if (Array.isArray(response.data?.[key])) {
        return response.data[key];
      }
    }
  }

  return [];
}

function patientName(patient) {
  if (!patient) return "Unknown patient";

  const user =
    patient.userId && typeof patient.userId === "object"
      ? patient.userId
      : {};

  return (
    patient.fullName ||
    patient.name ||
    user.name ||
    user.fullName ||
    user.name ||
    [user.firstName, user.lastName].filter(Boolean).join(" ") ||
    patient.patientId ||
    "Patient"
  );
}

function DoctorLabRequests() {
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/lab-requests?limit=100");

      setRequests(
        extractArray(response, ["requests", "labRequests", "data"])
      );
    } catch (err) {
      setError(err.message || "Unable to load laboratory requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  return (
    <main className="doctor-lab-dashboard">
      <header className="doctor-lab-dashboard-header">
        <div>
          <h1>Laboratory Requests</h1>
          <p>Manage diagnostic investigations and monitor their progress.</p>
        </div>

        <div className="doctor-lab-dashboard-actions">
          <button
            type="button"
            className="doctor-lab-refresh"
            onClick={loadRequests}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "↻ Refresh"}
          </button>

          <button
            type="button"
            className="doctor-lab-new-button"
            onClick={() => navigate("/doctor/lab-requests/new")}
          >
            + New Laboratory Request
          </button>
        </div>
      </header>

      {error && (
        <div className="doctor-lab-dashboard-error">{error}</div>
      )}

      <section className="doctor-lab-history">
        <div className="doctor-lab-section-heading">
          <div>
            <h2>Laboratory Request History</h2>
            <p>Previously submitted laboratory investigations.</p>
          </div>

          <strong>{requests.length} Requests</strong>
        </div>

        {loading ? (
          <div className="doctor-lab-empty">
            Loading laboratory requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="doctor-lab-empty">
            <h3>No laboratory requests yet</h3>
            <p>Create your first laboratory requisition to get started.</p>
            <button
              type="button"
              className="doctor-lab-new-button"
              onClick={() => navigate("/doctor/lab-requests/new")}
            >
              Create First Request
            </button>
          </div>
        ) : (
          <div className="doctor-lab-table-wrap">
            <table className="doctor-lab-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Patient</th>
                  <th>Tests</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>

              <tbody>
                {requests.map((request) => (
                  <tr key={request._id}>
                    <td>
                      <strong>
                        {request.requestId || request._id}
                      </strong>
                    </td>

                    <td>{patientName(request.patientId)}</td>

                    <td>
                      {Array.isArray(request.tests)
                        ? request.tests.length
                        : 0}
                    </td>

                    <td>
                      <span className="doctor-lab-priority">
                        {request.priority || "NORMAL"}
                      </span>
                    </td>

                    <td>
                      <span className="doctor-lab-status">
                        {request.status || "UNKNOWN"}
                      </span>
                    </td>

                    <td>
                      {request.createdAt
                        ? new Date(request.createdAt).toLocaleDateString()
                        : "—"}
                    </td>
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

export default DoctorLabRequests;
