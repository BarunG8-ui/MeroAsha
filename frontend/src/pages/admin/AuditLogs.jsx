
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { apiRequest } from "../../services/api";

const API = "http://localhost:5001/api";

const styles = {
  card: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: 14,
    padding: 20,
  },
  input: {
    padding: "11px 12px",
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    fontSize: 14,
    minWidth: 150,
    background: "#fff",
  },
  button: {
    padding: "10px 16px",
    border: 0,
    borderRadius: 8,
    cursor: "pointer",
    fontWeight: 600,
  },
};

const MODULE_OPTIONS = [
  "AUTH",
  "USER",
  "PATIENT",
  "DEPARTMENT",
  "DOCTOR",
  "APPOINTMENT",
  "QUEUE",
  "CONSULTATION",
  "MEDICAL_RECORD",
  "LABORATORY",
  "PHARMACY",
  "BLOOD_BANK",
  "AMBULANCE",
  "EMERGENCY",
  "PREGNANCY",
  "NOTIFICATION",
  "ADMIN",
];

function formatDate(date) {
  if (!date) return "—";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleString();
}

function StatusBadge({ status }) {
  const success = status === "SUCCESS";

  return (
    <span
      style={{
        display: "inline-block",
        padding: "5px 10px",
        borderRadius: 20,
        fontSize: 12,
        fontWeight: 700,
        background: success ? "#dcfce7" : "#fee2e2",
        color: success ? "#166534" : "#991b1b",
      }}
    >
      {status || "UNKNOWN"}
    </span>
  );
}

