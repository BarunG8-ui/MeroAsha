import { useCallback, useEffect, useMemo, useState } from "react";
import { getHospitalTodayKey, getHospitalDateKey, formatHospitalDate } from "../../utils/hospitalDate";
import { apiRequest } from "../../services/api";
import "./AppointmentManagement.css";

const STATUSES = [
  "BOOKED",
  "CONFIRMED",
  "CHECKED_IN",
  "IN_CONSULTATION",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
];

const FINAL_STATUSES = ["COMPLETED", "CANCELLED", "NO_SHOW"];

const today = getHospitalTodayKey;

const emptyForm = {
  patientId: "",
  departmentId: "",
  doctorId: "",
  appointmentDate: today(),
  timeSlot: "",
  reason: "",
  notes: "",
};

const displayDate = formatHospitalDate;

const appointmentDateKey = getHospitalDateKey;

const getAppointmentTiming = (value) => {
  const dateKey = appointmentDateKey(value);
  const currentDate = today();

  if (!dateKey) return "unknown";
  if (dateKey === currentDate) return "today";
  return dateKey > currentDate ? "upcoming" : "past";
};

const patientName = (appointment) =>
  appointment.patientId?.userId?.name || "Unknown patient";

const doctorName = (appointment) =>
  appointment.doctorId?.userId?.name || "Unknown doctor";

