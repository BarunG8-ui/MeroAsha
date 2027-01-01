
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import {
  createDoctorBloodRequisition,
  getMyDoctorBloodRequisitions,
  getDoctorBloodRequisitionById,
} from "../../services/api";
import "./DoctorBloodRequisitions.css";

const ELIGIBLE_STATUSES = [
  "CHECKED_IN",
  "IN_CONSULTATION",
  "COMPLETED",
];

const BLOOD_GROUPS = [
  "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-",
];

const COMPONENTS = [
  { value: "WHOLE_BLOOD", label: "Whole Blood" },
  { value: "RED_CELLS", label: "Red Cells" },
  { value: "PLASMA", label: "Plasma" },
  { value: "PLATELETS", label: "Platelets" },
  { value: "CRYOPRECIPITATE", label: "Cryoprecipitate" },
];

const initialForm = {
  appointmentId: "",
  bloodGroup: "",
  componentType: "RED_CELLS",
  unitsRequired: "1",
  urgency: "NORMAL",
  reason: "",
  clinicalIndication: "",
  requiredBy: "",
  transfusionDate: "",
  remarks: "",
};

function getPatient(appointment) {
  return appointment?.patientId || null;
}

function getPatientName(patient) {
  const account = patient?.userId;

  return (
    account?.name ||
    patient?.name ||
    patient?.fullName ||
    patient?.patientId ||
    "Unknown patient"
  );
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString();
}

function displayValue(value) {
  if (!value) return "—";

  if (typeof value === "object") {
    return (
      value.name ||
      value.fullName ||
      value.patientId ||
      value.appointmentId ||
      "—"
    );
  }

  return String(value);
}

function StatusBadge({ status }) {
  const value = status || "UNKNOWN";

  return (
    <span className={`doctor-blood-status status-${value.toLowerCase()}`}>
      {value.replaceAll("_", " ")}
    </span>
  );
}

