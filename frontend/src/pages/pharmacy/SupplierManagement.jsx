import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../../services/api";
import "./SupplierManagement.css";

const initialForm = {
  companyName: "",
  contactPerson: "",
  phone: "",
  alternatePhone: "",
  email: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  gstin: "",
  paymentTermsDays: 0,
  notes: "",
};

function SupplierManagement() {
  const [suppliers, setSuppliers] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingSupplierId, setUpdatingSupplierId] = useState(null);
  const statusUpdateInProgress = useRef(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadSuppliers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const result = await apiRequest("/suppliers");
      setSuppliers(result.suppliers || []);
    } catch (err) {
      setError(err.message || "Unable to load suppliers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadSuppliers();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadSuppliers]);

  const filteredSuppliers = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) return suppliers;

    return suppliers.filter((supplier) =>
      [
        supplier.supplierCode,
        supplier.companyName,
        supplier.contactPerson,
        supplier.phone,
        supplier.email,
        supplier.gstin,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }, [suppliers, search]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const resetForm = () => {
    setForm(initialForm);
    setEditing(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const payload = {
        ...form,
        companyName: form.companyName.trim(),
        contactPerson: form.contactPerson.trim(),
        phone: form.phone.trim(),
        alternatePhone: form.alternatePhone.trim(),
        email: form.email.trim(),
        gstin: form.gstin.trim().toUpperCase(),
        paymentTermsDays: Number(form.paymentTermsDays),
      };

      const result = editing
        ? await apiRequest(`/suppliers/${editing._id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await apiRequest("/suppliers", {
            method: "POST",
            body: JSON.stringify(payload),
          });

      setMessage(result.message || "Supplier saved successfully.");
      resetForm();
      await loadSuppliers();
    } catch (err) {
      setError(err.message || "Unable to save supplier.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (supplier) => {
    setEditing(supplier);
    setForm({
      companyName: supplier.companyName || "",
      contactPerson: supplier.contactPerson || "",
      phone: supplier.phone || "",
      alternatePhone: supplier.alternatePhone || "",
      email: supplier.email || "",
      address: supplier.address || "",
      city: supplier.city || "",
      state: supplier.state || "",
      pincode: supplier.pincode || "",
      gstin: supplier.gstin || "",
      paymentTermsDays: supplier.paymentTermsDays ?? 0,
      notes: supplier.notes || "",
    });

    setError("");
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStatus = async (supplier) => {
    if (statusUpdateInProgress.current) return;

    const active = !supplier.active;

    if (
      !window.confirm(
        `${active ? "Activate" : "Deactivate"} ${supplier.companyName}?`
      )
    ) {
      return;
    }

    statusUpdateInProgress.current = true;
    try {
      setUpdatingSupplierId(supplier._id);
      setError("");
      setMessage("");

      const result = await apiRequest(
        `/suppliers/${supplier._id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ active }),
        }
      );

      setMessage(result.message || "Supplier status updated.");
      await loadSuppliers();
    } catch (err) {
      setError(err.message || "Unable to update supplier status.");
    } finally {
      statusUpdateInProgress.current = false;
      setUpdatingSupplierId(null);
    }
  };

  const activeCount = suppliers.filter((item) => item.active).length;
  const inactiveCount = suppliers.length - activeCount;

  return (
    <main className="supplier-page">
      <header className="supplier-header">
        <div>
          <h1>Supplier Management</h1>
          <p>Manage pharmaceutical distributors and medicine suppliers.</p>
        </div>

        <button
          className="supplier-secondary-btn"
          type="button"
          onClick={loadSuppliers}
          disabled={loading}
        >
          Refresh
        </button>
      </header>

      {error && <div className="supplier-alert error">{error}</div>}
      {message && <div className="supplier-alert success">{message}</div>}

      <section className="supplier-stats">
        <article>
          <span>Total Suppliers</span>
          <strong>{suppliers.length}</strong>
        </article>
        <article>
          <span>Active Suppliers</span>
          <strong>{activeCount}</strong>
        </article>
        <article>
          <span>Inactive Suppliers</span>
          <strong>{inactiveCount}</strong>
        </article>
      </section>

      <section className="supplier-panel">
        <h2>{editing ? "Update Supplier" : "Register New Supplier"}</h2>

        <form onSubmit={handleSubmit}>
          <div className="supplier-form-grid">
            <label>
              Company Name *
              <input
                name="companyName"
                value={form.companyName}
                onChange={handleChange}
                required
              />
            </label>

            <label>
              Contact Person
              <input
                name="contactPerson"
                value={form.contactPerson}
                onChange={handleChange}
              />
            </label>

            <label>
              Phone Number *
              <input
                name="phone"
                value={form.phone}
                onChange={handleChange}
                required
              />
            </label>

            <label>
              Alternate Phone
              <input
                name="alternatePhone"
                value={form.alternatePhone}
                onChange={handleChange}
              />
            </label>

            <label>
              Email
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
              />
            </label>

            <label>
              GSTIN
              <input
                name="gstin"
                maxLength={15}
                value={form.gstin}
                onChange={handleChange}
              />
            </label>

            <label>
              City
              <input
                name="city"
                value={form.city}
                onChange={handleChange}
              />
            </label>

            <label>
              State
              <input
                name="state"
                value={form.state}
                onChange={handleChange}
              />
            </label>

            <label>
              PIN Code
              <input
                name="pincode"
                value={form.pincode}
                onChange={handleChange}
              />
            </label>

            <label>
              Payment Terms (Days)
              <input
                type="number"
                min="0"
                name="paymentTermsDays"
                value={form.paymentTermsDays}
                onChange={handleChange}
              />
            </label>

            <label className="supplier-full-width">
              Business Address
              <textarea
                name="address"
                value={form.address}
                onChange={handleChange}
                rows="2"
              />
            </label>

            <label className="supplier-full-width">
              Notes
              <textarea
                name="notes"
                value={form.notes}
                onChange={handleChange}
                rows="2"
              />
            </label>
          </div>

          <div className="supplier-form-actions">
            <button
              className="supplier-primary-btn"
              type="submit"
              disabled={saving}
            >
              {saving
                ? "Saving..."
                : editing
                  ? "Update Supplier"
                  : "Register Supplier"}
            </button>

            {editing && (
              <button
                className="supplier-secondary-btn"
                type="button"
                onClick={resetForm}
                disabled={saving}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="supplier-panel">
        <div className="supplier-list-header">
          <h2>Registered Suppliers</h2>
          <input
            type="search"
            placeholder="Search suppliers..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {loading ? (
          <p>Loading suppliers...</p>
        ) : filteredSuppliers.length === 0 ? (
          <p className="supplier-empty">No suppliers found.</p>
        ) : (
          <div className="supplier-table-wrap">
            <table className="supplier-table">
              <thead>
                <tr>
                  <th>Supplier ID</th>
                  <th>Company</th>
                  <th>Contact</th>
                  <th>Phone</th>
                  <th>GSTIN</th>
                  <th>Payment Terms</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredSuppliers.map((supplier) => (
                  <tr key={supplier._id}>
                    <td>{supplier.supplierCode}</td>
                    <td>
                      <strong>{supplier.companyName}</strong>
                      <small>{supplier.email || "No email"}</small>
                    </td>
                    <td>{supplier.contactPerson || "—"}</td>
                    <td>{supplier.phone}</td>
                    <td>{supplier.gstin || "—"}</td>
                    <td>{supplier.paymentTermsDays} days</td>
                    <td>
                      <span
                        className={`supplier-status ${
                          supplier.active ? "active" : "inactive"
                        }`}
                      >
                        {supplier.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="supplier-actions">
                        <button
                          type="button"
                          className="supplier-edit-btn"
                          onClick={() => handleEdit(supplier)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className={
                            supplier.active
                              ? "supplier-deactivate-btn"
                              : "supplier-activate-btn"
                          }
                          onClick={() => handleStatus(supplier)}
                          disabled={Boolean(updatingSupplierId)}
                        >
                          {updatingSupplierId === supplier._id
                            ? "Updating..."
                            : supplier.active
                              ? "Deactivate"
                              : "Activate"}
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

export default SupplierManagement;
