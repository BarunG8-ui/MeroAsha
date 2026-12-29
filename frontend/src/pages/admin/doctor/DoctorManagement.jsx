
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../../services/api";

const EMPTY_FORM = {
  name: "",
  email: "",
  password: "",
  phone: "",
  departmentId: "",
  specialization: "",
  qualification: "",
  experienceYears: 0,
  consultationFee: 0,
  licenseNumber: "",
  bio: "",
  availableForConsultation: true,
};

const inputStyle = {
  width: "100%",
  padding: "11px 12px",
  border: "1px solid #cbd5e1",
  borderRadius: "8px",
  boxSizing: "border-box",
  fontSize: "14px",
};

const primaryButton = {
  background: "#2563eb",
  color: "#fff",
  border: "none",
  borderRadius: "8px",
  padding: "11px 18px",
  cursor: "pointer",
  fontWeight: 600,
};

export default function DoctorManagement() {
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [confirmPassword, setConfirmPassword] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [activeResponse, inactiveResponse, departmentResponse] =
        await Promise.all([
          apiRequest("/doctors?active=true"),
          apiRequest("/doctors?active=false"),
          apiRequest("/departments"),
        ]);

      setDoctors([
        ...(activeResponse.doctors || []),
        ...(inactiveResponse.doctors || []),
      ]);

      const departmentList = Array.isArray(departmentResponse)
        ? departmentResponse
        : departmentResponse.departments || departmentResponse.data || [];

      setDepartments(departmentList);
    } catch (err) {
      setError(err.message || "Unable to load doctor information.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredDoctors = useMemo(() => {
    return doctors.filter((doctor) => {
      const departmentId =
        doctor.departmentId?._id || doctor.departmentId || "";

      const searchText = [
        doctor.userId?.name,
        doctor.userId?.email,
        doctor.doctorId,
        doctor.specialization,
        doctor.qualification,
      ]
        .join(" ")
        .toLowerCase();

      return (
        searchText.includes(search.toLowerCase()) &&
        (departmentFilter === "ALL" ||
          String(departmentId) === departmentFilter) &&
        (statusFilter === "ALL" ||
          (statusFilter === "ACTIVE" && doctor.active) ||
          (statusFilter === "INACTIVE" && !doctor.active))
      );
    });
  }, [doctors, search, departmentFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingDoctor(null);
    setForm({ ...EMPTY_FORM });
    setConfirmPassword("");
    setError("");
    setNotice("");
    setModalOpen(true);
  };

  const openEditModal = (doctor) => {
    setEditingDoctor(doctor);
    setConfirmPassword("");

    setForm({
      name: doctor.userId?.name || "",
      email: doctor.userId?.email || "",
      password: "",
      phone: doctor.userId?.phone || "",
      departmentId:
        doctor.departmentId?._id || doctor.departmentId || "",
      specialization: doctor.specialization || "",
      qualification: doctor.qualification || "",
      experienceYears: doctor.experienceYears ?? 0,
      consultationFee: doctor.consultationFee ?? 0,
      licenseNumber: doctor.licenseNumber || "",
      bio: doctor.bio || "",
      availableForConsultation:
        doctor.availableForConsultation ?? true,
    });

    setError("");
    setNotice("");
    setModalOpen(true);
  };

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const saveDoctor = async (event) => {
    event.preventDefault();

    if (editingDoctor && (form.password || confirmPassword)) {
      if (form.password.length < 8 || form.password.length > 128) {
        setError("New password must contain 8 to 128 characters.");
        return;
      }
      if (form.password !== confirmPassword) {
        setError("New password and confirmation do not match.");
        return;
      }
    }

    try {
      setSaving(true);
      setError("");
      setNotice("");

      const payload = { ...form };

      if (editingDoctor && !payload.password) {
        delete payload.password;
      }

      const url = editingDoctor
        ? `/doctors/${editingDoctor._id}`
        : "/doctors";

      await apiRequest(url, {
        method: editingDoctor ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });

      setNotice(
        editingDoctor
          ? "Doctor profile updated successfully."
          : "Doctor account created successfully."
      );

      setModalOpen(false);
      setEditingDoctor(null);
      setForm({ ...EMPTY_FORM });

      await loadData();
    } catch (err) {
      setError(err.message || "Unable to save doctor information.");
    } finally {
      setSaving(false);
    }
  };

  const updateDoctorStatus = async (doctor) => {
    try {
      setError("");
      setNotice("");

      await apiRequest(`/doctors/${doctor._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ active: !doctor.active }),
      });

      setNotice(
        `${doctor.userId?.name || "Doctor"} status updated successfully.`
      );

      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update doctor status.");
    }
  };

  const activeCount = doctors.filter((doctor) => doctor.active).length;
  const inactiveCount = doctors.length - activeCount;

  return (
    <div style={{ padding: "24px", color: "#172033" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "24px",
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>Doctor Management</h1>
          <p style={{ color: "#64748b" }}>
            Manage hospital doctors and their account status.
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <button onClick={loadData} disabled={loading}>
            {loading ? "Loading..." : "Refresh"}
          </button>

          <button style={primaryButton} onClick={openCreateModal}>
            + Add Doctor
          </button>
        </div>
      </div>

      {error && (
        <div style={alertStyle("error")}>{error}</div>
      )}

      {notice && (
        <div style={alertStyle("success")}>{notice}</div>
      )}

      {/* Statistics */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: "16px",
          marginBottom: "24px",
        }}
      >
        {[
          { label: "Total Doctors", value: doctors.length },
          { label: "Active Doctors", value: activeCount },
          { label: "Inactive Doctors", value: inactiveCount },
        ].map((item) => (
          <div
            key={item.label}
            style={{
              padding: "20px",
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: "12px",
            }}
          >
            <p style={{ color: "#64748b", margin: 0 }}>{item.label}</p>
            <h2 style={{ marginBottom: 0 }}>{item.value}</h2>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "20px",
        }}
      >
        <input
          placeholder="Search doctor..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ ...inputStyle, width: "250px" }}
        />

        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          style={{ ...inputStyle, width: "220px" }}
        >
          <option value="ALL">All Departments</option>
          {departments.map((department) => (
            <option key={department._id} value={department._id}>
              {department.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{ ...inputStyle, width: "180px" }}
        >
          <option value="ALL">All Status</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      {/* Doctor Table */}
      <div
        style={{
          overflowX: "auto",
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: "12px",
        }}
      >
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            minWidth: "1000px",
          }}
        >
          <thead>
            <tr style={{ background: "#f8fafc", textAlign: "left" }}>
              {[
                "Doctor",
                "Doctor ID",
                "Specialization",
                "Department",
                "Qualification",
                "Experience",
                "Status",
                "Actions",
              ].map((heading) => (
                <th key={heading} style={{ padding: "14px" }}>
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan="8" style={{ padding: "24px", textAlign: "center" }}>
                  Loading doctors...
                </td>
              </tr>
            ) : filteredDoctors.length === 0 ? (
              <tr>
                <td colSpan="8" style={{ padding: "24px", textAlign: "center" }}>
                  No doctors found.
                </td>
              </tr>
            ) : (
              filteredDoctors.map((doctor) => (
                <tr key={doctor._id} style={{ borderTop: "1px solid #e2e8f0" }}>
                  <td style={{ padding: "14px" }}>
                    <strong>{doctor.userId?.name || "N/A"}</strong>
                    <br />
                    <small>{doctor.userId?.email || ""}</small>
                  </td>

                  <td style={{ padding: "14px" }}>{doctor.doctorId}</td>
                  <td style={{ padding: "14px" }}>{doctor.specialization}</td>
                  <td style={{ padding: "14px" }}>
                    {doctor.departmentId?.name || "N/A"}
                  </td>
                  <td style={{ padding: "14px" }}>{doctor.qualification}</td>
                  <td style={{ padding: "14px" }}>
                    {doctor.experienceYears ?? 0} years
                  </td>
                  <td style={{ padding: "14px" }}>
                    <span
                      style={{
                        color: doctor.active ? "#15803d" : "#dc2626",
                        fontWeight: 600,
                      }}
                    >
                      {doctor.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td style={{ padding: "14px" }}>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button onClick={() => openEditModal(doctor)}>
                        Edit
                      </button>

                      <button onClick={() => updateDoctorStatus(doctor)}>
                        {doctor.active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* CREATE / EDIT MODAL */}
      {modalOpen && (
        <div
          onClick={() => !saving && setModalOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "16px",
          }}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "760px",
              maxHeight: "90vh",
              overflowY: "auto",
              background: "#fff",
              borderRadius: "16px",
              padding: "26px",
            }}
          >
            <h2>
              {editingDoctor ? "Edit Doctor Profile" : "Register New Doctor"}
            </h2>

            <p style={{ color: "#64748b" }}>
              Enter the doctor's personal and professional information.
            </p>

            <form onSubmit={saveDoctor}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                  gap: "16px",
                }}
              >
                <Field label="Full Name" required>
                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    required
                    style={inputStyle}
                  />
                </Field>

                <Field label="Email Address" required>
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    required
                    style={inputStyle}
                  />
                </Field>

                {!editingDoctor && (
                  <Field label="Login Password" required>
                    <input
                      name="password"
                      type="password"
                      minLength={8}
                      value={form.password}
                      onChange={handleChange}
                      required
                      autoComplete="new-password"
                      style={inputStyle}
                    />
                  </Field>
                )}

                {editingDoctor && (
                  <>
                    <Field label="New Login Password">
                      <input
                        name="password"
                        type="password"
                        minLength={8}
                        maxLength={128}
                        value={form.password}
                        onChange={handleChange}
                        autoComplete="new-password"
                        placeholder="Leave blank to keep current password"
                        style={inputStyle}
                      />
                    </Field>

                    <Field label="Confirm New Password">
                      <input
                        type="password"
                        minLength={8}
                        maxLength={128}
                        value={confirmPassword}
                        onChange={(event) =>
                          setConfirmPassword(event.target.value)
                        }
                        autoComplete="new-password"
                        placeholder="Re-enter new password"
                        style={inputStyle}
                      />
                    </Field>
                  </>
                )}

                <Field label="Phone Number">
                  <input
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                    style={inputStyle}
                  />
                </Field>

                <Field label="Department" required>
                  <select
                    name="departmentId"
                    value={form.departmentId}
                    onChange={handleChange}
                    required
                    style={inputStyle}
                  >
                    <option value="">Select Department</option>
                    {departments
                      .filter((department) => department.active !== false)
                      .map((department) => (
                        <option key={department._id} value={department._id}>
                          {department.name}
                        </option>
                      ))}
                  </select>
                </Field>

                <Field label="Specialization" required>
                  <input
                    name="specialization"
                    value={form.specialization}
                    onChange={handleChange}
                    required
                    style={inputStyle}
                  />
                </Field>

                <Field label="Qualification" required>
                  <input
                    name="qualification"
                    value={form.qualification}
                    onChange={handleChange}
                    required
                    style={inputStyle}
                  />
                </Field>

                <Field label="Experience (Years)">
                  <input
                    name="experienceYears"
                    type="number"
                    min="0"
                    value={form.experienceYears}
                    onChange={handleChange}
                    style={inputStyle}
                  />
                </Field>

                <Field label="Consultation Fee">
                  <input
                    name="consultationFee"
                    type="number"
                    min="0"
                    value={form.consultationFee}
                    onChange={handleChange}
                    style={inputStyle}
                  />
                </Field>

                <Field label="Medical License Number">
                  <input
                    name="licenseNumber"
                    value={form.licenseNumber}
                    onChange={handleChange}
                    style={inputStyle}
                  />
                </Field>
              </div>

              <div style={{ marginTop: "16px" }}>
                <Field label="Professional Biography">
                  <textarea
                    name="bio"
                    value={form.bio}
                    onChange={handleChange}
                    rows={4}
                    style={inputStyle}
                  />
                </Field>
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginTop: "18px",
                }}
              >
                <input
                  type="checkbox"
                  name="availableForConsultation"
                  checked={form.availableForConsultation}
                  onChange={handleChange}
                />
                Available for consultation
              </label>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                  marginTop: "24px",
                }}
              >
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  style={primaryButton}
                >
                  {saving
                    ? "Saving..."
                    : editingDoctor
                      ? "Save Changes"
                      : "Create Doctor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, required, children }) {
  return (
    <label style={{ display: "block", fontWeight: 600, fontSize: "14px" }}>
      {label} {required && <span style={{ color: "#dc2626" }}>*</span>}
      <div style={{ marginTop: "7px" }}>{children}</div>
    </label>
  );
}

function alertStyle(type) {
  return {
    padding: "12px 16px",
    borderRadius: "8px",
    marginBottom: "16px",
    color: type === "error" ? "#991b1b" : "#166534",
    background: type === "error" ? "#fee2e2" : "#dcfce7",
  };
}
