
import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";

const API_BASE_URL = "http://localhost:5001/api";

const MODULES = {
  appointments: {
    title: "My Appointments",
    description: "Appointments assigned to you.",
    endpoint: "/appointments/doctor/my",
    type: "appointments",
  },
  queue: {
    title: "Patient Queue",
    description: "View and manage today's patient queue.",
    endpoint: "/queue/doctor/my",
    type: "queue",
  },
  consultations: {
    title: "Consultations",
    description: "Continue consultations for your appointments.",
    endpoint: null,
    type: "consultations",
  },
  patients: {
    title: "Patient Records",
    description: "Medical records accessible to you.",
    endpoint: "/medical-records",
    type: "patients",
  },
  prescriptions: {
    title: "Prescriptions",
    description: "Prescriptions created during consultations.",
    endpoint: "/prescriptions/doctor/my",
    type: "prescriptions",
  },
};

const styles = {
  page: {
    padding: 24,
    color: "#172033",
    maxWidth: 1400,
    margin: "0 auto",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    flexWrap: "wrap",
    marginBottom: 24,
  },
  description: { color: "#64748b", marginTop: 6 },
  button: {
    border: 0,
    borderRadius: 8,
    padding: "10px 16px",
    background: "#2563eb",
    color: "#fff",
    cursor: "pointer",
    textDecoration: "none",
    display: "inline-block",
    fontSize: 14,
  },
  secondaryButton: {
    border: "1px solid #cbd5e1",
    borderRadius: 8,
    padding: "8px 12px",
    background: "#fff",
    color: "#334155",
    cursor: "pointer",
    textDecoration: "none",
    display: "inline-block",
    fontSize: 13,
  },
  card: {
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: 20,
    marginBottom: 18,
  },
  error: {
    background: "#fef2f2",
    color: "#991b1b",
    border: "1px solid #fecaca",
    borderRadius: 10,
    padding: 16,
    marginBottom: 16,
  },
  success: {
    background: "#f0fdf4",
    color: "#166534",
    border: "1px solid #bbf7d0",
    borderRadius: 10,
    padding: 16,
    marginBottom: 16,
  },
  tableWrapper: { overflowX: "auto" },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    textAlign: "left",
  },
  th: {
    background: "#f8fafc",
    padding: 12,
    borderBottom: "1px solid #e2e8f0",
    whiteSpace: "nowrap",
  },
  td: {
    padding: 12,
    borderBottom: "1px solid #e2e8f0",
    verticalAlign: "top",
  },
  badge: {
    padding: "4px 8px",
    borderRadius: 20,
    background: "#eff6ff",
    color: "#1d4ed8",
    fontSize: 12,
    fontWeight: 600,
    display: "inline-block",
  },
  muted: {
    color: "#64748b",
    fontSize: 13,
  },
};

function getToken() {
  return (
    localStorage.getItem("meroasha_token") ||
    localStorage.getItem("token")
  );
}

async function apiRequest(path, options = {}) {
  const token = getToken();

  if (!token) {
    throw new Error("Your login session is missing. Please log in again.");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.message ||
        result.error ||
        `Request failed (${response.status})`
    );
  }

  return result;
}

function extractRecords(result, type) {
  if (Array.isArray(result)) {
    return result;
  }

  const keys = {
    appointments: ["appointments", "data", "results"],
    queue: ["queue", "queues", "data", "results"],
    patients: ["medicalRecords", "records", "data", "results"],
    prescriptions: ["prescriptions", "data", "results"],
  };

  for (const key of keys[type] || []) {
    if (Array.isArray(result?.[key])) {
      return result[key];
    }
  }

  return [];
}

function display(value) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "object") {
    return (
      value.name ||
      value.fullName ||
      value.patientId ||
      value.appointmentId ||
      value.doctorId ||
      value._id ||
      "—"
    );
  }

  return String(value);
}

