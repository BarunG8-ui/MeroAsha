import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../../services/api";
import "./NurseManagement.css";

const initialForm = {
  name: "",
  email: "",
  phone: "",
  password: "",
  departmentId: "",
  qualification: "",
  experienceYears: 0,
  licenseNumber: "",
};

function NurseManagement() {
  const [nurses, setNurses] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editingNurse, setEditingNurse] = useState(null);
  const [editForm, setEditForm] = useState({
    name: "",
    email: "",
    phone: "",
    departmentId: "",
    qualification: "",
    experienceYears: 0,
    licenseNumber: "",
    password: "",
    confirmPassword: "",
  });

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [nurseData, departmentData] = await Promise.all([
        apiRequest("/nurses"),
        apiRequest("/departments"),
      ]);

      setNurses(nurseData.nurses || []);
      setDepartments(
        (departmentData.departments || []).filter(
          (department) => department.active === true
        )
      );
    } catch (err) {
      setError(err.message || "Unable to load Nurse Management data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleCreateNurse = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const payload = {
        ...form,
        experienceYears: Number(form.experienceYears),
      };

      const result = await apiRequest("/nurses", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setMessage(result.message || "Nurse account created successfully.");
      setForm(initialForm);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to create Nurse account.");
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (nurse) => {
    setError("");
    setMessage("");
    setEditingNurse(nurse);

    setEditForm({
      name: nurse.userId?.name || "",
      email: nurse.userId?.email || "",
      phone: nurse.userId?.phone || "",
      departmentId: nurse.departmentId?._id || nurse.departmentId || "",
      qualification: nurse.qualification || "",
      experienceYears: nurse.experienceYears ?? 0,
      licenseNumber: nurse.licenseNumber || "",
      password: "",
      confirmPassword: "",
    });
  };

  const handleEditChange = (event) => {
    const { name, value } = event.target;
    setEditForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleCancelEdit = () => {
    setEditingNurse(null);
    setEditForm({
      name: "",
      email: "",
      phone: "",
      departmentId: "",
      qualification: "",
      experienceYears: 0,
      licenseNumber: "",
      password: "",
      confirmPassword: "",
    });
  };

  const handleUpdateNurse = async (event) => {
    event.preventDefault();

    if (!editingNurse) return;

    if (editForm.password && editForm.password.length < 8) {
      setError("New password must contain at least 8 characters.");
      return;
    }

    if (editForm.password !== editForm.confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const payload = {
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim(),
        departmentId: editForm.departmentId,
        qualification: editForm.qualification.trim(),
        experienceYears: Number(editForm.experienceYears),
        licenseNumber: editForm.licenseNumber.trim(),
      };

      if (editForm.password) {
        payload.password = editForm.password;
      }

      const result = await apiRequest(`/nurses/${editingNurse._id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      setMessage(result.message || "Nurse details updated successfully.");
      handleCancelEdit();
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update Nurse details.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (nurse) => {
    const nurseName = nurse.userId?.name || nurse.nurseId;

    if (
      !window.confirm(
        `Are you sure you want to ${
          nurse.active ? "deactivate" : "activate"
        } ${nurseName}?`
      )
    ) {
      return;
    }

    try {
      setError("");
      setMessage("");

      const result = await apiRequest(`/nurses/${nurse._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ active: !nurse.active }),
      });

      setMessage(result.message || "Nurse status updated successfully.");
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update Nurse status.");
    }
  };

  const filteredNurses = useMemo(() => {
    const term = search.trim().toLowerCase();

    return nurses.filter((nurse) => {
      const name = nurse.userId?.name || "";
      const email = nurse.userId?.email || "";
      const nurseId = nurse.nurseId || "";
      const departmentId =
        nurse.departmentId?._id || nurse.departmentId || "";

      const matchesSearch =
        !term ||
        name.toLowerCase().includes(term) ||
        email.toLowerCase().includes(term) ||
        nurseId.toLowerCase().includes(term);

      const matchesDepartment =
        departmentFilter === "ALL" ||
        departmentId === departmentFilter;

      return matchesSearch && matchesDepartment;
    });
  }, [nurses, search, departmentFilter]);

  if (loading) {
    return (
      <div className="nurse-management">
        <h1>Nurse Management</h1>
        <p>Loading Nurse records...</p>
      </div>
    );
  }

  return (
    <div className="nurse-management">
      <div className="nurse-management-header">
        <div>
          <h1>Nurse Management</h1>
          <p>Create and manage hospital Nurse accounts.</p>
        </div>

        <button type="button" onClick={loadData} className="nurse-refresh-btn">
          Refresh
        </button>
      </div>

      {error && <div className="nurse-alert nurse-alert-error">{error}</div>}
      {message && (
        <div className="nurse-alert nurse-alert-success">{message}</div>
      )}

      <div className="nurse-stat-grid">
        <div className="nurse-stat-card">
          <span>Total Nurses</span>
          <strong>{nurses.length}</strong>
        </div>
        <div className="nurse-stat-card">
          <span>Active Nurses</span>
          <strong>{nurses.filter((nurse) => nurse.active).length}</strong>
        </div>
        <div className="nurse-stat-card">
          <span>Inactive Nurses</span>
          <strong>{nurses.filter((nurse) => !nurse.active).length}</strong>
        </div>
      </div>

      <section className="nurse-panel">
        <h2>Create Nurse Account</h2>

        <form onSubmit={handleCreateNurse}>
          <div className="nurse-form-grid">
            <label>
              Full Name *
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Enter full name"
                required
              />
            </label>

            <label>
              Email Address *
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                placeholder="nurse@hospital.com"
                required
              />
            </label>

            <label>
              Phone Number
              <input
                name="phone"
                value={form.phone}
                onChange={handleChange}
                placeholder="Enter phone number"
              />
            </label>

            <label>
              Temporary Password *
              <input
                type="password"
                name="password"
                value={form.password}
                onChange={handleChange}
                placeholder="Minimum 8 characters"
                minLength={8}
                required
              />
            </label>

            <label>
              Department *
              <select
                name="departmentId"
                value={form.departmentId}
                onChange={handleChange}
                required
              >
                <option value="">Select department</option>
                {departments.map((department) => (
                  <option key={department._id} value={department._id}>
                    {department.name} ({department.code})
                  </option>
                ))}
              </select>
            </label>

            <label>
              Qualification *
              <input
                name="qualification"
                value={form.qualification}
                onChange={handleChange}
                placeholder="e.g. B.Sc Nursing"
                required
              />
            </label>

            <label>
              Experience (Years)
              <input
                type="number"
                name="experienceYears"
                value={form.experienceYears}
                onChange={handleChange}
                min="0"
                step="1"
              />
            </label>

            <label>
              License Number
              <input
                name="licenseNumber"
                value={form.licenseNumber}
                onChange={handleChange}
                placeholder="Optional"
              />
            </label>
          </div>

          <button
            type="submit"
            className="nurse-primary-btn"
            disabled={saving || departments.length === 0}
          >
            {saving ? "Creating..." : "Create Nurse Account"}
          </button>

          {departments.length === 0 && (
            <p className="nurse-form-note">
              No active departments are available. Activate a department first.
            </p>
          )}
        </form>
      </section>

      {editingNurse && (
        <section className="nurse-panel nurse-edit-panel">
          <div className="nurse-list-header">
            <div>
              <h2>Edit Nurse Account</h2>
              <p>Update professional and account information.</p>
            </div>
            <button
              type="button"
              className="nurse-refresh-btn"
              onClick={handleCancelEdit}
              disabled={saving}
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleUpdateNurse}>
            <div className="nurse-form-grid">
              <label>
                Full Name *
                <input
                  name="name"
                  value={editForm.name}
                  onChange={handleEditChange}
                  required
                />
              </label>

              <label>
                Email Address *
                <input
                  type="email"
                  name="email"
                  value={editForm.email}
                  onChange={handleEditChange}
                  required
                />
              </label>

              <label>
                Phone Number
                <input
                  name="phone"
                  value={editForm.phone}
                  onChange={handleEditChange}
                />
              </label>

              <label>
                Department *
                <select
                  name="departmentId"
                  value={editForm.departmentId}
                  onChange={handleEditChange}
                  required
                >
                  <option value="">Select department</option>
                  {departments.map((department) => (
                    <option key={department._id} value={department._id}>
                      {department.name} ({department.code})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Qualification *
                <input
                  name="qualification"
                  value={editForm.qualification}
                  onChange={handleEditChange}
                  required
                />
              </label>

              <label>
                Experience (Years)
                <input
                  type="number"
                  name="experienceYears"
                  value={editForm.experienceYears}
                  onChange={handleEditChange}
                  min="0"
                  step="1"
                />
              </label>

              <label>
                License Number
                <input
                  name="licenseNumber"
                  value={editForm.licenseNumber}
                  onChange={handleEditChange}
                />
              </label>

              <label>
                New Login Password (Optional)
                <input
                  type="password"
                  name="password"
                  value={editForm.password}
                  onChange={handleEditChange}
                  placeholder="Leave blank to keep current password"
                  minLength={8}
                  autoComplete="new-password"
                />
              </label>

              <label>
                Confirm New Password
                <input
                  type="password"
                  name="confirmPassword"
                  value={editForm.confirmPassword}
                  onChange={handleEditChange}
                  placeholder="Re-enter new password"
                  minLength={8}
                  autoComplete="new-password"
                  required={Boolean(editForm.password)}
                />
              </label>
            </div>

            <button
              type="submit"
              className="nurse-primary-btn"
              disabled={saving || departments.length === 0}
            >
              {saving ? "Saving Changes..." : "Save Nurse Changes"}
            </button>
          </form>
        </section>
      )}

      <section className="nurse-panel">
        <div className="nurse-list-header">
          <h2>Registered Nurses ({filteredNurses.length})</h2>

          <div className="nurse-filters">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email or Nurse ID"
            />

            <select
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
            >
              <option value="ALL">All Departments</option>
              {departments.map((department) => (
                <option key={department._id} value={department._id}>
                  {department.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredNurses.length === 0 ? (
          <p className="nurse-empty">No matching Nurse records found.</p>
        ) : (
          <div className="nurse-table-wrapper">
            <table className="nurse-table">
              <thead>
                <tr>
                  <th>Nurse ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Qualification</th>
                  <th>Experience</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredNurses.map((nurse) => (
                  <tr key={nurse._id}>
                    <td>{nurse.nurseId || "-"}</td>
                    <td>{nurse.userId?.name || "-"}</td>
                    <td>{nurse.userId?.email || "-"}</td>
                    <td>{nurse.departmentId?.name || "-"}</td>
                    <td>{nurse.qualification || "-"}</td>
                    <td>{nurse.experienceYears ?? 0} years</td>
                    <td>
                      <span
                        className={`nurse-status ${
                          nurse.active ? "active" : "inactive"
                        }`}
                      >
                        {nurse.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="nurse-action-group">
                        <button
                          type="button"
                          className="nurse-edit-btn"
                          onClick={() => handleEditClick(nurse)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className={
                            nurse.active
                              ? "nurse-deactivate-btn"
                              : "nurse-activate-btn"
                          }
                          onClick={() => handleStatusChange(nurse)}
                        >
                          {nurse.active ? "Deactivate" : "Activate"}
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
    </div>
  );
}

export default NurseManagement;
