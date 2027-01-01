
import { useCallback, useEffect, useState } from "react";
import {
  createExternalBloodCentre,
  getExternalBloodCentres,
  verifyExternalBloodCentre,
  updateExternalBloodCentreStatus,
} from "../../services/api";
import "./ExternalBloodCentreManagement.css";

const initialForm = {
  centreName: "",
  registrationNumber: "",
  licenseNumber: "",
  licenseValidUntil: "",
  contactPerson: "",
  email: "",
  phone: "",
  address: {
    street: "",
    city: "",
    state: "",
    country: "",
    postalCode: "",
  },
};

const ExternalBloodCentreManagement = () => {
  const [centres, setCentres] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [search, setSearch] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [remarks, setRemarks] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadCentres = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getExternalBloodCentres({
        search,
        verificationStatus: verificationFilter,
        active: activeFilter,
        limit: 100,
      });

      setCentres(response.data || []);
    } catch (err) {
      setError(err.message || "Unable to load external blood centres.");
    } finally {
      setLoading(false);
    }
  }, [search, verificationFilter, activeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCentres();
    }, 300);

    return () => clearTimeout(timer);
  }, [loadCentres]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    if (name.startsWith("address.")) {
      const field = name.split(".")[1];

      setForm((previous) => ({
        ...previous,
        address: {
          ...previous.address,
          [field]: value,
        },
      }));
      return;
    }

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleCreate = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await createExternalBloodCentre(form);

      setSuccess(
        response.message || "External blood centre registered successfully."
      );

      setForm(initialForm);
      setShowForm(false);
      await loadCentres();
    } catch (err) {
      setError(err.message || "Unable to register external blood centre.");
    } finally {
      setSaving(false);
    }
  };

  const handleVerification = async (centre, verificationStatus) => {
    const verificationRemarks = remarks[centre._id] || "";

    if (
      verificationStatus === "REJECTED" &&
      !verificationRemarks.trim()
    ) {
      setError("Please enter a reason before rejecting a centre.");
      return;
    }

    try {
      setBusyId(centre._id);
      setError("");
      setSuccess("");

      const response = await verifyExternalBloodCentre(centre._id, {
        verificationStatus,
        verificationRemarks,
      });

      setSuccess(response.message || "Verification updated successfully.");
      await loadCentres();
    } catch (err) {
      setError(err.message || "Unable to update verification.");
    } finally {
      setBusyId("");
    }
  };

  const handleToggleStatus = async (centre) => {
    try {
      setBusyId(centre._id);
      setError("");
      setSuccess("");

      const response = await updateExternalBloodCentreStatus(centre._id, {
        active: !centre.active,
      });

      setSuccess(response.message || "Centre status updated successfully.");
      await loadCentres();
    } catch (err) {
      setError(err.message || "Unable to update centre status.");
    } finally {
      setBusyId("");
    }
  };

  const formatDate = (value) => {
    if (!value) return "—";

    return new Date(value).toLocaleDateString();
  };

  const getLicenceExpired = (value) => {
    return value && new Date(value) <= new Date();
  };

  return (
    <div className="external-centre-page">
      <header className="external-centre-header">
        <div>
          <h1>External Blood Centres</h1>
          <p>
            Register, review and manage external blood supply partners.
          </p>
        </div>

        <button
          type="button"
          className="external-centre-primary-btn"
          onClick={() => setShowForm((previous) => !previous)}
        >
          {showForm ? "Close Form" : "+ Register Centre"}
        </button>
      </header>

      {error && (
        <div className="external-centre-alert error">
          {error}
        </div>
      )}

      {success && (
        <div className="external-centre-alert success">
          {success}
        </div>
      )}

      {showForm && (
        <section className="external-centre-card">
          <h2>Register External Blood Centre</h2>

          <form onSubmit={handleCreate}>
            <div className="external-centre-form-grid">
              <label>
                Centre Name *
                <input
                  name="centreName"
                  value={form.centreName}
                  onChange={handleChange}
                  maxLength={150}
                  required
                />
              </label>

              <label>
                Registration Number *
                <input
                  name="registrationNumber"
                  value={form.registrationNumber}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                Licence Number *
                <input
                  name="licenseNumber"
                  value={form.licenseNumber}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                Licence Valid Until *
                <input
                  type="date"
                  name="licenseValidUntil"
                  value={form.licenseValidUntil}
                  onChange={handleChange}
                  min={new Date().toISOString().split("T")[0]}
                  required
                />
              </label>

              <label>
                Contact Person *
                <input
                  name="contactPerson"
                  value={form.contactPerson}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                Email *
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                Phone *
                <input
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                Street Address *
                <input
                  name="address.street"
                  value={form.address.street}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                City *
                <input
                  name="address.city"
                  value={form.address.city}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                State *
                <input
                  name="address.state"
                  value={form.address.state}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                Country *
                <input
                  name="address.country"
                  value={form.address.country}
                  onChange={handleChange}
                  required
                />
              </label>

              <label>
                Postal Code
                <input
                  name="address.postalCode"
                  value={form.address.postalCode}
                  onChange={handleChange}
                />
              </label>
            </div>

            <div className="external-centre-form-actions">
              <button
                type="button"
                className="external-centre-secondary-btn"
                onClick={() => setShowForm(false)}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="external-centre-primary-btn"
                disabled={saving}
              >
                {saving ? "Registering..." : "Register Centre"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="external-centre-card">
        <div className="external-centre-list-header">
          <h2>Registered Centres</h2>

          <div className="external-centre-filters">
            <input
              type="search"
              placeholder="Search centre, licence or city..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              value={verificationFilter}
              onChange={(event) =>
                setVerificationFilter(event.target.value)
              }
            >
              <option value="">All verification statuses</option>
              <option value="PENDING">Pending</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
              <option value="EXPIRED">Expired</option>
            </select>

            <select
              value={activeFilter}
              onChange={(event) => setActiveFilter(event.target.value)}
            >
              <option value="">All account statuses</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="external-centre-empty">Loading centres...</p>
        ) : centres.length === 0 ? (
          <p className="external-centre-empty">
            No external blood centres found.
          </p>
        ) : (
          <div className="external-centre-table-wrapper">
            <table className="external-centre-table">
              <thead>
                <tr>
                  <th>Centre</th>
                  <th>Registration / Licence</th>
                  <th>Contact</th>
                  <th>Licence Expiry</th>
                  <th>Verification</th>
                  <th>Account</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {centres.map((centre) => (
                  <tr key={centre._id}>
                    <td>
                      <strong>{centre.centreName}</strong>
                      <small>
                        {centre.address?.city}, {centre.address?.country}
                      </small>
                    </td>

                    <td>
                      <span>{centre.registrationNumber}</span>
                      <small>{centre.licenseNumber}</small>
                    </td>

                    <td>
                      <span>{centre.contactPerson}</span>
                      <small>{centre.email}</small>
                      <small>{centre.phone}</small>
                    </td>

                    <td>
                      {formatDate(centre.licenseValidUntil)}
                      {getLicenceExpired(centre.licenseValidUntil) && (
                        <small className="external-centre-expired">
                          Expired
                        </small>
                      )}
                    </td>

                    <td>
                      <span
                        className={`external-centre-badge ${centre.verificationStatus?.toLowerCase()}`}
                      >
                        {centre.verificationStatus}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`external-centre-badge ${
                          centre.active ? "active" : "inactive"
                        }`}
                      >
                        {centre.active ? "Active" : "Inactive"}
                      </span>
                    </td>

                    <td>
                      <div className="external-centre-actions">
                        {centre.verificationStatus !== "VERIFIED" &&
                          centre.verificationStatus !== "EXPIRED" &&
                          centre.active && (
                            <>
                              <textarea
                                aria-label={`Verification remarks for ${centre.centreName}`}
                                placeholder="Remarks (required for rejection)"
                                value={remarks[centre._id] || ""}
                                onChange={(event) =>
                                  setRemarks((previous) => ({
                                    ...previous,
                                    [centre._id]: event.target.value,
                                  }))
                                }
                              />

                              <button
                                type="button"
                                disabled={busyId === centre._id}
                                onClick={() =>
                                  handleVerification(centre, "VERIFIED")
                                }
                              >
                                Verify
                              </button>

                              <button
                                type="button"
                                className="reject"
                                disabled={busyId === centre._id}
                                onClick={() =>
                                  handleVerification(centre, "REJECTED")
                                }
                              >
                                Reject
                              </button>
                            </>
                          )}

                        <button
                          type="button"
                          className="external-centre-toggle"
                          disabled={busyId === centre._id}
                          onClick={() => handleToggleStatus(centre)}
                        >
                          {centre.active ? "Deactivate" : "Activate"}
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
};

export default ExternalBloodCentreManagement;