function formatDate(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString();
}

function patientName(record) {
  const patient = record?.patientId || record?.patient || {};

  if (typeof patient === "string") {
    return patient;
  }

  const user = patient?.userId || patient?.user || {};

  if (typeof user === "string") {
    return patient?.patientId || user;
  }

  return (
    user?.name ||
    user?.fullName ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    patient?.fullName ||
    patient?.name ||
    patient?.patientId ||
    "Patient"
  );
}

/*
 * FIX: The consultation route requires the MongoDB appointment _id.
 *
 * A display ID such as APT-123456 must never be passed to the
 * consultation controller as the MongoDB ID.
 */
function getAppointmentMongoId(record) {
  if (!record || typeof record !== "object") {
    return "";
  }

  const populatedAppointment =
    record.appointment && typeof record.appointment === "object"
      ? record.appointment
      : record.appointmentId &&
          typeof record.appointmentId === "object"
        ? record.appointmentId
        : null;

  const candidates = [
    populatedAppointment?._id,
    populatedAppointment?.id,
    record.mongoId,
    record.appointmentMongoId,
    record._id,
    typeof record.appointmentId === "string"
      ? record.appointmentId
      : "",
    typeof record.appointment === "string"
      ? record.appointment
      : "",
  ];

  for (const candidate of candidates) {
    const id = candidate == null ? "" : String(candidate);

    if (/^[a-fA-F0-9]{24}$/.test(id)) {
      return id;
    }
  }

  return "";
}

function getAppointmentDisplayId(record) {
  const appointment =
    record?.appointmentId && typeof record.appointmentId === "object"
      ? record.appointmentId
      : record?.appointment && typeof record.appointment === "object"
        ? record.appointment
        : null;

  return (
    appointment?.appointmentId ||
    (typeof record?.appointmentId === "string"
      ? record.appointmentId
      : "") ||
    record?.appointmentCode ||
    record?.appointmentNumber ||
    "—"
  );
}

function patientProfileId(record) {
  const patient = record?.patientId || record?.patient;

  if (typeof patient === "string") {
    return patient;
  }

  return patient?._id || patient?.id || "";
}

function StatusBadge({ status }) {
  return (
    <span style={styles.badge}>
      {String(status || "UNKNOWN").replaceAll("_", " ")}
    </span>
  );
}

