import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import "./BloodBankStaffManagement.css";

const BloodBankStaffManagement = () => {
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
  });

  const loadStaff = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await apiRequest("/users");
      setStaff(
        (response.users || []).filter(
          (user) => user.role === "BLOOD_BANK_STAFF"
        )
      );
    } catch (err) {
      setError(err.message || "Unable to load Blood Bank Staff.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const handleChange = (event) => {
    setForm({
      ...form,
      [event.target.name]: event.target.value,
    });
  };

  const handleCreateStaff = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await apiRequest("/users/blood-bank-staff", {
        method: "POST",
        body: JSON.stringify(form),
      });

      setSuccess(response.message || "Staff account created successfully.");

      setForm({
        name: "",
        email: "",
        phone: "",
        password: "",
      });

      await loadStaff();
    } catch (err) {
      setError(err.message || "Unable to create staff account.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (user) => {
    try {
      setError("");
      setSuccess("");

      await apiRequest(`/users/${user._id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          active: !user.active,
        }),
      });

      setSuccess("Staff account status updated successfully.");
      await loadStaff();
    } catch (err) {
      setError(err.message || "Unable to update account status.");
    }
  };

  return (
    <div className="blood-staff-page">
      <div className="blood-staff-header">
        <div>
          <h1>Blood Bank Staff Management</h1>
          <p>Create and manage Blood Bank Staff login accounts.</p>
        </div>
      </div>

      {error && <div className="blood-staff-alert error">{error}</div>}
      {success && <div className="blood-staff-alert success">{success}</div>}

      <section className="blood-staff-card">
        <h2>Create Staff Account</h2>

        <form onSubmit={handleCreateStaff}>
          <div className="blood-staff-form-grid">
            <input
              name="name"
              placeholder="Staff full name"
              value={form.name}
              onChange={handleChange}
              required
            />

            <input
              name="email"
              type="email"
              placeholder="Email address"
              value={form.email}
              onChange={handleChange}
              required
            />

            <input
              name="phone"
              type="tel"
              placeholder="Phone number"
              value={form.phone}
              onChange={handleChange}
            />

            <input
              name="password"
              type="password"
              placeholder="Temporary password (minimum 8 characters)"
              value={form.password}
              onChange={handleChange}
              minLength={8}
              required
            />
          </div>

          <button type="submit" disabled={saving}>
            {saving ? "Creating..." : "Create Staff Account"}
          </button>
        </form>
      </section>

      <section className="blood-staff-card">
        <h2>Blood Bank Staff Accounts</h2>

        {loading ? (
          <p>Loading staff accounts...</p>
        ) : staff.length === 0 ? (
          <p>No Blood Bank Staff accounts found.</p>
        ) : (
          <div className="blood-staff-table-wrapper">
            <table className="blood-staff-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {staff.map((user) => (
                  <tr key={user._id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>{user.role}</td>
                    <td>
                      <span
                        className={
                          user.active
                            ? "blood-staff-status active"
                            : "blood-staff-status inactive"
                        }
                      >
                        {user.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="blood-staff-action"
                        onClick={() => handleToggleStatus(user)}
                      >
                        {user.active ? "Deactivate" : "Activate"}
                      </button>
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
};

export default BloodBankStaffManagement;