function AppointmentManagement() {
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [slots, setSlots] = useState([]);
  const [form, setForm] = useState(emptyForm);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showBooking, setShowBooking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [slotLoading, setSlotLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Independent state for the rescheduling workflow.
  const [selectedAppointment, setSelectedAppointment] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    departmentId: "",
    doctorId: "",
    appointmentDate: today(),
    timeSlot: "",
  });
  const [rescheduleDoctors, setRescheduleDoctors] = useState([]);
  const [rescheduleSlots, setRescheduleSlots] = useState([]);
  const [rescheduleSlotLoading, setRescheduleSlotLoading] = useState(false);
  const [rescheduleSaving, setRescheduleSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [appointmentResult, patientResult, departmentResult] =
        await Promise.all([
          apiRequest("/appointments?includeInactive=true"),
          apiRequest("/patients/admin"),
          apiRequest("/departments"),
        ]);

      setAppointments(appointmentResult.appointments || []);
      setPatients(
        (patientResult.patients || []).filter(
          (patient) =>
            patient.active !== false &&
            patient.userId?.active !== false
        )
      );
      setDepartments(
        (departmentResult.departments || []).filter(
          (department) => department.active !== false
        )
      );
    } catch (err) {
      setError(err.message || "Unable to load appointment management data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    let cancelled = false;

    const loadDoctors = async () => {
      setDoctors([]);
      setSlots([]);
      setForm((previous) => ({ ...previous, doctorId: "", timeSlot: "" }));

      if (!form.departmentId) return;

      try {
        const result = await apiRequest(
          `/doctors/department/${form.departmentId}`
        );
        if (!cancelled) {
          setDoctors(
            (result.doctors || []).filter(
              (doctor) =>
                doctor.active !== false &&
                doctor.availableForConsultation !== false
            )
          );
        }
      } catch (err) {
        if (!cancelled) setError(err.message || "Unable to load doctors.");
      }
    };

    loadDoctors();
    return () => {
      cancelled = true;
    };
  }, [form.departmentId]);

  useEffect(() => {
    let cancelled = false;

    const loadSlots = async () => {
      setSlots([]);
      setForm((previous) => ({ ...previous, timeSlot: "" }));

      if (!form.doctorId || !form.appointmentDate) return;

      try {
        setSlotLoading(true);
        const query = new URLSearchParams({
          doctorId: form.doctorId,
          date: form.appointmentDate,
        });
        const result = await apiRequest(
          `/appointments/availability?${query.toString()}`
        );

        if (!cancelled) setSlots(result.availableSlots || []);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load available time slots.");
        }
      } finally {
        if (!cancelled) setSlotLoading(false);
      }
    };

    loadSlots();
    return () => {
      cancelled = true;
    };
  }, [form.doctorId, form.appointmentDate]);

  useEffect(() => {
    let cancelled = false;

    const loadRescheduleDoctors = async () => {
      setRescheduleDoctors([]);
      if (!rescheduleForm.departmentId) return;

      try {
        const result = await apiRequest(
          `/doctors/department/${rescheduleForm.departmentId}`
        );

        if (!cancelled) {
          setRescheduleDoctors(
            (result.doctors || []).filter(
              (doctor) =>
                doctor.active !== false &&
                doctor.availableForConsultation !== false
            )
          );
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load doctors for rescheduling.");
        }
      }
    };

    loadRescheduleDoctors();
    return () => {
      cancelled = true;
    };
  }, [rescheduleForm.departmentId]);

  // Load available slots. Preserve the appointment's current slot only
  // when the doctor and date have not changed.
  useEffect(() => {
    let cancelled = false;

    const loadRescheduleSlots = async () => {
      setRescheduleSlots([]);

      if (
        !selectedAppointment ||
        !rescheduleForm.doctorId ||
        !rescheduleForm.appointmentDate
      ) {
        return;
      }

      try {
        setRescheduleSlotLoading(true);

        const query = new URLSearchParams({
          doctorId: rescheduleForm.doctorId,
          date: rescheduleForm.appointmentDate,
        });

        const result = await apiRequest(
          `/appointments/availability?${query.toString()}`
        );

        if (!cancelled) {
          const available = result.availableSlots || [];
          const originalDate = appointmentDateKey(
            selectedAppointment.appointmentDate
          );
          const sameDoctor =
            rescheduleForm.doctorId ===
            (selectedAppointment.doctorId?._id ||
              selectedAppointment.doctorId);
          const sameDate =
            rescheduleForm.appointmentDate === originalDate;

          if (
            sameDoctor &&
            sameDate &&
            selectedAppointment.timeSlot &&
            !available.includes(selectedAppointment.timeSlot)
          ) {
            setRescheduleSlots([
              selectedAppointment.timeSlot,
              ...available,
            ]);
          } else {
            setRescheduleSlots(available);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load rescheduling time slots.");
        }
      } finally {
        if (!cancelled) setRescheduleSlotLoading(false);
      }
    };

    loadRescheduleSlots();
    return () => {
      cancelled = true;
    };
  }, [
    selectedAppointment,
    rescheduleForm.doctorId,
    rescheduleForm.appointmentDate,
  ]);

  const filteredAppointments = useMemo(() => {
    const term = search.trim().toLowerCase();

    return appointments.filter((appointment) => {
      const matchesStatus =
        statusFilter === "ALL" || appointment.status === statusFilter;

      const searchable = [
        appointment.appointmentId,
        patientName(appointment),
        appointment.patientId?.patientId,
        doctorName(appointment),
        appointment.departmentId?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return matchesStatus && (!term || searchable.includes(term));
    });
  }, [appointments, search, statusFilter]);

  const stats = useMemo(
    () => ({
      total: appointments.length,
      booked: appointments.filter((item) =>
        ["BOOKED", "CONFIRMED", "CHECKED_IN", "IN_CONSULTATION"].includes(
          item.status
        )
      ).length,
      completed: appointments.filter((item) => item.status === "COMPLETED")
        .length,
      cancelled: appointments.filter((item) =>
        ["CANCELLED", "NO_SHOW"].includes(item.status)
      ).length,
    }),
    [appointments]
  );

  const changeForm = (event) => {
    const { name, value } = event.target;
    setError("");
    setMessage("");
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleBooking = async (event) => {
    event.preventDefault();

    if (
      !form.patientId ||
      !form.departmentId ||
      !form.doctorId ||
      !form.appointmentDate ||
      !form.timeSlot
    ) {
      setError("Please complete all required appointment fields.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const result = await apiRequest("/appointments/admin", {
        method: "POST",
        body: JSON.stringify(form),
      });

      setMessage(result.message || "Appointment booked successfully.");
      setForm({ ...emptyForm, appointmentDate: today() });
      setDoctors([]);
      setSlots([]);
      setShowBooking(false);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to book appointment.");
    } finally {
      setSaving(false);
    }
  };

  const openReschedule = (appointment) => {
    setError("");
    setMessage("");
    setShowBooking(false);
    setSelectedAppointment(appointment);
    setRescheduleForm({
      departmentId:
        appointment.departmentId?._id || appointment.departmentId || "",
      doctorId: appointment.doctorId?._id || appointment.doctorId || "",
      appointmentDate: appointmentDateKey(appointment.appointmentDate),
      timeSlot: appointment.timeSlot || "",
    });
  };

  const closeReschedule = () => {
    if (rescheduleSaving) return;
    setSelectedAppointment(null);
    setRescheduleDoctors([]);
    setRescheduleSlots([]);
  };

  const changeRescheduleForm = (event) => {
    const { name, value } = event.target;
    setError("");
    setMessage("");

    setRescheduleForm((previous) => ({
      ...previous,
      [name]: value,
      ...(name === "departmentId"
        ? { doctorId: "", timeSlot: "" }
        : name === "doctorId" || name === "appointmentDate"
          ? { timeSlot: "" }
          : {}),
    }));
  };

  const handleReschedule = async (event) => {
    event.preventDefault();

    if (
      !selectedAppointment ||
      !rescheduleForm.departmentId ||
      !rescheduleForm.doctorId ||
      !rescheduleForm.appointmentDate ||
      !rescheduleForm.timeSlot
    ) {
      setError("Please complete all rescheduling fields.");
      return;
    }

    try {
      setRescheduleSaving(true);
      setError("");
      setMessage("");

      const result = await apiRequest(
        `/appointments/${selectedAppointment._id}/reschedule`,
        {
          method: "PATCH",
          body: JSON.stringify(rescheduleForm),
        }
      );

      setMessage(result.message || "Appointment rescheduled successfully.");
      setSelectedAppointment(null);
      setRescheduleDoctors([]);
      setRescheduleSlots([]);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to reschedule appointment.");
    } finally {
      setRescheduleSaving(false);
    }
  };

  const updateStatus = async (appointment, status) => {
    if (!status || status === appointment.status) return;

    const confirmed = window.confirm(
      `Change appointment ${appointment.appointmentId} to ${status.replaceAll("_", " ")}?`
    );
    if (!confirmed) return;

    try {
      setError("");
      setMessage("");

      await apiRequest(`/appointments/${appointment._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });

      setMessage("Appointment status updated successfully.");
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update appointment status.");
    }
  };

  return (
    <main className="appointment-management">
      <header className="appointment-header">
        <div>
          <h1>Appointment Management</h1>
          <p>Book, monitor and manage patient appointments.</p>
        </div>
        <button
          className="appointment-primary-btn"
          onClick={() => {
            setError("");
            setMessage("");
            setShowBooking((value) => !value);
          }}
        >
          {showBooking ? "Close Booking" : "+ Book Appointment"}
        </button>
      </header>

      {error && <div className="appointment-alert error">{error}</div>}
      {message && <div className="appointment-alert success">{message}</div>}

      {selectedAppointment && (
        <div className="appointment-modal-backdrop">
          <section
            className="appointment-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reschedule-title"
          >
            <div className="appointment-modal-header">
              <div>
                <h2 id="reschedule-title">Reschedule Appointment</h2>
                <p>
                  Appointment ID:{" "}
                  <strong>{selectedAppointment.appointmentId}</strong>
                </p>
                <p>
                  Patient: <strong>{patientName(selectedAppointment)}</strong>
                </p>
              </div>
              <button
                type="button"
                className="appointment-secondary-btn"
                onClick={closeReschedule}
                disabled={rescheduleSaving}
                aria-label="Close rescheduling dialog"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleReschedule}>
              <div className="appointment-form-grid">
                <label>
                  Department *
                  <select
                    name="departmentId"
                    value={rescheduleForm.departmentId}
                    onChange={changeRescheduleForm}
                    required
                  >
                    <option value="">Select department</option>
                    {departments.map((department) => (
                      <option key={department._id} value={department._id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Doctor *
                  <select
                    name="doctorId"
                    value={rescheduleForm.doctorId}
                    onChange={changeRescheduleForm}
                    required
                    disabled={!rescheduleForm.departmentId}
                  >
                    <option value="">Select doctor</option>
                    {rescheduleDoctors.map((doctor) => (
                      <option key={doctor._id} value={doctor._id}>
                        {doctor.userId?.name || "Doctor"} —{" "}
                        {doctor.specialization || "General"}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  New appointment date *
                  <input
                    type="date"
                    name="appointmentDate"
                    min={today()}
                    value={rescheduleForm.appointmentDate}
                    onChange={changeRescheduleForm}
                    required
                  />
                </label>

                <label>
                  Available time slot *
                  <select
                    name="timeSlot"
                    value={rescheduleForm.timeSlot}
                    onChange={changeRescheduleForm}
                    required
                    disabled={
                      !rescheduleForm.doctorId || rescheduleSlotLoading
                    }
                  >
                    <option value="">
                      {rescheduleSlotLoading
                        ? "Loading slots..."
                        : "Select time slot"}
                    </option>
                    {rescheduleSlots.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                        {slot === selectedAppointment.timeSlot &&
                        rescheduleForm.doctorId ===
                          (selectedAppointment.doctorId?._id ||
                            selectedAppointment.doctorId) &&
                        rescheduleForm.appointmentDate ===
                          appointmentDateKey(
                            selectedAppointment.appointmentDate
                          )
                          ? " (Current slot)"
                          : ""}
                      </option>
                    ))}
                  </select>
                  {rescheduleForm.doctorId &&
                    !rescheduleSlotLoading &&
                    rescheduleSlots.length === 0 && (
                      <small>No available slots for this date.</small>
                    )}
                </label>
              </div>

              <div className="appointment-form-actions">
                <button
                  type="button"
                  className="appointment-secondary-btn"
                  onClick={closeReschedule}
                  disabled={rescheduleSaving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="appointment-primary-btn"
                  disabled={rescheduleSaving || rescheduleSlotLoading}
                >
                  {rescheduleSaving ? "Rescheduling..." : "Confirm Reschedule"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <section className="appointment-stat-grid">
        <article className="appointment-stat-card">
          <span>Total appointments</span>
          <strong>{stats.total}</strong>
        </article>
        <article className="appointment-stat-card">
          <span>Active appointments</span>
          <strong>{stats.booked}</strong>
        </article>
        <article className="appointment-stat-card">
          <span>Completed</span>
          <strong>{stats.completed}</strong>
        </article>
        <article className="appointment-stat-card">
          <span>Cancelled / no-show</span>
          <strong>{stats.cancelled}</strong>
        </article>
      </section>

      {showBooking && (
        <section className="appointment-panel">
          <h2>Book a New Appointment</h2>
          <form onSubmit={handleBooking}>
            <div className="appointment-form-grid">
              <label>
                Patient *
                <select
                  name="patientId"
                  value={form.patientId}
                  onChange={changeForm}
                  required
                >
                  <option value="">Select patient</option>
                  {patients.map((patient) => (
                    <option key={patient._id} value={patient._id}>
                      {patient.userId?.name || "Unnamed patient"} —{" "}
                      {patient.patientId || patient._id}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Department *
                <select
                  name="departmentId"
                  value={form.departmentId}
                  onChange={changeForm}
                  required
                >
                  <option value="">Select department</option>
                  {departments.map((department) => (
                    <option key={department._id} value={department._id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Doctor *
                <select
                  name="doctorId"
                  value={form.doctorId}
                  onChange={changeForm}
                  required
                  disabled={!form.departmentId}
                >
                  <option value="">Select doctor</option>
                  {doctors.map((doctor) => (
                    <option key={doctor._id} value={doctor._id}>
                      {doctor.userId?.name || "Doctor"} —{" "}
                      {doctor.specialization || "General"}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Appointment date *
                <input
                  type="date"
                  name="appointmentDate"
                  min={today()}
                  value={form.appointmentDate}
                  onChange={changeForm}
                  required
                />
              </label>

              <label>
                Available time slot *
                <select
                  name="timeSlot"
                  value={form.timeSlot}
                  onChange={changeForm}
                  required
                  disabled={!form.doctorId || slotLoading}
                >
                  <option value="">
                    {slotLoading ? "Loading slots..." : "Select time slot"}
                  </option>
                  {slots.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
                {form.doctorId && !slotLoading && slots.length === 0 && (
                  <small>No available slots for this date.</small>
                )}
              </label>

              <label>
                Reason for appointment
                <input
                  name="reason"
                  value={form.reason}
                  onChange={changeForm}
                  placeholder="Enter reason"
                  maxLength={500}
                />
              </label>

              <label className="appointment-full-width">
                Notes
                <textarea
                  name="notes"
                  value={form.notes}
                  onChange={changeForm}
                  rows="3"
                  placeholder="Additional notes (optional)"
                />
              </label>
            </div>

            <div className="appointment-form-actions">
              <button
                type="button"
                className="appointment-secondary-btn"
                onClick={() => setShowBooking(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="appointment-primary-btn"
                disabled={saving || slotLoading}
              >
                {saving ? "Booking..." : "Confirm Appointment"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="appointment-panel">
        <div className="appointment-list-header">
          <div>
            <h2>Appointment Records</h2>
            <p>{filteredAppointments.length} records displayed</p>
          </div>
          <button
            className="appointment-secondary-btn"
            onClick={loadData}
            disabled={loading}
          >
            ↻ Refresh
          </button>
        </div>

        <div className="appointment-filters">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search appointment, patient or doctor..."
          />
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="ALL">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="appointment-empty">Loading appointments...</p>
        ) : filteredAppointments.length === 0 ? (
          <p className="appointment-empty">No appointment records found.</p>
        ) : (
          <div className="appointment-table-wrapper">
            <table className="appointment-table">
              <thead>
                <tr>
                  <th>Appointment</th>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Department</th>
                  <th>Date & time</th>
                  <th>Status</th>
                  <th>Update status</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppointments.map((appointment) => {
                  const isFinal = FINAL_STATUSES.includes(appointment.status);

                  return (
                    <tr key={appointment._id}>
                      <td>
                        <strong>{appointment.appointmentId}</strong>
                      </td>
                      <td>{patientName(appointment)}</td>
                      <td>{doctorName(appointment)}</td>
                      <td>{appointment.departmentId?.name || "—"}</td>
                      <td>
                        {displayDate(appointment.appointmentDate)}
                        <small>{appointment.timeSlot}</small>
                        <span className={`appointment-timing ${getAppointmentTiming(appointment.appointmentDate)}`}>
                          {getAppointmentTiming(appointment.appointmentDate).toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`appointment-status ${appointment.status?.toLowerCase()}`}
                        >
                          {appointment.status?.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td>
                        {isFinal ? (
                          <span className="appointment-readonly">
                            <span aria-hidden="true">🔒</span> Read-only
                          </span>
                        ) : (
                          <select
                            aria-label={`Update ${appointment.appointmentId} status`}
                            value={appointment.status}
                            onChange={(event) =>
                              updateStatus(appointment, event.target.value)
                            }
                          >
                            <option value={appointment.status}>
                              {appointment.status?.replaceAll("_", " ")}
                            </option>
                            {STATUSES.filter(
                              (status) =>
                                status !== appointment.status &&
                                !FINAL_STATUSES.includes(status)
                            ).map((status) => (
                              <option key={status} value={status}>
                                {status.replaceAll("_", " ")}
                              </option>
                            ))}
                          </select>
                        )}
                        {["BOOKED", "CONFIRMED"].includes(appointment.status) && (
                          <button
                            type="button"
                            className="appointment-reschedule-btn"
                            onClick={() => openReschedule(appointment)}
                          >
                            Reschedule
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default AppointmentManagement;
