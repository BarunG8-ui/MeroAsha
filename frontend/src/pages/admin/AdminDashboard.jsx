
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../../services/api";
import "./AdminDashboard.css";

const statisticCards = [
  { key: "totalUsers", label: "Total Users", icon: "👥", link: "/admin/users" },
  { key: "totalPatients", label: "Patients", icon: "🧑‍⚕️", link: "/admin/users" },
  { key: "totalDoctors", label: "Doctors", icon: "🩺", link: "/admin/doctors" },
  { key: "totalDepartments", label: "Departments", icon: "🏥", link: "/admin/departments" },
  { key: "totalAppointments", label: "Appointments", icon: "📅", link: "/admin/reports" },
  { key: "totalLabRequests", label: "Lab Requests", icon: "🧪", link: "/admin/reports" },
  { key: "totalEmergencyRequests", label: "Emergency Requests", icon: "🚨", link: "/admin/reports" },
  { key: "totalBloodRequests", label: "Blood Requests", icon: "🩸", link: "/admin/reports" },
  { key: "totalAmbulances", label: "Ambulances", icon: "🚑", link: "/admin/reports" },
  { key: "availableAmbulances", label: "Available Ambulances", icon: "✅", link: "/admin/reports" },
];

function AdminDashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await apiRequest("/admin/dashboard");

      if (!response.success) {
        throw new Error(response.message || "Unable to load dashboard");
      }

      setDashboard(response);
    } catch (err) {
      console.error("Admin dashboard error:", err);
      setError(err.message || "Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="admin-dashboard-state">
        <div className="admin-loader" />
        <p>Loading hospital overview...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="admin-dashboard-state admin-error">
        <h2>Dashboard unavailable</h2>
        <p>{error}</p>
        <button onClick={loadDashboard}>Try Again</button>
      </div>
    );
  }

  const stats = dashboard?.statistics || {};

  return (
    <main className="admin-dashboard">
      <header className="admin-dashboard-header">
        <div>
          <p className="admin-eyebrow">MEROASHA / ADMINISTRATION</p>
          <h1>Admin Dashboard</h1>
          <p>Overview of hospital operations and activities.</p>
        </div>

        <button
          className="admin-refresh-button"
          onClick={loadDashboard}
        >
          ↻ Refresh
        </button>
      </header>

      <section className="admin-statistics-section">
        <div className="admin-section-heading">
          <h2>Hospital Overview</h2>
          <span>Live database counts</span>
        </div>

        <div className="admin-statistics-grid">
          {statisticCards.map((card) => (
            <Link
              to={card.link}
              className="admin-stat-card"
              key={card.key}
            >
              <div className="admin-stat-card-top">
                <span className="admin-stat-icon">{card.icon}</span>
                <span className="admin-stat-arrow">↗</span>
              </div>

              <h3>{Number(stats[card.key] ?? 0).toLocaleString()}</h3>
              <p>{card.label}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="admin-secondary-grid">
        <div className="admin-panel">
          <h2>User Account Status</h2>

          <div className="admin-status-row">
            <span>Active Users</span>
            <strong>{stats.activeUsers ?? 0}</strong>
          </div>

          <div className="admin-status-row">
            <span>Inactive Users</span>
            <strong>{stats.inactiveUsers ?? 0}</strong>
          </div>

          <div className="admin-status-row">
            <span>Total Users</span>
            <strong>{stats.totalUsers ?? 0}</strong>
          </div>

          <Link to="/admin/users" className="admin-panel-link">
            Manage Users →
          </Link>
        </div>

        <div className="admin-panel">
          <h2>Blood Bank Overview</h2>

          <div className="admin-status-row">
            <span>Available Blood Units</span>
            <strong>{stats.totalBloodUnits ?? 0}</strong>
          </div>

          <div className="admin-status-row">
            <span>Inventory Items</span>
            <strong>{stats.totalBloodInventoryItems ?? 0}</strong>
          </div>

          <div className="admin-status-row">
            <span>Low Stock Items</span>
            <strong>{stats.lowStockItems ?? 0}</strong>
          </div>

          <div className="admin-status-row">
            <span>Expired Items</span>
            <strong>{stats.expiredBloodItems ?? 0}</strong>
          </div>
        </div>
      </section>

      <section className="admin-panel admin-recent-users">
        <div className="admin-section-heading">
          <div>
            <h2>Recent User Registrations</h2>
            <p>Latest accounts registered in MeroAsha.</p>
          </div>

          <Link to="/admin/users" className="admin-panel-link">
            View All →
          </Link>
        </div>

        {dashboard?.recentUsers?.length ? (
          <div className="admin-table-wrapper">
            <table className="admin-dashboard-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {dashboard.recentUsers.map((user) => (
                  <tr key={user._id}>
                    <td>{user.name || "—"}</td>
                    <td>{user.email || "—"}</td>
                    <td>{user.role || "—"}</td>
                    <td>
                      <span
                        className={
                          user.active
                            ? "admin-status active"
                            : "admin-status inactive"
                        }
                      >
                        {user.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="admin-empty-state">No recent registrations found.</p>
        )}
      </section>

      <section className="admin-quick-links">
        <h2>Administration Shortcuts</h2>

        <div className="admin-quick-links-grid">
          <Link to="/admin/users">👥 User Management</Link>
          <Link to="/admin/doctors">🩺 Doctor Management</Link>
          <Link to="/admin/patients">🧑‍⚕️ Patient Management</Link>
          <Link to="/admin/appointments">📅 Appointment Management</Link>
          <Link to="/admin/departments">🏥 Department Management</Link>
          <Link to="/admin/reports">📊 Reports</Link>
          <Link to="/admin/audit-logs">📋 Audit Logs</Link>
        </div>
      </section>
    </main>
  );
}

export default AdminDashboard;