export default function DoctorModulePage() {
  const location = useLocation();
  const moduleName = location.pathname.split("/")[2];
  const config = MODULES[moduleName];

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");

  const loadRecords = useCallback(async () => {
    setError("");
    setNotice("");

    if (!config?.endpoint) {
      setRecords([]);
      return;
    }

    setLoading(true);

    try {
      const result = await apiRequest(config.endpoint);
      setRecords(extractRecords(result, config.type));
    } catch (err) {
      setError(err.message || "Unable to load records.");
    } finally {
      setLoading(false);
    }
  }, [config?.endpoint, config?.type]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setRecords([]);
      setError("");
      setNotice("");

      if (!config?.endpoint) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const result = await apiRequest(config.endpoint);

        if (!cancelled) {
          setRecords(extractRecords(result, config.type));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load records.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [config?.endpoint, config?.type]);

  async function queueAction(path, id) {
    setBusyId(id);
    setError("");
    setNotice("");

    try {
      const result = await apiRequest(path, {
        method: "PATCH",
      });

      setNotice(result.message || "Queue updated successfully.");
      await loadRecords();
    } catch (err) {
      setError(err.message || "Unable to update queue.");
    } finally {
      setBusyId("");
    }
  }

  if (!config) {
    return (
      <main style={styles.page}>
        <h1>Doctor module not found</h1>
        <Link to="/doctor/dashboard">Return to dashboard</Link>
      </main>
    );
  }

  return (
    <main style={styles.page}>
      <div style={styles.header}>
        <div>
          <h1>{config.title}</h1>
          <p style={styles.description}>{config.description}</p>
        </div>

        <Link to="/doctor/dashboard" style={styles.button}>
          Doctor Dashboard
        </Link>
      </div>

      {notice && (
        <div role="status" style={styles.success}>
          {notice}
        </div>
      )}

      {error && (
        <div role="alert" style={styles.error}>
          <strong>Unable to complete request</strong>
          <p>{error}</p>
          <button
            type="button"
            style={styles.secondaryButton}
            onClick={loadRecords}
          >
            Try again
          </button>
        </div>
      )}

      {loading && (
        <p>Loading {config.title.toLowerCase()}...</p>
      )}

      {config.type === "consultations" && (
        <section style={styles.card}>
          <h2>Consultation workspace</h2>
          <p>
            Select an appointment from your appointment list to open
            its consultation form.
          </p>
          <Link
            to="/doctor/appointments"
            style={styles.button}
          >
            View appointments
          </Link>
        </section>
      )}

      {!loading &&
        config.endpoint &&
        !error &&
        records.length === 0 && (
          <section style={styles.card}>
            <h2>No records found</h2>
            <p>
              There are no records available for this section.
            </p>
            <button
              type="button"
              style={styles.secondaryButton}
              onClick={loadRecords}
            >
              Refresh
            </button>
          </section>
        )}

      {!loading &&
        config.type === "appointments" &&
        records.length > 0 && (
          <section style={styles.card}>
            <div style={styles.header}>
              <h2>Appointment list</h2>
              <button
                type="button"
                style={styles.secondaryButton}
                onClick={loadRecords}
              >
                Refresh
              </button>
            </div>

            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Appointment</th>
                    <th style={styles.th}>Patient</th>
                    <th style={styles.th}>Date</th>
                    <th style={styles.th}>Reason</th>
                    <th style={styles.th}>Status</th>
                    <th style={styles.th}>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {records.map((item, index) => {
                    const mongoId = getAppointmentMongoId(item);

                    return (
                      <tr key={item._id || mongoId || index}>
                        <td style={styles.td}>
                          {getAppointmentDisplayId(item)}
                        </td>

                        <td style={styles.td}>
                          {patientName(item)}
                        </td>

                        <td style={styles.td}>
                          {formatDate(
                            item.appointmentDate ||
                              item.date ||
                              item.appointment?.appointmentDate ||
                              item.appointmentId?.appointmentDate
                          )}
                        </td>

                        <td style={styles.td}>
                          {display(item.reason || item.notes)}
                        </td>

                        <td style={styles.td}>
                          <StatusBadge status={item.status} />
                        </td>

                        <td style={styles.td}>
                          {mongoId ? (
                            <Link
                              to={`/doctor/consultation/${mongoId}`}
                              style={styles.secondaryButton}
                            >
                              Open consultation
                            </Link>
                          ) : (
                            <span
                              style={styles.muted}
                              title="This record did not provide a MongoDB appointment ID."
                            >
                              Missing appointment ID
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

      {!loading &&
        config.type === "queue" &&
        records.length > 0 && (
          <section style={styles.card}>
            <div style={styles.header}>
              <h2>Today's queue</h2>
              <button
                type="button"
                style={styles.secondaryButton}
                onClick={loadRecords}
              >
                Refresh
              </button>
            </div>

            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Token</th>
                    <th style={styles.th}>Patient</th>
                    <th style={styles.th}>Appointment</th>
                    <th style={styles.th}>Status</th>
                    <th style={styles.th}>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {records.map((item, index) => (
                    <tr key={item._id || index}>
                      <td style={styles.td}>
                        {display(item.tokenNumber)}
                      </td>

                      <td style={styles.td}>
                        {patientName(item)}
                      </td>

                      <td style={styles.td}>
                        {getAppointmentDisplayId(item)}
                      </td>

                      <td style={styles.td}>
                        <StatusBadge status={item.status} />
                      </td>

                      <td style={styles.td}>
                        {item._id && item.status === "WAITING" && (
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            style={styles.secondaryButton}
                            onClick={() =>
                              queueAction(
                                `/queue/${item._id}/start`,
                                item._id
                              )
                            }
                          >
                            {busyId === item._id ? "Working..." : "Start"}
                          </button>
                        )}

                        {item._id && item.status === "CALLED" && (
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            style={styles.secondaryButton}
                            onClick={() =>
                              queueAction(
                                `/queue/${item._id}/start`,
                                item._id
                              )
                            }
                          >
                            {busyId === item._id
                              ? "Working..."
                              : "Start consultation"}
                          </button>
                        )}

                        {item._id &&
                          item.status === "IN_CONSULTATION" && (
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              style={styles.secondaryButton}
                              onClick={() =>
                                queueAction(
                                  `/queue/${item._id}/complete`,
                                  item._id
                                )
                              }
                            >
                              {busyId === item._id
                                ? "Working..."
                                : "Complete"}
                            </button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

      {!loading &&
        config.type === "patients" &&
        records.length > 0 && (
          <section style={styles.card}>
            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Patient</th>
                    <th style={styles.th}>Record</th>
                    <th style={styles.th}>Created</th>
                    <th style={styles.th}>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {records.map((item, index) => {
                    const id = patientProfileId(item);

                    return (
                      <tr key={item._id || index}>
                        <td style={styles.td}>
                          {patientName(item)}
                        </td>

                        <td style={styles.td}>
                          {display(item.recordId || item._id)}
                        </td>

                        <td style={styles.td}>
                          {formatDate(item.createdAt)}
                        </td>

                        <td style={styles.td}>
                          {id ? (
                            <Link
                              to={`/doctor/patient/${id}/medical-record`}
                              style={styles.secondaryButton}
                            >
                              Manage record
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

      {!loading &&
        config.type === "prescriptions" &&
        records.length > 0 && (
          <section style={styles.card}>
            <div style={styles.header}>
              <h2>Prescription records</h2>
              <button
                type="button"
                style={styles.secondaryButton}
                onClick={loadRecords}
              >
                Refresh
              </button>
            </div>

            <div style={styles.tableWrapper}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Prescription ID</th>
                    <th style={styles.th}>Patient</th>
                    <th style={styles.th}>Medicines</th>
                    <th style={styles.th}>Prescribed date</th>
                    <th style={styles.th}>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {records.map((item, index) => (
                    <tr
                      key={item._id || item.prescriptionId || index}
                    >
                      <td style={styles.td}>
                        {display(item.prescriptionId)}
                      </td>

                      <td style={styles.td}>
                        {patientName(item)}
                      </td>

                      <td style={styles.td}>
                        {Array.isArray(item.medicines) &&
                        item.medicines.length > 0 ? (
                          <ul style={{ margin: 0, paddingLeft: 18 }}>
                            {item.medicines.map(
                              (medicine, medicineIndex) => (
                                <li
                                  key={medicine._id || medicineIndex}
                                  style={{ marginBottom: 6 }}
                                >
                                  <strong>
                                    {medicine.medicineName ||
                                      display(medicine.medicineId)}
                                  </strong>
                                  <br />
                                  {medicine.dosage || "—"} ·{" "}
                                  {medicine.frequency || "—"}
                                  <br />
                                  Duration: {medicine.duration || "—"}
                                  {medicine.instructions
                                    ? ` · ${medicine.instructions}`
                                    : ""}
                                </li>
                              )
                            )}
                          </ul>
                        ) : (
                          "No medicine details"
                        )}
                      </td>

                      <td style={styles.td}>
                        {formatDate(
                          item.prescribedAt || item.createdAt
                        )}
                      </td>

                      <td style={styles.td}>
                        <StatusBadge status={item.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
    </main>
  );
}