export default function AuditLogs() {
  const { token } = useAuth();

  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 1,
    totalLogs: 0,
    limit: 20,
  });

  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({
    search: "",
    module: "",
    action: "",
    status: "",
    from: "",
    to: "",
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedLog, setSelectedLog] = useState(null);
  const [doctorNames, setDoctorNames] = useState({});
  const [departmentNames, setDepartmentNames] = useState({});

  const loadLogs = useCallback(
    async (page = 1) => {
      if (!token) {
        setError("Please sign in again to access audit logs.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "20",
        });

        Object.entries(filters).forEach(([key, value]) => {
          if (value) params.append(key, value);
        });

        const response = await fetch(
          `${API}/admin/audit-logs?${params.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            result.message || "Unable to retrieve audit logs."
          );
        }

        setLogs(Array.isArray(result.data) ? result.data : []);

        setPagination(
          result.pagination || {
            currentPage: 1,
            totalPages: 1,
            totalLogs: 0,
            limit: 20,
          }
        );
      } catch (err) {
        setError(err.message || "Failed to load audit logs.");
        setLogs([]);
      } finally {
        setLoading(false);
      }
    },
    [token, filters]
  );

  useEffect(() => {
    loadLogs(1);
  }, [loadLogs]);

  // Load doctor and department names for audit history.
  useEffect(() => {
    let cancelled = false;

    const loadReferenceNames = async () => {
      try {
        const [doctorResult, departmentResult] = await Promise.all([
          apiRequest("/doctors"),
          apiRequest("/departments"),
        ]);

        if (cancelled) return;

        const doctors = Array.isArray(doctorResult.doctors)
          ? doctorResult.doctors
          : [];

        const departments = Array.isArray(departmentResult.departments)
          ? departmentResult.departments
          : [];

        setDoctorNames(
          Object.fromEntries(
            doctors.map((doctor) => [
              String(doctor._id),
              doctor.userId?.name || doctor.name || doctor.doctorId || "Unknown Doctor",
            ])
          )
        );

        setDepartmentNames(
          Object.fromEntries(
            departments.map((department) => [
              String(department._id),
              department.name || "Unknown Department",
            ])
          )
        );
      } catch (err) {
        console.error("Unable to load audit reference names:", err);
      }
    };

    loadReferenceNames();

    return () => {
      cancelled = true;
    };
  }, []);

  function updateFilter(event) {
    const { name, value } = event.target;

    setFilters((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function applySearch(event) {
    event.preventDefault();

    setFilters((previous) => ({
      ...previous,
      search: searchInput.trim(),
    }));
  }

  function clearFilters() {
    setSearchInput("");

    setFilters({
      search: "",
      module: "",
      action: "",
      status: "",
      from: "",
      to: "",
    });
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {/* SUMMARY */}
      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 14,
        }}
      >
        <div style={styles.card}>
          <div style={{ color: "#64748b", fontSize: 14 }}>
            Total Activities
          </div>
          <strong style={{ display: "block", fontSize: 30, marginTop: 8 }}>
            {loading ? "—" : pagination.totalLogs}
          </strong>
        </div>

        <div style={styles.card}>
          <div style={{ color: "#64748b", fontSize: 14 }}>
            Current Page
          </div>
          <strong style={{ display: "block", fontSize: 30, marginTop: 8 }}>
            {loading ? "—" : pagination.currentPage}
          </strong>
        </div>

        <div style={styles.card}>
          <div style={{ color: "#64748b", fontSize: 14 }}>
            Total Pages
          </div>
          <strong style={{ display: "block", fontSize: 30, marginTop: 8 }}>
            {loading ? "—" : pagination.totalPages}
          </strong>
        </div>
      </section>

      {/* FILTERS */}
      <section style={styles.card}>
        <h2 style={{ marginTop: 0, fontSize: 19 }}>
          Search and Filter Activities
        </h2>

        <form
          onSubmit={applySearch}
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            alignItems: "center",
          }}
        >
          <input
            placeholder="Search user, email or activity..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            style={{ ...styles.input, flex: "1 1 230px" }}
          />

          <select
            name="module"
            value={filters.module}
            onChange={updateFilter}
            style={styles.input}
          >
            <option value="">All Modules</option>
            {MODULE_OPTIONS.map((module) => (
              <option key={module} value={module}>
                {module.replaceAll("_", " ")}
              </option>
            ))}
          </select>

          <select
            name="status"
            value={filters.status}
            onChange={updateFilter}
            style={styles.input}
          >
            <option value="">All Statuses</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILED">Failed</option>
          </select>

          <input
            type="text"
            name="action"
            placeholder="Action (e.g. CREATE)"
            value={filters.action}
            onChange={updateFilter}
            style={styles.input}
          />

          <input
            type="date"
            name="from"
            value={filters.from}
            onChange={updateFilter}
            style={styles.input}
          />

          <input
            type="date"
            name="to"
            value={filters.to}
            onChange={updateFilter}
            style={styles.input}
          />

          <button
            type="submit"
            style={{
              ...styles.button,
              background: "#0f766e",
              color: "#fff",
            }}
          >
            Search
          </button>

          <button
            type="button"
            onClick={clearFilters}
            style={{
              ...styles.button,
              background: "#e2e8f0",
              color: "#334155",
            }}
          >
            Clear
          </button>

          <button
            type="button"
            onClick={() => loadLogs(pagination.currentPage)}
            style={{
              ...styles.button,
              background: "#dbeafe",
              color: "#1e40af",
            }}
          >
            Refresh
          </button>
        </form>
      </section>

      {/* ERROR */}
      {error && (
        <div
          role="alert"
          style={{
            padding: 14,
            background: "#fee2e2",
            color: "#991b1b",
            borderRadius: 10,
          }}
        >
          {error}
        </div>
      )}

      {/* AUDIT LOG TABLE */}
      <section style={styles.card}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 16,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 19 }}>
            Activity History
          </h2>

          <span style={{ color: "#64748b", fontSize: 13 }}>
            {pagination.totalLogs} records found
          </span>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              minWidth: 1050,
              borderCollapse: "collapse",
              fontSize: 14,
            }}
          >
            <thead>
              <tr style={{ background: "#f8fafc", textAlign: "left" }}>
                {[
                  "User",
                  "Role",
                  "Action",
                  "Module",
                  "Description",
                  "Status",
                  "IP Address",
                  "Date & Time",
                  "Details",
                ].map((heading) => (
                  <th
                    key={heading}
                    style={{
                      padding: 13,
                      borderBottom: "1px solid #e2e8f0",
                      color: "#475569",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {loading && (
                <tr>
                  <td
                    colSpan={9}
                    style={{ padding: 35, textAlign: "center" }}
                  >
                    Loading audit logs...
                  </td>
                </tr>
              )}

              {!loading && logs.map((log) => (
                <tr key={log._id}>
                  <td style={{ padding: 13, borderBottom: "1px solid #f1f5f9" }}>
                    <strong>{log.actorName || "Unknown User"}</strong>
                    <div style={{ color: "#64748b", fontSize: 12 }}>
                      {log.actorEmail || "—"}
                    </div>
                  </td>

                  <td style={{ padding: 13 }}>
                    {log.actorRole || "—"}
                  </td>

                  <td style={{ padding: 13 }}>
                    {log.action || "—"}
                  </td>

                  <td style={{ padding: 13 }}>
                    {log.module || "—"}
                  </td>

                  <td
                    style={{
                      padding: 13,
                      maxWidth: 260,
                      whiteSpace: "normal",
                    }}
                  >
                    {log.description || "—"}
                  </td>

                  <td style={{ padding: 13 }}>
                    <StatusBadge status={log.status} />
                  </td>

                  <td style={{ padding: 13 }}>
                    {log.ipAddress || "—"}
                  </td>

                  <td style={{ padding: 13, whiteSpace: "nowrap" }}>
                    {formatDate(log.createdAt)}
                  </td>
                  <td style={{ padding: 13 }}>
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      style={{
                        ...styles.button,
                        padding: "7px 11px",
                        background: "#e0f2fe",
                        color: "#075985",
                      }}
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))}

              {!loading && logs.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    style={{
                      padding: 35,
                      textAlign: "center",
                      color: "#64748b",
                    }}
                  >
                    No audit logs found.
                    <div style={{ fontSize: 13, marginTop: 6 }}>
                      Activities will appear here once they are recorded.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            marginTop: 20,
          }}
        >
          <span style={{ color: "#64748b", fontSize: 13 }}>
            Page {pagination.currentPage} of {pagination.totalPages}
          </span>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              disabled={loading || pagination.currentPage <= 1}
              onClick={() => loadLogs(pagination.currentPage - 1)}
              style={{
                ...styles.button,
                background: "#e2e8f0",
                opacity: pagination.currentPage <= 1 ? 0.5 : 1,
              }}
            >
              Previous
            </button>

            <button
              type="button"
              disabled={
                loading ||
                pagination.currentPage >= pagination.totalPages
              }
              onClick={() => loadLogs(pagination.currentPage + 1)}
              style={{
                ...styles.button,
                background: "#0f766e",
                color: "#fff",
                opacity:
                  pagination.currentPage >= pagination.totalPages ? 0.5 : 1,
              }}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {selectedLog && (
        <div
          onClick={() => setSelectedLog(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(15, 23, 42, 0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-details-title"
            onClick={(event) => event.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 760,
              maxHeight: "85vh",
              overflowY: "auto",
              background: "#fff",
              borderRadius: 14,
              padding: 24,
              boxShadow: "0 20px 50px rgba(0,0,0,0.25)",
            }}
          >
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              marginBottom: 20,
            }}>
              <h2 id="audit-details-title" style={{ margin: 0 }}>
                Audit Record Details
              </h2>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                style={{
                  ...styles.button,
                  background: "#f1f5f9",
                  color: "#334155",
                }}
              >
                Close
              </button>
            </div>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: 14,
            }}>
              {[
                ["Actor", selectedLog.actorName],
                ["Email", selectedLog.actorEmail],
                ["Role", selectedLog.actorRole],
                ["Action", selectedLog.action],
                ["Module", selectedLog.module],
                ["Status", selectedLog.status],
                ["Date & Time", formatDate(selectedLog.createdAt)],
                ["IP Address", selectedLog.ipAddress],
                ["Resource Type", selectedLog.resourceType],
                ["Resource ID", selectedLog.resourceId],
              ].map(([label, value]) => (
                <div key={label} style={{
                  padding: 12,
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 9,
                  minWidth: 0,
                }}>
                  <div style={{ color: "#64748b", fontSize: 12, marginBottom: 5 }}>
                    {label}
                  </div>
                  <div style={{
                    color: "#0f172a",
                    fontWeight: 600,
                    fontSize: 14,
                    overflowWrap: "anywhere",
                  }}>
                    {value || "—"}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 18 }}>
              <h3 style={{ fontSize: 15 }}>Description</h3>
              <p style={{
                padding: 13,
                background: "#f8fafc",
                borderRadius: 9,
                lineHeight: 1.6,
              }}>
                {selectedLog.description || "No description available."}
              </p>
            </div>

            {selectedLog.module === "APPOINTMENT" &&
             selectedLog.action === "RESCHEDULE" &&
             selectedLog.metadata && (
              <div style={{ marginTop: 22 }}>
                <h3>Appointment Reschedule History</h3>
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                  gap: 14,
                }}>
                  {[
                    ["Previous Details", selectedLog.metadata.previous],
                    ["Updated Details", selectedLog.metadata.updated],
                  ].map(([heading, details]) => (
                    <div key={heading} style={{
                      padding: 15,
                      border: "1px solid #e2e8f0",
                      borderRadius: 10,
                    }}>
                      <h4 style={{ margin: "0 0 12px", color: "#0f766e" }}>
                        {heading}
                      </h4>
                      {details ? Object.entries(details).map(([key, value]) => (
                        <div key={key} style={{
                          marginBottom: 10,
                          overflowWrap: "anywhere",
                        }}>
                          <div style={{
                            color: "#64748b",
                            fontSize: 12,
                            textTransform: "capitalize",
                          }}>
                            {key.replace(/([A-Z])/g, " $1").replace(/_/g, " ")}
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>
                            {key === "appointmentDate"
                              ? formatDate(value)
                              : key === "doctorId"
                                ? `${doctorNames[String(value)] || "Doctor not found"}${doctorNames[String(value)] ? ` (${value})` : ""}`
                                : key === "departmentId"
                                  ? `${departmentNames[String(value)] || "Department not found"}${departmentNames[String(value)] ? ` (${value})` : ""}`
                                  : String(value ?? "—")}
                          </div>
                        </div>
                      )) : (
                        <p style={{ color: "#64748b", fontSize: 13 }}>
                          No details recorded.
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedLog.metadata &&
             !(selectedLog.module === "APPOINTMENT" &&
               selectedLog.action === "RESCHEDULE") && (
              <div style={{ marginTop: 20 }}>
                <h3>Additional Metadata</h3>
                <pre style={{
                  padding: 14,
                  background: "#f8fafc",
                  borderRadius: 9,
                  overflowX: "auto",
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                  fontSize: 12,
                }}>
                  {JSON.stringify(selectedLog.metadata, null, 2)}
                </pre>
              </div>
            )}

            <div style={{ marginTop: 18, color: "#64748b", fontSize: 12 }}>
              Audit record ID: {selectedLog._id || "—"}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
