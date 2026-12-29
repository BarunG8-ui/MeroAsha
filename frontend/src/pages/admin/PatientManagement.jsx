import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import "./PatientManagement.css";

const initialForm = {
  name: "",
  email: "",
  password: "",
  phone: "",
  dateOfBirth: "",
  gender: "OTHER",
  bloodGroup: "UNKNOWN",
  street: "",
  city: "",
  state: "",
  country: "",
  postalCode: "",
  emergencyName: "",
  emergencyRelationship: "",
  emergencyPhone: "",
  allergies: "",
  chronicConditions: "",
  currentMedications: "",
  medicalNotes: "",
};

const bloodGroups = [
  "UNKNOWN", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-",
];

const splitList = (value) =>
  value.split(",").map((item) => item.trim()).filter(Boolean);

const dateValue = (value) =>
  value ? new Date(value).toISOString().slice(0, 10) : "";

function PatientManagement() {
  const [patients, setPatients] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [editingPatient, setEditingPatient] = useState(null);
  const [editForm, setEditForm] = useState(initialForm);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadPatients = async () => {
    try {
      setLoading(true);
      setError("");
      const result = await apiRequest("/patients/admin");
      setPatients(result.patients || []);
    } catch (err) {
      setError(err.message || "Unable to load patient records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients();
  }, []);

  const buildPayload = (values, includePassword = true) => {
    const payload = {
      name: values.name.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      dateOfBirth: values.dateOfBirth || undefined,
      gender: values.gender,
      bloodGroup: values.bloodGroup,
      address: {
        street: values.street.trim(),
        city: values.city.trim(),
        state: values.state.trim(),
        country: values.country.trim(),
        postalCode: values.postalCode.trim(),
      },
      emergencyContact: {
        name: values.emergencyName.trim(),
        relationship: values.emergencyRelationship.trim(),
        phone: values.emergencyPhone.trim(),
      },
      allergies: splitList(values.allergies),
      chronicConditions: splitList(values.chronicConditions),
      currentMedications: splitList(values.currentMedications),
      medicalNotes: values.medicalNotes.trim(),
    };

    if (includePassword && values.password) {
      payload.password = values.password;
    }

    return payload;
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleEditChange = (event) => {
    const { name, value } = event.target;
    setEditForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleCreate = async (event) => {
    event.preventDefault();

    if (form.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const result = await apiRequest("/patients/admin", {
        method: "POST",
        body: JSON.stringify(buildPayload(form)),
      });

      setMessage(result.message || "Patient account created successfully.");
      setForm(initialForm);
      await loadPatients();
    } catch (err) {
      setError(err.message || "Unable to create patient account.");
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (patient) => {
    const user = patient.userId || {};
    const address = patient.address || {};
    const emergency = patient.emergencyContact || {};

    setError("");
    setMessage("");
    setEditingPatient(patient);

    setEditForm({
      ...initialForm,
      name: user.name || "",
      email: user.email || "",
      phone: patient.phone || user.phone || "",
      dateOfBirth: dateValue(patient.dateOfBirth),
      gender: patient.gender || "OTHER",
      bloodGroup: patient.bloodGroup || "UNKNOWN",
      street: address.street || "",
      city: address.city || "",
      state: address.state || "",
      country: address.country || "",
      postalCode: address.postalCode || "",
      emergencyName: emergency.name || "",
      emergencyRelationship: emergency.relationship || "",
      emergencyPhone: emergency.phone || "",
      allergies: (patient.allergies || []).join(", "),
      chronicConditions: (patient.chronicConditions || []).join(", "),
      currentMedications: (patient.currentMedications || []).join(", "),
      medicalNotes: patient.medicalNotes || "",
      password: "",
    });
  };

  const cancelEditing = () => {
    setEditingPatient(null);
    setEditForm(initialForm);
  };

  const handleUpdate = async (event) => {
    event.preventDefault();
    if (!editingPatient) return;

    if (editForm.password && editForm.password.length < 8) {
      setError("New password must contain at least 8 characters.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const result = await apiRequest(
        `/patients/admin/${editingPatient._id}`,
        {
          method: "PUT",
          body: JSON.stringify(buildPayload(editForm)),
        }
      );

      setMessage(result.message || "Patient details updated successfully.");
      cancelEditing();
      await loadPatients();
    } catch (err) {
      setError(err.message || "Unable to update patient details.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (patient) => {
    const name = patient.userId?.name || patient.patientId;

    if (
      !window.confirm(
        `Are you sure you want to ${
          patient.active ? "deactivate" : "activate"
        } ${name}?`
      )
    ) {
      return;
    }

    try {
      setError("");
      setMessage("");

      const result = await apiRequest(
        `/patients/admin/${patient._id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ active: !patient.active }),
        }
      );

      setMessage(result.message || "Patient status updated successfully.");
      await loadPatients();
    } catch (err) {
      setError(err.message || "Unable to update patient status.");
    }
  };

  const filteredPatients = useMemo(() => {
    const term = search.trim().toLowerCase();

    return patients.filter((patient) => {
      const name = patient.userId?.name || "";
      const email = patient.userId?.email || "";
      const patientId = patient.patientId || "";

      const matchesSearch =
        !term ||
        name.toLowerCase().includes(term) ||
        email.toLowerCase().includes(term) ||
        patientId.toLowerCase().includes(term);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && patient.active) ||
        (statusFilter === "INACTIVE" && !patient.active);

      return matchesSearch && matchesStatus;
    });
  }, [patients, search, statusFilter]);

  const renderFormFields = (values, onChange, editing = false) => (
    <>
      <div className="patient-form-section">
        <h3>Account Information</h3>
        <div className="patient-form-grid">
          <label>
            Full Name *
            <input name="name" value={values.name} onChange={onChange} required />
          </label>
          <label>
            Email Address *
            <input
              type="email"
              name="email"
              value={values.email}
              onChange={onChange}
              required
            />
          </label>
          <label>
            Phone Number
            <input name="phone" value={values.phone} onChange={onChange} />
          </label>
          <label>
            {editing ? "New Login Password (Optional)" : "Temporary Password *"}
            <input
              type="password"
              name="password"
              value={values.password}
              onChange={onChange}
              minLength={8}
              required={!editing}
              autoComplete="new-password"
              placeholder={editing ? "Leave blank to keep current password" : "Minimum 8 characters"}
            />
          </label>
        </div>
      </div>

      <div className="patient-form-section">
        <h3>Personal Information</h3>
        <div className="patient-form-grid">
          <label>
            Date of Birth
            <input
              type="date"
              name="dateOfBirth"
              value={values.dateOfBirth}
              onChange={onChange}
            />
          </label>
          <label>
            Gender
            <select name="gender" value={values.gender} onChange={onChange}>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
          <label>
            Blood Group
            <select name="bloodGroup" value={values.bloodGroup} onChange={onChange}>
              {bloodGroups.map((group) => (
                <option key={group} value={group}>{group}</option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="patient-form-section">
        <h3>Address</h3>
        <div className="patient-form-grid">
          {["street", "city", "state", "country", "postalCode"].map((field) => (
            <label key={field}>
              {field === "postalCode" ? "Postal Code" : field.charAt(0).toUpperCase() + field.slice(1)}
              <input name={field} value={values[field]} onChange={onChange} />
            </label>
          ))}
        </div>
      </div>

      <div className="patient-form-section">
        <h3>Emergency Contact</h3>
        <div className="patient-form-grid">
          <label>
            Contact Name
            <input name="emergencyName" value={values.emergencyName} onChange={onChange} />
          </label>
          <label>
            Relationship
            <input name="emergencyRelationship" value={values.emergencyRelationship} onChange={onChange} />
          </label>
          <label>
            Contact Phone
            <input name="emergencyPhone" value={values.emergencyPhone} onChange={onChange} />
          </label>
        </div>
      </div>

      <div className="patient-form-section">
        <h3>Medical Information</h3>
        <p className="patient-form-hint">Separate multiple entries with commas.</p>
        <div className="patient-form-grid">
          <label>
            Allergies
            <input name="allergies" value={values.allergies} onChange={onChange} placeholder="e.g. Penicillin, Pollen" />
          </label>
          <label>
            Chronic Conditions
            <input name="chronicConditions" value={values.chronicConditions} onChange={onChange} placeholder="e.g. Asthma, Diabetes" />
          </label>
          <label>
            Current Medications
            <input name="currentMedications" value={values.currentMedications} onChange={onChange} placeholder="e.g. Medication names" />
          </label>
          <label className="patient-full-width">
            Medical Notes
            <textarea name="medicalNotes" value={values.medicalNotes} onChange={onChange} rows={3} />
          </label>
        </div>
      </div>
    </>
  );

  if (loading) {
    return <div className="patient-management"><h1>Patient Management</h1><p>Loading patient records...</p></div>;
  }

  return (
    <main className="patient-management">
      <header className="patient-management-header">
        <div>
          <h1>Patient Management</h1>
          <p>Create, view, update, and manage patient accounts.</p>
        </div>
        <button type="button" className="patient-secondary-btn" onClick={loadPatients}>
          Refresh
        </button>
      </header>

      {error && <div className="patient-alert patient-alert-error">{error}</div>}
      {message && <div className="patient-alert patient-alert-success">{message}</div>}

      <section className="patient-stat-grid">
        <article className="patient-stat-card">
          <span>Total Patients</span>
          <strong>{patients.length}</strong>
        </article>
        <article className="patient-stat-card">
          <span>Active Patients</span>
          <strong>{patients.filter((patient) => patient.active).length}</strong>
        </article>
        <article className="patient-stat-card">
          <span>Inactive Patients</span>
          <strong>{patients.filter((patient) => !patient.active).length}</strong>
        </article>
      </section>

      <section className="patient-panel">
        <h2>Create Patient Account</h2>
        <form onSubmit={handleCreate}>
          {renderFormFields(form, handleChange)}
          <button className="patient-primary-btn" type="submit" disabled={saving}>
            {saving ? "Creating..." : "Create Patient Account"}
          </button>
        </form>
      </section>

      {editingPatient && (
        <section className="patient-panel patient-edit-panel">
          <div className="patient-list-header">
            <div>
              <h2>Edit Patient Account</h2>
              <p>Patient ID: {editingPatient.patientId}</p>
            </div>
            <button type="button" className="patient-secondary-btn" onClick={cancelEditing}>
              Cancel
            </button>
          </div>
          <form onSubmit={handleUpdate}>
            {renderFormFields(editForm, handleEditChange, true)}
            <button className="patient-primary-btn" type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Patient Changes"}
            </button>
          </form>
        </section>
      )}

      <section className="patient-panel">
        <div className="patient-list-header">
          <div>
            <h2>Patient Records</h2>
            <p>{filteredPatients.length} patient(s) found</p>
          </div>
          <div className="patient-filters">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email, patient ID..."
            />
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        {filteredPatients.length === 0 ? (
          <p className="patient-empty">No patient records found.</p>
        ) : (
          <div className="patient-table-wrapper">
            <table className="patient-table">
              <thead>
                <tr>
                  <th>Patient ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Blood Group</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPatients.map((patient) => (
                  <tr key={patient._id}>
                    <td>{patient.patientId}</td>
                    <td>{patient.userId?.name || "—"}</td>
                    <td>{patient.userId?.email || "—"}</td>
                    <td>{patient.phone || patient.userId?.phone || "—"}</td>
                    <td>{patient.bloodGroup || "UNKNOWN"}</td>
                    <td>
                      <span className={`patient-status ${patient.active ? "active" : "inactive"}`}>
                        {patient.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="patient-actions">
                        <button type="button" className="patient-edit-btn" onClick={() => startEditing(patient)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className={patient.active ? "patient-deactivate-btn" : "patient-activate-btn"}
                          onClick={() => handleStatusChange(patient)}
                        >
                          {patient.active ? "Deactivate" : "Activate"}
                        </button>
                      </div>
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

export default PatientManagement;