export default function DoctorBloodRequisitions() {
  const [appointments, setAppointments] = useState([]);
  const [requests, setRequests] = useState([]);
  const [form, setForm] = useState(initialForm);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const eligibleAppointments = useMemo(
    () =>
      appointments.filter(appointment =>
        ELIGIBLE_STATUSES.includes(
          String(appointment.status || "").toUpperCase()
        )
      ),
    [appointments]
  );

  const selectedAppointment = eligibleAppointments.find(
    appointment =>
      String(appointment._id || appointment.mongoId) ===
      String(form.appointmentId)
  );

  const selectedPatient = getPatient(selectedAppointment);

  const loadPageData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [appointmentResponse, requestResponse] = await Promise.all([
        apiRequest("/appointments/doctor/my"),
        getMyDoctorBloodRequisitions(),
      ]);

      setAppointments(appointmentResponse?.appointments || []);
      setRequests(requestResponse?.requests || []);
    } catch (err) {
      setError(err.message || "Unable to load blood requisition data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPageData();
  }, [loadPageData]);

  function updateField(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedAppointment || !selectedPatient?._id) {
      setError("Please select an eligible appointment.");
      return;
    }

    if (!form.bloodGroup || !form.reason.trim() ||
        !form.clinicalIndication.trim()) {
      setError("Please complete all required fields.");
      return;
    }

    const units = Number(form.unitsRequired);

    if (!Number.isInteger(units) || units < 1) {
      setError("Units required must be a positive whole number.");
      return;
    }

    const appointmentMongoId =
      selectedAppointment._id || selectedAppointment.mongoId;

    try {
      setSubmitting(true);

      const response = await createDoctorBloodRequisition({
        patientId: selectedPatient._id,
        appointmentId: appointmentMongoId,
        bloodGroup: form.bloodGroup,
        componentType: form.componentType,
        unitsRequired: units,
        urgency: form.urgency,
        reason: form.reason.trim(),
        clinicalIndication: form.clinicalIndication.trim(),
        requiredBy: form.requiredBy || null,
        transfusionDate: form.transfusionDate || null,
        remarks: form.remarks.trim(),
      });

      setSuccess(
        response?.message ||
        "Blood requisition submitted successfully."
      );

      setForm(initialForm);
      await loadPageData();
    } catch (err) {
      setError(err.message || "Failed to submit blood requisition.");
    } finally {
      setSubmitting(false);
    }
  }

  async function viewRequest(requestId) {
    try {
      setDetailLoading(true);
      setError("");

      const response = await getDoctorBloodRequisitionById(requestId);
      setSelectedRequest(response?.request || null);
    } catch (err) {
      setError(err.message || "Unable to load requisition details.");
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <main className="doctor-blood-page">
      <header className="doctor-blood-header">
        <div>
          <span className="doctor-blood-eyebrow">DOCTOR WORKSPACE</span>
          <h1>Blood Requisitions</h1>
          <p>
            Submit clinical blood requests and monitor their review status.
          </p>
        </div>

        <button
          type="button"
          className="doctor-blood-refresh"
          onClick={loadPageData}
          disabled={loading}
        >
          Refresh
        </button>
      </header>

      {error && (
        <div className="doctor-blood-alert error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="doctor-blood-alert success" role="status">
          {success}
        </div>
      )}

      {loading ? (
        <div className="doctor-blood-panel">
          Loading blood requisition information...
        </div>
      ) : (
        <>
          <section className="doctor-blood-panel">
            <div className="doctor-blood-section-heading">
              <div>
                <h2>New blood requisition</h2>
                <p>
                  Select an eligible appointment before entering clinical details.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="doctor-blood-grid">
                <label className="doctor-blood-field full">
                  Appointment *
                  <select
                    name="appointmentId"
                    value={form.appointmentId}
                    onChange={updateField}
                    required
                  >
                    <option value="">Select an eligible appointment</option>

                    {eligibleAppointments.map(appointment => {
                      const id = appointment._id || appointment.mongoId;
                      const patient = getPatient(appointment);

                      return (
                        <option key={id} value={id}>
                          {appointment.appointmentId || id} —{" "}
                          {getPatientName(patient)} — {appointment.status}
                        </option>
                      );
                    })}
                  </select>

                  {eligibleAppointments.length === 0 && (
                    <small>
                      No appointments currently have an eligible status.
                    </small>
                  )}
                </label>

                {selectedPatient && (
                  <div className="doctor-blood-patient full">
                    <h3>Selected patient</h3>
                    <p>
                      <strong>Name:</strong>{" "}
                      {getPatientName(selectedPatient)}
                    </p>
                    <p>
                      <strong>Patient ID:</strong>{" "}
                      {displayValue(selectedPatient.patientId)}
                    </p>
                    <p>
                      <strong>Appointment:</strong>{" "}
                      {selectedAppointment.appointmentId || "—"}
                    </p>
                    <p>
                      <strong>Appointment status:</strong>{" "}
                      {selectedAppointment.status}
                    </p>
                  </div>
                )}

                <label className="doctor-blood-field">
                  Blood group *
                  <select
                    name="bloodGroup"
                    value={form.bloodGroup}
                    onChange={updateField}
                    required
                  >
                    <option value="">Select blood group</option>
                    {BLOOD_GROUPS.map(group => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="doctor-blood-field">
                  Blood component *
                  <select
                    name="componentType"
                    value={form.componentType}
                    onChange={updateField}
                    required
                  >
                    {COMPONENTS.map(component => (
                      <option key={component.value} value={component.value}>
                        {component.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="doctor-blood-field">
                  Units required *
                  <input
                    type="number"
                    name="unitsRequired"
                    min="1"
                    step="1"
                    value={form.unitsRequired}
                    onChange={updateField}
                    required
                  />
                </label>

                <label className="doctor-blood-field">
                  Urgency *
                  <select
                    name="urgency"
                    value={form.urgency}
                    onChange={updateField}
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="URGENT">Urgent</option>
                    <option value="EMERGENCY">Emergency</option>
                  </select>
                </label>

                <label className="doctor-blood-field full">
                  Clinical reason *
                  <input
                    type="text"
                    name="reason"
                    value={form.reason}
                    onChange={updateField}
                    placeholder="Enter the reason for requesting blood"
                    required
                  />
                </label>

                <label className="doctor-blood-field full">
                  Clinical indication *
                  <textarea
                    name="clinicalIndication"
                    value={form.clinicalIndication}
                    onChange={updateField}
                    rows="4"
                    placeholder="Enter relevant clinical indication"
                    required
                  />
                </label>

                <label className="doctor-blood-field">
                  Required by
                  <input
                    type="date"
                    name="requiredBy"
                    value={form.requiredBy}
                    onChange={updateField}
                  />
                </label>

                <label className="doctor-blood-field">
                  Transfusion date
                  <input
                    type="date"
                    name="transfusionDate"
                    value={form.transfusionDate}
                    onChange={updateField}
                  />
                </label>

                <label className="doctor-blood-field full">
                  Additional remarks
                  <textarea
                    name="remarks"
                    value={form.remarks}
                    onChange={updateField}
                    rows="3"
                    placeholder="Optional additional information"
                  />
                </label>
              </div>

              <div className="doctor-blood-actions">
                <button
                  type="submit"
                  disabled={submitting || eligibleAppointments.length === 0}
                >
                  {submitting ? "Submitting..." : "Submit requisition"}
                </button>

                <button
                  type="button"
                  className="doctor-blood-secondary"
                  onClick={() => {
                    setForm(initialForm);
                    setError("");
                    setSuccess("");
                  }}
                >
                  Clear form
                </button>
              </div>
            </form>
          </section>

          <section className="doctor-blood-panel">
            <div className="doctor-blood-section-heading">
              <div>
                <h2>My submitted requisitions</h2>
                <p>Review the progress of your blood requests.</p>
              </div>
              <span className="doctor-blood-count">
                {requests.length} requests
              </span>
            </div>

            {requests.length === 0 ? (
              <p className="doctor-blood-empty">
                You have not submitted any blood requisitions yet.
              </p>
            ) : (
              <div className="doctor-blood-table-wrap">
                <table className="doctor-blood-table">
                  <thead>
                    <tr>
                      <th>Request ID</th>
                      <th>Patient</th>
                      <th>Blood group</th>
                      <th>Component</th>
                      <th>Units</th>
                      <th>Urgency</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {requests.map(request => (
                      <tr key={request._id}>
                        <td>{request.requestId || "—"}</td>
                        <td>
                          {getPatientName(
                            typeof request.patientId === "object"
                              ? request.patientId
                              : null
                          )}
                        </td>
                        <td>{request.bloodGroup}</td>
                        <td>
                          {request.componentType?.replaceAll("_", " ")}
                        </td>
                        <td>{request.unitsRequired}</td>
                        <td>{request.urgency}</td>
                        <td><StatusBadge status={request.status} /></td>
                        <td>
                          <button
                            type="button"
                            className="doctor-blood-view"
                            onClick={() => viewRequest(request._id)}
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
        </>
      )}

      {(selectedRequest || detailLoading) && (
        <div className="doctor-blood-modal-backdrop">
          <section
            className="doctor-blood-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="doctor-blood-detail-title"
          >
            <div className="doctor-blood-modal-heading">
              <h2 id="doctor-blood-detail-title">Requisition details</h2>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                aria-label="Close details"
              >
                ×
              </button>
            </div>

            {detailLoading ? (
              <p>Loading details...</p>
            ) : selectedRequest && (
              <>
                <p>
                  <strong>Request ID:</strong>{" "}
                  {selectedRequest.requestId}
                </p>
                <p>
                  <strong>Patient:</strong>{" "}
                  {getPatientName(selectedRequest.patientId)}
                </p>
                <p>
                  <strong>Blood group:</strong>{" "}
                  {selectedRequest.bloodGroup}
                </p>
                <p>
                  <strong>Component:</strong>{" "}
                  {selectedRequest.componentType?.replaceAll("_", " ")}
                </p>
                <p>
                  <strong>Units:</strong> {selectedRequest.unitsRequired}
                </p>
                <p>
                  <strong>Urgency:</strong> {selectedRequest.urgency}
                </p>
                <p>
                  <strong>Reason:</strong> {selectedRequest.reason}
                </p>
                <p>
                  <strong>Clinical indication:</strong>{" "}
                  {selectedRequest.clinicalIndication}
                </p>
                <p>
                  <strong>Status:</strong>{" "}
                  <StatusBadge status={selectedRequest.status} />
                </p>
                <p>
                  <strong>Reviewer remarks:</strong>{" "}
                  {selectedRequest.reviewRemarks || "No reviewer remarks yet."}
                </p>
                <p>
                  <strong>Submitted:</strong>{" "}
                  {formatDate(selectedRequest.createdAt)}
                </p>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
