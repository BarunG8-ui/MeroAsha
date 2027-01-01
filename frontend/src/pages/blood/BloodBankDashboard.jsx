
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { io } from "socket.io-client";

import {
  apiRequest,
  getBloodDonations,
  createBloodDonation,
  updateBloodDonationStatus,
  acceptBloodDonation,
} from "../../services/api";
import "./BloodBankDashboard.css";

const SOCKET_URL = "http://localhost:5001";

const BLOOD_GROUPS = [
  "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-",
];

const COMPONENT_TYPES = [
  { value: "WHOLE_BLOOD", label: "Whole Blood" },
  { value: "RED_CELLS", label: "Red Cells" },
  { value: "PLASMA", label: "Plasma" },
  { value: "PLATELETS", label: "Platelets" },
  { value: "CRYOPRECIPITATE", label: "Cryoprecipitate" },
];

const INITIAL_FORM = {
  bloodGroup: "A+",
  componentType: "WHOLE_BLOOD",
  unitsAvailable: "",
  minimumRequiredUnits: "5",
  expiryDate: "",
  storageLocation: "Blood Bank",
};

const getToday = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .split("T")[0];
};

const formatDate = (date) => {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getComponentLabel = (value) => {
  return (
    COMPONENT_TYPES.find((item) => item.value === value)?.label ||
    value ||
    "—"
  );
};

function BloodBankDashboard() {
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [connected, setConnected] = useState(false);

  // BLOOD DONATION MANAGEMENT

  const [donations, setDonations] = useState([]);
  const [donationsLoading, setDonationsLoading] = useState(false);
  const [showDonationForm, setShowDonationForm] = useState(false);
  const [donationSaving, setDonationSaving] = useState(false);

  const [donationForm, setDonationForm] = useState({
    donorName: "",
    donorPhone: "",
    donorBloodGroup: "A+",
    componentType: "WHOLE_BLOOD",
    unitsDonated: "1",
    expiryDate: "",
    remarks: "",
  });

  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [adjustingItem, setAdjustingItem] = useState(null);

  const [formData, setFormData] = useState(INITIAL_FORM);
  const [quantityChange, setQuantityChange] = useState("");
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [groupFilter, setGroupFilter] = useState("ALL");

  // ----------------------------------------------------------
  // LOAD INVENTORY
  // ----------------------------------------------------------

  const loadInventory = async (showLoader = false) => {
    try {
      if (showLoader) setRefreshing(true);

      setError("");

      const response = await apiRequest("/blood-inventory");

      const records = Array.isArray(response)
        ? response
        : response.inventory || response.data || [];

      setInventory(records);
      setLastUpdated(new Date());
    } catch (err) {
      setError(err.message || "Unable to load blood inventory.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ----------------------------------------------------------
  // BLOOD DONATION HANDLERS
  // ----------------------------------------------------------

  const loadDonations = async () => {
    try {
      setDonationsLoading(true);

      const response = await getBloodDonations({
        page: 1,
        limit: 100,
      });

      const records = Array.isArray(response)
        ? response
        : response.donations || response.data || [];

      setDonations(records);
    } catch (err) {
      setError(err.message || "Unable to load donations.");
    } finally {
      setDonationsLoading(false);
    }
  };

  const handleDonationChange = (e) => {
    const { name, value } = e.target;

    setDonationForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleRegisterDonation = async (e) => {
    e.preventDefault();

    const units = Number(donationForm.unitsDonated);

    if (!Number.isInteger(units) || units < 1) {
      setError("Units donated must be a positive whole number.");
      return;
    }

    if (
      !donationForm.expiryDate ||
      donationForm.expiryDate <= getToday()
    ) {
      setError("Please select a valid future expiry date.");
      return;
    }

    try {
      setDonationSaving(true);
      setError("");
      setSuccess("");

      await createBloodDonation({
        donorName: donationForm.donorName.trim(),
        donorPhone: donationForm.donorPhone.trim(),
        donorBloodGroup: donationForm.donorBloodGroup,
        componentType: donationForm.componentType,
        unitsDonated: units,
        expiryDate: donationForm.expiryDate,
        remarks: donationForm.remarks.trim(),
      });

      setSuccess("Blood donation registered successfully.");

      setDonationForm({
        donorName: "",
        donorPhone: "",
        donorBloodGroup: "A+",
        componentType: "WHOLE_BLOOD",
        unitsDonated: "1",
        expiryDate: "",
        remarks: "",
      });

      setShowDonationForm(false);

      await loadDonations();
    } catch (err) {
      setError(err.message || "Unable to register donation.");
    } finally {
      setDonationSaving(false);
    }
  };

  // ----------------------------------------------------------
  // DONATION SCREENING AND ACCEPTANCE
  // ----------------------------------------------------------

  const handleDonationScreening = async (donation, screeningStatus) => {
    const id = donation._id || donation.id;

    const action = screeningStatus === "PASSED" ? "pass" : "fail";

    if (!window.confirm(`Are you sure you want to ${action} this donation?`)) {
      return;
    }

    try {
      setDonationSaving(true);
      setError("");
      setSuccess("");

      await updateBloodDonationStatus(id, {
        screeningStatus,
      });

      setSuccess(
        screeningStatus === "PASSED"
          ? "Donation screening passed successfully."
          : "Donation screening failed. Donation rejected."
      );

      await loadDonations();
    } catch (err) {
      setError(err.message || "Unable to update screening status.");
    } finally {
      setDonationSaving(false);
    }
  };

  const handleAcceptDonation = async (donation) => {
    const id = donation._id || donation.id;

    if (
      !window.confirm(
        "Accept this donation and add its units to blood inventory?"
      )
    ) {
      return;
    }

    try {
      setDonationSaving(true);
      setError("");
      setSuccess("");

      await acceptBloodDonation(id);

      setSuccess("Donation accepted and inventory updated successfully.");

      await Promise.all([
        loadDonations(),
        loadInventory(),
      ]);
    } catch (err) {
      setError(err.message || "Unable to accept donation.");
    } finally {
      setDonationSaving(false);
    }
  };

  // ----------------------------------------------------------
  // SOCKET.IO REAL-TIME CONNECTION
  // ----------------------------------------------------------

  useEffect(() => {
    loadInventory();
    loadDonations();

    const token = localStorage.getItem("meroasha_token");

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => {
      setConnected(true);
      loadInventory();
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("connect_error", (err) => {
      console.error("Blood Bank socket error:", err.message);
      setConnected(false);
    });

    socket.on("blood:inventory_internal_updated", () => {
      loadInventory();
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // ----------------------------------------------------------
  // FORM HANDLING
  // ----------------------------------------------------------

  const handleFormChange = (e) => {
    const { name, value } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const openAddForm = () => {
    setEditingItem(null);
    setFormData(INITIAL_FORM);
    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const openEditForm = (item) => {
    setEditingItem(item);

    setFormData({
      bloodGroup: item.bloodGroup,
      componentType: item.componentType,
      unitsAvailable: String(item.unitsAvailable ?? 0),
      minimumRequiredUnits: String(item.minimumRequiredUnits ?? 5),
      expiryDate: item.expiryDate
        ? new Date(item.expiryDate).toISOString().split("T")[0]
        : "",
      storageLocation: item.storageLocation || "",
    });

    setError("");
    setSuccess("");
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;

    setShowForm(false);
    setEditingItem(null);
    setFormData(INITIAL_FORM);
  };

  // ----------------------------------------------------------
  // ADD / UPDATE INVENTORY
  // ----------------------------------------------------------

  const handleSubmitInventory = async (e) => {
    e.preventDefault();

    if (!formData.expiryDate) {
      setError("Please select an expiry date.");
      return;
    }

    if (formData.expiryDate <= getToday()) {
      setError("Expiry date must be in the future.");
      return;
    }

    const units = Number(formData.unitsAvailable);
    const minimumUnits = Number(formData.minimumRequiredUnits);

    if (
      !Number.isInteger(units) ||
      units < 0 ||
      !Number.isInteger(minimumUnits) ||
      minimumUnits < 0
    ) {
      setError("Enter valid non-negative whole numbers for units.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      if (editingItem) {
        // The existing PATCH endpoint only supports these fields.
        const payload = {
          minimumRequiredUnits: minimumUnits,
          expiryDate: formData.expiryDate,
          storageLocation: formData.storageLocation.trim(),
        };

        const id = editingItem._id || editingItem.id;

        await apiRequest(`/blood-inventory/${id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });

        setSuccess("Inventory details updated successfully.");
      } else {
        const payload = {
          bloodGroup: formData.bloodGroup,
          componentType: formData.componentType,
          unitsAvailable: units,
          minimumRequiredUnits: minimumUnits,
          expiryDate: formData.expiryDate,
          storageLocation: formData.storageLocation.trim(),
        };

        await apiRequest("/blood-inventory", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setSuccess("New blood inventory added successfully.");
      }

      setShowForm(false);
      setEditingItem(null);
      setFormData(INITIAL_FORM);

      await loadInventory();
    } catch (err) {
      setError(err.message || "Unable to save inventory.");
    } finally {
      setSaving(false);
    }
  };

  // ----------------------------------------------------------
  // OPEN STOCK ADJUSTMENT
  // ----------------------------------------------------------

  const openAdjustForm = (item) => {
    setAdjustingItem(item);
    setQuantityChange("");
    setError("");
    setSuccess("");
  };

  // ----------------------------------------------------------
  // ADJUST STOCK QUANTITY
  // ----------------------------------------------------------

  const handleAdjustStock = async (e) => {
    e.preventDefault();

    const change = Number(quantityChange);

    if (!Number.isInteger(change) || change === 0) {
      setError("Enter a non-zero whole number.");
      return;
    }

    const currentUnits = Number(adjustingItem.unitsAvailable || 0);

    if (currentUnits + change < 0) {
      setError("Stock quantity cannot become negative.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const id = adjustingItem._id || adjustingItem.id;

      await apiRequest(`/blood-inventory/${id}/quantity`, {
        method: "PATCH",
        body: JSON.stringify({
          quantityChange: change,
        }),
      });

      setAdjustingItem(null);
      setQuantityChange("");
      setSuccess("Stock quantity adjusted successfully.");

      await loadInventory();
    } catch (err) {
      setError(err.message || "Unable to adjust stock.");
    } finally {
      setSaving(false);
    }
  };

  // ----------------------------------------------------------
  // UPDATE EXPIRED INVENTORY
  // ----------------------------------------------------------

  const handleUpdateExpired = async () => {
    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await apiRequest(
        "/blood-inventory/update-expired",
        { method: "PATCH" }
      );

      setSuccess(
        response.message ||
        "Expired inventory records updated."
      );

      await loadInventory();
    } catch (err) {
      setError(err.message || "Unable to update expired records.");
    } finally {
      setSaving(false);
    }
  };

  // ----------------------------------------------------------
  // INVENTORY CALCULATIONS
  // ----------------------------------------------------------

  const totalUnits = inventory.reduce(
    (total, item) =>
      total + Number(item.unitsAvailable || 0),
    0
  );

  const availableInventory = inventory.filter((item) => {
    const expiry = item.expiryDate
      ? new Date(item.expiryDate)
      : null;

    return (
      item.active !== false &&
      Number(item.unitsAvailable) > 0 &&
      expiry &&
      expiry > new Date()
    );
  });

  const availableGroups = BLOOD_GROUPS.filter((group) =>
    availableInventory.some((item) => item.bloodGroup === group)
  );

  const lowStock = inventory.filter(
    (item) => item.status === "LOW_STOCK"
  );

  const expired = inventory.filter(
    (item) =>
      item.status === "EXPIRED" ||
      (item.expiryDate &&
        new Date(item.expiryDate) <= new Date())
  );

  const unavailable = inventory.filter(
    (item) => item.status === "UNAVAILABLE"
  );

  const filteredInventory = inventory.filter((item) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      item.bloodGroup?.toLowerCase().includes(searchText) ||
      item.componentType?.toLowerCase().includes(searchText) ||
      item.storageLocation?.toLowerCase().includes(searchText);

    const matchesStatus =
      statusFilter === "ALL" || item.status === statusFilter;

    const matchesGroup =
      groupFilter === "ALL" || item.bloodGroup === groupFilter;

    return matchesSearch && matchesStatus && matchesGroup;
  });

  // ----------------------------------------------------------
  // DASHBOARD UI
  // ----------------------------------------------------------

  return (
    <div className="blood-dashboard">

      {/* HEADER */}

      <header className="blood-dashboard-header">
        <div>
          <p className="blood-dashboard-eyebrow">
            MEROASHA • BLOOD BANK MANAGEMENT
          </p>

          <h1>Blood Bank Staff Dashboard</h1>

          <p>
            Monitor, manage and maintain hospital blood inventory.
          </p>
        </div>

        <div className="blood-dashboard-actions">
          <span className={connected ? "connection connected" : "connection"}>
            <span className="connection-dot" />
            {connected ? "Live connection" : "Disconnected"}
          </span>

          <button
            type="button"
            className="refresh-btn"
            onClick={() => loadInventory(true)}
            disabled={loading || refreshing}
          >
            ↻ {refreshing ? "Refreshing..." : "Refresh"}
          </button>

          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              setError("");
              setSuccess("");
              setShowDonationForm(true);
            }}
          >
            + Register Donation
          </button>

          <button
            type="button"
            className="add-inventory-btn"
            onClick={openAddForm}
          >
            + Add Inventory
          </button>
        </div>
      </header>

      {/* FEEDBACK */}

      {error && (
        <div className="blood-feedback error-feedback" role="alert">
          {error}
          <button type="button" onClick={() => setError("")}>
            ×
          </button>
        </div>
      )}

      {success && (
        <div className="blood-feedback success-feedback" role="status">
          {success}
          <button type="button" onClick={() => setSuccess("")}>
            ×
          </button>
        </div>
      )}

      {/* SUMMARY CARDS */}

      <section className="blood-dashboard-summary">

        <article className="blood-summary-card">
          <span>Total inventory records</span>
          <strong>{inventory.length}</strong>
          <small>All registered records</small>
        </article>

        <article className="blood-summary-card">
          <span>Total available units</span>
          <strong>{totalUnits}</strong>
          <small>Units across all records</small>
        </article>

        <article className="blood-summary-card">
          <span>Blood groups available</span>
          <strong>{availableGroups.length}/8</strong>
          <small>Groups with unexpired stock</small>
        </article>

        <article className="blood-summary-card warning">
          <span>Low-stock records</span>
          <strong>{lowStock.length}</strong>
          <small>Require replenishment</small>
        </article>

        <article className="blood-summary-card danger">
          <span>Expired records</span>
          <strong>{expired.length}</strong>
          <small>Require review</small>
        </article>

        <article className="blood-summary-card">
          <span>Unavailable records</span>
          <strong>{unavailable.length}</strong>
          <small>Zero stock</small>
        </article>

      </section>

      {/* BLOOD GROUP AVAILABILITY */}

      <section className="blood-dashboard-section">
        <div className="blood-section-heading">
          <div>
            <h2>Blood Group Availability</h2>
            <p>Overview of the eight blood groups.</p>
          </div>
        </div>

        <div className="blood-group-grid">
          {BLOOD_GROUPS.map((group) => {
            const units = availableInventory
              .filter((item) => item.bloodGroup === group)
              .reduce(
                (sum, item) => sum + Number(item.unitsAvailable || 0),
                0
              );

            return (
              <button
                type="button"
                key={group}
                className={`blood-group-card ${
                  units > 0 ? "has-stock" : "no-stock"
                }`}
                onClick={() =>
                  setGroupFilter(groupFilter === group ? "ALL" : group)
                }
              >
                <strong>{group}</strong>
                <span>{units} units</span>
                <small>{units > 0 ? "Available" : "No available stock"}</small>
              </button>
            );
          })}
        </div>
      </section>

      {/* BLOOD DONATION MANAGEMENT */}

      <section className="blood-dashboard-section">
        <div className="blood-section-heading">
          <div>
            <h2>Blood Donation Management</h2>
            <p>Register, screen and accept blood donations.</p>
          </div>

          <button
            type="button"
            className="secondary-btn"
            onClick={loadDonations}
            disabled={donationsLoading}
          >
            {donationsLoading ? "Loading..." : "↻ Refresh Donations"}
          </button>
        </div>

        {donationsLoading ? (
          <div className="blood-empty">Loading donations...</div>
        ) : donations.length === 0 ? (
          <div className="blood-empty">
            No blood donations registered yet.
          </div>
        ) : (
          <div className="blood-table-wrapper">
            <table className="blood-inventory-table">
              <thead>
                <tr>
                  <th>Donation ID</th>
                  <th>Donor</th>
                  <th>Phone</th>
                  <th>Blood Group</th>
                  <th>Component</th>
                  <th>Units</th>
                  <th>Expiry</th>
                  <th>Screening</th>
                  <th>Donation Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {donations.map((donation) => {
                  const id = donation._id || donation.id;

                  const canScreen =
                    donation.screeningStatus === "PENDING" &&
                    donation.donationStatus === "REGISTERED";

                  const canAccept =
                    donation.screeningStatus === "PASSED" &&
                    donation.donationStatus === "SCREENING";

                  return (
                    <tr key={id}>
                      <td>
                        <strong>{donation.donationId || "—"}</strong>
                      </td>

                      <td>{donation.donorName || "—"}</td>

                      <td>{donation.donorPhone || "—"}</td>

                      <td>
                        <strong className="blood-group-name">
                          {donation.donorBloodGroup || "—"}
                        </strong>
                      </td>

                      <td>{getComponentLabel(donation.componentType)}</td>

                      <td>{donation.unitsDonated ?? 0}</td>

                      <td>{formatDate(donation.expiryDate)}</td>

                      <td>
                        <span
                          className={`blood-stock-status ${
                            donation.screeningStatus?.toLowerCase() || ""
                          }`}
                        >
                          {donation.screeningStatus || "—"}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`blood-stock-status ${
                            donation.donationStatus?.toLowerCase() || ""
                          }`}
                        >
                          {donation.donationStatus || "—"}
                        </span>
                      </td>

                      <td>
                        <div className="inventory-action-buttons">
                          {canScreen && (
                            <>
                              <button
                                type="button"
                                className="edit-btn"
                                disabled={donationSaving}
                                onClick={() =>
                                  handleDonationScreening(
                                    donation,
                                    "PASSED"
                                  )
                                }
                              >
                                Pass
                              </button>

                              <button
                                type="button"
                                className="delete-btn"
                                disabled={donationSaving}
                                onClick={() =>
                                  handleDonationScreening(
                                    donation,
                                    "FAILED"
                                  )
                                }
                              >
                                Fail
                              </button>
                            </>
                          )}

                          {canAccept && (
                            <button
                              type="button"
                              className="adjust-btn"
                              disabled={donationSaving}
                              onClick={() =>
                                handleAcceptDonation(donation)
                              }
                            >
                              Accept
                            </button>
                          )}

                          {!canScreen && !canAccept && (
                            <span>—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <p className="inventory-count">
          Total donation records: {donations.length}
        </p>
      </section>

      {/* INVENTORY TABLE */}

      <section className="blood-dashboard-section">
        <div className="blood-section-heading">
          <div>
            <h2>Blood Inventory Management</h2>
            <p>View and manage all registered blood inventory.</p>
          </div>

          <button
            type="button"
            className="secondary-btn"
            onClick={handleUpdateExpired}
            disabled={saving}
          >
            Update Expired Records
          </button>
        </div>

        {/* FILTERS */}

        <div className="blood-inventory-filters">
          <input
            type="search"
            placeholder="Search blood group, component or location..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
          >
            <option value="ALL">All Blood Groups</option>
            {BLOOD_GROUPS.map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            <option value="AVAILABLE">Available</option>
            <option value="LOW_STOCK">Low Stock</option>
            <option value="UNAVAILABLE">Unavailable</option>
            <option value="EXPIRED">Expired</option>
          </select>
        </div>

        {loading ? (
          <div className="blood-empty">Loading blood inventory...</div>
        ) : (
          <div className="blood-table-wrapper">
            <table className="blood-inventory-table">
              <thead>
                <tr>
                  <th>Blood Group</th>
                  <th>Component</th>
                  <th>Available Units</th>
                  <th>Minimum Units</th>
                  <th>Expiry Date</th>
                  <th>Storage Location</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredInventory.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="table-empty">
                      No matching inventory records found.
                    </td>
                  </tr>
                ) : (
                  filteredInventory.map((item) => (
                    <tr key={item._id || item.id}>
                      <td>
                        <strong className="blood-group-name">
                          {item.bloodGroup}
                        </strong>
                      </td>

                      <td>{getComponentLabel(item.componentType)}</td>

                      <td>
                        <strong>{item.unitsAvailable}</strong>
                      </td>

                      <td>{item.minimumRequiredUnits ?? 5}</td>

                      <td>{formatDate(item.expiryDate)}</td>

                      <td>{item.storageLocation || "—"}</td>

                      <td>
                        <span
                          className={`blood-stock-status ${
                            (item.status || "unknown").toLowerCase()
                          }`}
                        >
                          {(item.status || "UNKNOWN").replace("_", " ")}
                        </span>
                      </td>

                      <td>
                        <div className="inventory-action-buttons">
                          <button
                            type="button"
                            className="edit-btn"
                            onClick={() => openEditForm(item)}
                            disabled={item.status === "EXPIRED"}
                            title="Edit inventory details"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="adjust-btn"
                            onClick={() => openAdjustForm(item)}
                            disabled={item.status === "EXPIRED"}
                            title="Adjust stock quantity"
                          >
                            Adjust
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="inventory-count">
          Showing {filteredInventory.length} of {inventory.length} records
        </div>
      </section>

      {/* OPERATIONAL ALERTS */}

      <section className="blood-dashboard-section">
        <div className="blood-section-heading">
          <div>
            <h2>Operational Alerts</h2>
            <p>Inventory requiring attention.</p>
          </div>
        </div>

        {lowStock.length === 0 &&
        expired.length === 0 &&
        unavailable.length === 0 ? (
          <div className="blood-empty">
            No operational alerts currently recorded.
          </div>
        ) : (
          <div className="blood-alert-list">
            {lowStock.map((item) => (
              <div
                className="blood-alert low"
                key={item._id || item.id}
              >
                <strong>Low Stock</strong>
                <span>
                  {item.bloodGroup} — {getComponentLabel(item.componentType)}
                  ({item.unitsAvailable} units)
                </span>
              </div>
            ))}

            {expired.map((item) => (
              <div
                className="blood-alert expired"
                key={item._id || item.id}
              >
                <strong>Expired Stock</strong>
                <span>
                  {item.bloodGroup} — {getComponentLabel(item.componentType)}
                </span>
              </div>
            ))}

            {unavailable.map((item) => (
              <div
                className="blood-alert unavailable-alert"
                key={item._id || item.id}
              >
                <strong>Unavailable</strong>
                <span>
                  {item.bloodGroup} — {getComponentLabel(item.componentType)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* BLOOD DONATION REGISTRATION MODAL */}

      {showDonationForm && (
        <div className="blood-modal-overlay">
          <div className="blood-modal">
            <div className="blood-modal-header">
              <div>
                <h2>Register Blood Donation</h2>
                <p>Enter donor and collected blood details.</p>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={() => setShowDonationForm(false)}
                disabled={donationSaving}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleRegisterDonation}>
              <div className="blood-form-grid">
                <div className="blood-form-field">
                  <label>Donor Name *</label>
                  <input
                    type="text"
                    name="donorName"
                    value={donationForm.donorName}
                    onChange={handleDonationChange}
                    placeholder="Enter donor name"
                    required
                  />
                </div>

                <div className="blood-form-field">
                  <label>Donor Phone *</label>
                  <input
                    type="tel"
                    name="donorPhone"
                    value={donationForm.donorPhone}
                    onChange={handleDonationChange}
                    placeholder="Enter phone number"
                    required
                  />
                </div>

                <div className="blood-form-field">
                  <label>Blood Group *</label>
                  <select
                    name="donorBloodGroup"
                    value={donationForm.donorBloodGroup}
                    onChange={handleDonationChange}
                    required
                  >
                    {BLOOD_GROUPS.map((group) => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="blood-form-field">
                  <label>Blood Component *</label>
                  <select
                    name="componentType"
                    value={donationForm.componentType}
                    onChange={handleDonationChange}
                    required
                  >
                    {COMPONENT_TYPES.map((component) => (
                      <option
                        key={component.value}
                        value={component.value}
                      >
                        {component.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="blood-form-field">
                  <label>Units Donated *</label>
                  <input
                    type="number"
                    name="unitsDonated"
                    min="1"
                    step="1"
                    value={donationForm.unitsDonated}
                    onChange={handleDonationChange}
                    required
                  />
                </div>

                <div className="blood-form-field">
                  <label>Expiry Date *</label>
                  <input
                    type="date"
                    name="expiryDate"
                    min={getToday()}
                    value={donationForm.expiryDate}
                    onChange={handleDonationChange}
                    required
                  />
                </div>
              </div>

              <div className="blood-form-field">
                <label>Remarks</label>
                <input
                  type="text"
                  name="remarks"
                  value={donationForm.remarks}
                  onChange={handleDonationChange}
                  placeholder="Optional remarks"
                />
              </div>

              <div className="form-note">
                New donations are automatically registered with pending
                screening. Inventory will only increase after successful
                screening and acceptance.
              </div>

              <div className="blood-modal-actions">
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={() => setShowDonationForm(false)}
                  disabled={donationSaving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="save-btn"
                  disabled={donationSaving}
                >
                  {donationSaving ? "Registering..." : "Register Donation"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT INVENTORY MODAL */}

      {showForm && (
        <div className="blood-modal-overlay">
          <div className="blood-modal">
            <div className="blood-modal-header">
              <div>
                <h2>
                  {editingItem ? "Edit Inventory" : "Add Blood Inventory"}
                </h2>
                <p>
                  {editingItem
                    ? "Update the inventory details."
                    : "Register a new blood stock record."}
                </p>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={closeForm}
                disabled={saving}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmitInventory}>
              <div className="blood-form-grid">

                <div className="blood-form-field">
                  <label>Blood Group *</label>
                  <select
                    name="bloodGroup"
                    value={formData.bloodGroup}
                    onChange={handleFormChange}
                    disabled={Boolean(editingItem)}
                    required
                  >
                    {BLOOD_GROUPS.map((group) => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="blood-form-field">
                  <label>Component Type *</label>
                  <select
                    name="componentType"
                    value={formData.componentType}
                    onChange={handleFormChange}
                    disabled={Boolean(editingItem)}
                    required
                  >
                    {COMPONENT_TYPES.map((component) => (
                      <option
                        key={component.value}
                        value={component.value}
                      >
                        {component.label}
                      </option>
                    ))}
                  </select>
                </div>

                {!editingItem && (
                  <div className="blood-form-field">
                    <label>Available Units *</label>
                    <input
                      type="number"
                      name="unitsAvailable"
                      min="0"
                      step="1"
                      value={formData.unitsAvailable}
                      onChange={handleFormChange}
                      placeholder="Enter units"
                      required
                    />
                  </div>
                )}

                <div className="blood-form-field">
                  <label>Minimum Required Units *</label>
                  <input
                    type="number"
                    name="minimumRequiredUnits"
                    min="0"
                    step="1"
                    value={formData.minimumRequiredUnits}
                    onChange={handleFormChange}
                    required
                  />
                </div>

                <div className="blood-form-field">
                  <label>Expiry Date *</label>
                  <input
                    type="date"
                    name="expiryDate"
                    min={getToday()}
                    value={formData.expiryDate}
                    onChange={handleFormChange}
                    required
                  />
                </div>

                <div className="blood-form-field">
                  <label>Storage Location</label>
                  <input
                    type="text"
                    name="storageLocation"
                    value={formData.storageLocation}
                    onChange={handleFormChange}
                    placeholder="e.g. Refrigerator A"
                  />
                </div>
              </div>

              {editingItem && (
                <p className="form-note">
                  Blood group, component type and available units cannot be
                  changed here. Use Stock Adjustment to change the quantity.
                </p>
              )}

              <div className="blood-modal-actions">
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="save-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingItem
                    ? "Update Inventory"
                    : "Add Inventory"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STOCK ADJUSTMENT MODAL */}

      {adjustingItem && (
        <div className="blood-modal-overlay">
          <div className="blood-modal adjustment-modal">
            <div className="blood-modal-header">
              <div>
                <h2>Adjust Stock Quantity</h2>
                <p>
                  {adjustingItem.bloodGroup} —{" "}
                  {getComponentLabel(adjustingItem.componentType)}
                </p>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={() => setAdjustingItem(null)}
                disabled={saving}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleAdjustStock}>
              <div className="current-stock">
                <span>Current Available Units</span>
                <strong>{adjustingItem.unitsAvailable}</strong>
              </div>

              <div className="blood-form-field">
                <label>Quantity Change *</label>
                <input
                  type="number"
                  step="1"
                  value={quantityChange}
                  onChange={(e) => setQuantityChange(e.target.value)}
                  placeholder="Example: 10 or -5"
                  required
                />
                <small>
                  Use a positive number to add stock and a negative number
                  to remove stock.
                </small>
              </div>

              {quantityChange !== "" &&
                Number.isInteger(Number(quantityChange)) &&
                Number(quantityChange) !== 0 && (
                  <div className="new-stock-preview">
                    New stock quantity:{" "}
                    <strong>
                      {Number(adjustingItem.unitsAvailable) +
                        Number(quantityChange)}
                    </strong>
                  </div>
                )}

              <div className="blood-modal-actions">
                <button
                  type="button"
                  className="cancel-btn"
                  onClick={() => setAdjustingItem(null)}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="save-btn"
                  disabled={saving}
                >
                  {saving ? "Updating..." : "Confirm Adjustment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FOOTER */}

      <footer className="blood-dashboard-footer">
        Last refreshed:{" "}
        {lastUpdated ? lastUpdated.toLocaleString() : "Not yet refreshed"}
      </footer>
    </div>
  );
}

export default BloodBankDashboard;
