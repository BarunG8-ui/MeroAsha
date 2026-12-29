import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import "./NurseDashboard.css";

function NurseDashboard() {
  const [nurse, setNurse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const data = await apiRequest("/nurses/me");

      if (!data.success || !data.nurse) {
        throw new Error("Unable to load Nurse profile.");
      }

      setNurse(data.nurse);
    } catch (err) {
      setError(err.message || "Failed to load Nurse profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  if (loading) {
    return (
      <div className="nurse-dashboard">
        <div className="nurse-loading">Loading your Nurse dashboard...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="nurse-dashboard">
        <div className="nurse-alert">
          <strong>Unable to load dashboard</strong>
          <p>{error}</p>
          <button onClick={fetchProfile}>Try Again</button>
        </div>
      </div>
    );
  }

  const user = nurse?.userId || {};
  const department = nurse?.departmentId || {};

  return (
    <div className="nurse-dashboard">
      <div className="nurse-page-header">
        <div>
          <h1>Nurse Dashboard</h1>
          <p>Welcome to your MeroAsha nursing workspace.</p>
        </div>

        <span className="nurse-status">Active Account</span>
      </div>

      <section className="nurse-welcome-card">
        <div className="nurse-avatar">
          {user.name?.charAt(0)?.toUpperCase() || "N"}
        </div>

        <div>
          <span className="nurse-welcome-label">WELCOME BACK</span>
          <h2>{user.name || "Nurse"}</h2>
          <p>{department.name || "Department not assigned"}</p>
        </div>
      </section>

      <section className="nurse-section">
        <h2>Professional Information</h2>

        <div className="nurse-info-grid">
          <article className="nurse-info-card">
            <span>Nurse ID</span>
            <strong>{nurse.nurseId || "N/A"}</strong>
          </article>

          <article className="nurse-info-card">
            <span>Qualification</span>
            <strong>{nurse.qualification || "N/A"}</strong>
          </article>

          <article className="nurse-info-card">
            <span>Experience</span>
            <strong>{nurse.experienceYears ?? 0} years</strong>
          </article>

          <article className="nurse-info-card">
            <span>License Number</span>
            <strong>{nurse.licenseNumber || "Not provided"}</strong>
          </article>
        </div>
      </section>

      <section className="nurse-section">
        <h2>Assigned Department</h2>

        <div className="nurse-department-card">
          <div className="nurse-department-icon">✚</div>

          <div className="nurse-department-details">
            <h3>{department.name || "N/A"}</h3>
            <p>Department Code: {department.code || "N/A"}</p>
            <p>Location: {department.location || "Not specified"}</p>
            <p>Floor: {department.floor || "Not specified"}</p>
          </div>
        </div>
      </section>

      <section className="nurse-section">
        <h2>Contact Information</h2>

        <div className="nurse-info-grid">
          <article className="nurse-info-card">
            <span>Email Address</span>
            <strong>{user.email || "N/A"}</strong>
          </article>

          <article className="nurse-info-card">
            <span>Phone Number</span>
            <strong>{user.phone || "Not provided"}</strong>
          </article>
        </div>
      </section>

      <p className="nurse-dashboard-note">
        Your dashboard displays information associated with your assigned
        department. Department-specific patient and queue access will be
        enabled after backend authorization is verified.
      </p>
    </div>
  );
}

export default NurseDashboard;
