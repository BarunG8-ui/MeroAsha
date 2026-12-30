import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../../services/api";
import "./PharmacyManagement.css";

const initialForm = {
  name: "",
  email: "",
  phone: "",
  password: "",
  role: "",
  qualification: "",
  experienceYears: 0,
  licenseNumber: "",
};

function PharmacyManagement() {
  const [staff, setStaff] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editingStaff, setEditingStaff] = useState(null);

  const [editForm, setEditForm] = useState({
    name: "",
    email: "",
    phone: "",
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

      const result = await apiRequest("/pharmacy-staff");

      setStaff(result.pharmacyStaff || []);
    } catch (err) {
      setError(err.message || "Unable to load Pharmacy staff.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleCreateStaff = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const payload = {
        ...form,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        qualification: form.qualification.trim(),
        licenseNumber: form.licenseNumber.trim(),
        experienceYears: Number(form.experienceYears),
      };

      const result = await apiRequest("/pharmacy-staff", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setMessage(
        result.message || "Pharmacy staff account created successfully."
      );

      setForm(initialForm);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to create Pharmacy staff account.");
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (person) => {
    setError("");
    setMessage("");
    setEditingStaff(person);

    setEditForm({
      name: person.userId?.name || "",
      email: person.userId?.email || "",
      phone: person.userId?.phone || "",
      qualification: person.qualification || "",
      experienceYears: person.experienceYears ?? 0,
      licenseNumber: person.licenseNumber || "",
      password: "",
      confirmPassword: "",
    });
  };

  const handleEditChange = (event) => {
    const { name, value } = event.target;

    setEditForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleCancelEdit = () => {
    setEditingStaff(null);

    setEditForm({
      name: "",
      email: "",
      phone: "",
      qualification: "",
      experienceYears: 0,
      licenseNumber: "",
      password: "",
      confirmPassword: "",
    });
  };

  const handleUpdateStaff = async (event) => {
    event.preventDefault();

    if (!editingStaff) return;

    if (
      editForm.password &&
      (editForm.password.length < 8 || editForm.password.length > 128)
    ) {
      setError("New password must contain 8 to 128 characters.");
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
        qualification: editForm.qualification.trim(),
        experienceYears: Number(editForm.experienceYears),
        licenseNumber: editForm.licenseNumber.trim(),
      };

      if (editForm.password) {
        payload.password = editForm.password;
      }

      const result = await apiRequest(
        `/pharmacy-staff/${editingStaff._id}`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );

      setMessage(
        result.message || "Pharmacy staff details updated successfully."
      );

      handleCancelEdit();
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update Pharmacy staff.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (person) => {
    const staffName = person.userId?.name || person.pharmacyStaffId;

    if (
      !window.confirm(
        `Are you sure you want to ${
          person.active ? "deactivate" : "activate"
        } ${staffName}?`
      )
    ) {
      return;
    }

    try {
      setError("");
      setMessage("");

      const result = await apiRequest(
        `/pharmacy-staff/${person._id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            active: !person.active,
          }),
        }
      );

      setMessage(
        result.message || "Pharmacy staff status updated successfully."
      );

      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update Pharmacy staff status.");
    }
  };

  const filteredStaff = useMemo(() => {
    const term = search.trim().toLowerCase();

    return staff.filter((person) => {
      const name = person.userId?.name || "";
      const email = person.userId?.email || "";
      const staffId = person.pharmacyStaffId || "";
      const role = person.userId?.role || "";

      const matchesSearch =
        !term ||
        name.toLowerCase().includes(term) ||
        email.toLowerCase().includes(term) ||
        staffId.toLowerCase().includes(term);

      const matchesRole =
        roleFilter === "ALL" || role === roleFilter;

      return matchesSearch && matchesRole;
    });
  }, [staff, search, roleFilter]);

  const activeCount = staff.filter(
    (person) => person.active && person.userId?.active !== false
  ).length;

  const inactiveCount = staff.length - activeCount;

  if (loading) {
    return (
      <div className="pharmacy-management">
        <h1>Pharmacy Management</h1>
        <p>Loading Pharmacy staff records...</p>
      </div>
    );
  }

  return (
    <div className="pharmacy-management">
      <div className="pharmacy-management-header">
        <div>
          <h1>Pharmacy Management</h1>
          <p>Create and manage hospital Pharmacy staff accounts.</p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="pharmacy-refresh-btn"
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="pharmacy-alert pharmacy-alert-error">
          {error}
        </div>
      )}

      {message && (
        <div className="pharmacy-alert pharmacy-alert-success">
          {message}
        </div>
      )}

      <div className="pharmacy-stat-grid">
        <div className="pharmacy-stat-card">
          <span>Total Pharmacy Staff</span>
          <strong>{staff.length}</strong>
        </div>

        <div className="pharmacy-stat-card">
          <span>Active Staff</span>
          <strong>{activeCount}</strong>
        </div>

        <div className="pharmacy-stat-card">
          <span>Inactive Staff</span>
          <strong>{inactiveCount}</strong>
        </div>
      </div>

      <section className="pharmacy-panel">
        <h2>Create Pharmacy Staff Account</h2>

        <form onSubmit={handleCreateStaff}>
          <div className="pharmacy-form-grid">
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
                placeholder="staff@meroasha.com"
                required
              />
            </label>

            <label>
              Phone Number
              <input
                type="tel"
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
                maxLength={128}
                required
              />
            </label>

            <label>
              Pharmacy Role *
              <select
                name="role"
                value={form.role}
                onChange={handleChange}
                required
              >
                <option value="">Select Pharmacy role</option>
                <option value="PHARMACIST">Pharmacist</option>
                <option value="PHARMACY_RECEPTIONIST">
                  Pharmacy Receptionist
                </option>
              </select>
            </label>

            <label>
              Qualification
              <input
                name="qualification"
                value={form.qualification}
                onChange={handleChange}
                placeholder="e.g. B.Pharm / D.Pharm"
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
              License / Registration Number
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
            className="pharmacy-primary-btn"
            disabled={saving}
          >
            {saving ? "Creating..." : "Create Pharmacy Staff Account"}
          </button>
        </form>
      </section>

      {editingStaff && (
        <section className="pharmacy-panel pharmacy-edit-panel">
          <div className="pharmacy-list-header">
            <div>
              <h2>Edit Pharmacy Staff Account</h2>
              <p>Update professional and account information.</p>
            </div>

            <button
              type="button"
              className="pharmacy-refresh-btn"
              onClick={handleCancelEdit}
              disabled={saving}
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleUpdateStaff}>
            <div className="pharmacy-form-grid">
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
                Qualification
                <input
                  name="qualification"
                  value={editForm.qualification}
                  onChange={handleEditChange}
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
                License / Registration Number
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
                  maxLength={128}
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
                  maxLength={128}
                  autoComplete="new-password"
                  required={Boolean(editForm.password)}
                />
              </label>
            </div>

            <button
              type="submit"
              className="pharmacy-primary-btn"
              disabled={saving}
            >
              {saving ? "Saving Changes..." : "Save Pharmacy Staff Changes"}
            </button>
          </form>
        </section>
      )}

      <section className="pharmacy-panel">
        <div className="pharmacy-list-header">
          <h2>Registered Pharmacy Staff ({filteredStaff.length})</h2>

          <div className="pharmacy-filters">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email or Staff ID"
            />

            <select
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
            >
              <option value="ALL">All Pharmacy Roles</option>
              <option value="PHARMACIST">Pharmacists</option>
              <option value="PHARMACY_RECEPTIONIST">
                Pharmacy Receptionists
              </option>
            </select>
          </div>
        </div>

        {filteredStaff.length === 0 ? (
          <p className="pharmacy-empty">
            No matching Pharmacy staff records found.
          </p>
        ) : (
          <div className="pharmacy-table-wrapper">
            <table className="pharmacy-table">
              <thead>
                <tr>
                  <th>Staff ID</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Qualification</th>
                  <th>Experience</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredStaff.map((person) => {
                  const isActive =
                    person.active && person.userId?.active !== false;

                  return (
                    <tr key={person._id}>
                      <td>{person.pharmacyStaffId || "-"}</td>
                      <td>{person.userId?.name || "-"}</td>
                      <td>{person.userId?.email || "-"}</td>
                      <td>
                        {person.userId?.role === "PHARMACIST"
                          ? "Pharmacist"
                          : "Pharmacy Receptionist"}
                      </td>
                      <td>{person.qualification || "-"}</td>
                      <td>{person.experienceYears ?? 0} years</td>
                      <td>
                        <span
                          className={`pharmacy-status ${
                            isActive ? "active" : "inactive"
                          }`}
                        >
                          {isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>
                        <div className="pharmacy-action-group">
                          <button
                            type="button"
                            className="pharmacy-edit-btn"
                            onClick={() => handleEditClick(person)}
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className={
                              isActive
                                ? "pharmacy-deactivate-btn"
                                : "pharmacy-activate-btn"
                            }
                            onClick={() => handleStatusChange(person)}
                          >
                            {isActive ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default PharmacyManagement;
