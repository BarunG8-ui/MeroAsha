
import { useCallback, useEffect, useState } from "react";
import {
  createBloodSupply,
  getBloodSupplies,
  getExternalBloodCentres,
  dispatchBloodSupply,
  cancelBloodSupply,
} from "../../services/api";
import "./BloodSupplyManagement.css";

const BLOOD_GROUPS = [
  "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-",
];

const COMPONENT_TYPES = [
  "WHOLE_BLOOD",
  "RED_CELLS",
  "PLASMA",
  "PLATELETS",
  "CRYOPRECIPITATE",
];

const STATUSES = [
  "DRAFT",
  "ORDERED",
  "DISPATCHED",
  "PARTIALLY_RECEIVED",
  "RECEIVED",
  "CANCELLED",
];

const emptyItem = () => ({
  bloodGroup: "A+",
  componentType: "WHOLE_BLOOD",
  unitsOrdered: 1,
});

const getArray = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.supplies)) return response.data.supplies;
  if (Array.isArray(response?.supplies)) return response.supplies;
  return [];
};

const getLocalDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function BloodSupplyManagement() {
  const [supplies, setSupplies] = useState([]);
  const [centres, setCentres] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [form, setForm] = useState({
    externalBloodCentre: "",
    supplierReference: "",
    expectedDeliveryDate: "",
    deliveryRemarks: "",
    items: [emptyItem()],
  });

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minDeliveryDate = getLocalDateString(tomorrow);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [supplyResponse, centreResponse] = await Promise.all([
        getBloodSupplies({ search, status: statusFilter, limit: 100 }),
        getExternalBloodCentres({
          verificationStatus: "VERIFIED",
          active: true,
          limit: 100,
        }),
      ]);

      const centreList = getArray(centreResponse);

      const eligibleCentres = centreList.filter(
        (centre) =>
          centre.active === true &&
          centre.verificationStatus === "VERIFIED"
      );

      setSupplies(getArray(supplyResponse));
      setCentres(eligibleCentres);
    } catch (err) {
      setError(err.message || "Unable to load blood supply information.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const updateItem = (index, field, value) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      ),
    }));
  };

  const addItem = () => {
    setForm((current) => ({
      ...current,
      items: [...current.items, emptyItem()],
    }));
  };

  const removeItem = (index) => {
    setForm((current) => ({
      ...current,
      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const handleCreateSupply = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.externalBloodCentre) {
      setError("Please select an external blood centre.");
      return;
    }

    if (!form.expectedDeliveryDate ||
        form.expectedDeliveryDate <= getLocalDateString(new Date())) {
      setError("Expected delivery date must be in the future.");
      return;
    }

    if (
      form.items.length === 0 ||
      form.items.some(
        (item) =>
          !item.bloodGroup ||
          !item.componentType ||
          Number(item.unitsOrdered) < 1
      )
    ) {
      setError("Please provide valid details for every supply item.");
      return;
    }

    try {
      setSaving(true);

      await createBloodSupply({
        externalBloodCentre: form.externalBloodCentre,
        supplierReference: form.supplierReference.trim(),
        expectedDeliveryDate: form.expectedDeliveryDate,
        deliveryRemarks: form.deliveryRemarks.trim(),
        items: form.items.map((item) => ({
          bloodGroup: item.bloodGroup,
          componentType: item.componentType,
          unitsOrdered: Number(item.unitsOrdered),
        })),
      });

      setSuccess("Blood supply order created successfully.");
      setForm({
        externalBloodCentre: "",
        supplierReference: "",
        expectedDeliveryDate: "",
        deliveryRemarks: "",
        items: [emptyItem()],
      });

      await loadData();
    } catch (err) {
      setError(err.message || "Unable to create the supply order.");
    } finally {
      setSaving(false);
    }
  };

  const handleDispatch = async (supply) => {
    const transportReference = window.prompt(
      `Enter transport reference for ${supply.supplyId}:`
    );

    if (transportReference === null) return;

    if (!transportReference.trim()) {
      setError("Transport reference is required for dispatch.");
      return;
    }

    const deliveryRemarks =
      window.prompt("Enter dispatch remarks (optional):") || "";

    try {
      setError("");
      setSuccess("");

      await dispatchBloodSupply(supply._id, {
        transportReference: transportReference.trim(),
        deliveryRemarks: deliveryRemarks.trim(),
      });

      setSuccess(`${supply.supplyId} dispatched successfully.`);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to dispatch the supply.");
    }
  };

  const handleCancel = async (supply) => {
    const confirmed = window.confirm(
      `Are you sure you want to cancel ${supply.supplyId}?`
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      await cancelBloodSupply(supply._id);

      setSuccess(`${supply.supplyId} cancelled successfully.`);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to cancel the supply.");
    }
  };

  const formatDate = (date) => {
    if (!date) return "—";
    return new Date(date).toLocaleDateString();
  };

  const getCentreName = (supply) => {
    const centre = supply.externalBloodCentre;
    if (centre && typeof centre === "object") {
      return centre.centreName || centre.name || "Unknown centre";
    }
    return "Unknown centre";
  };

  return (
    <div className="blood-supply-page">
      <div className="blood-supply-header">
        <div>
          <h1>Blood Supply Management</h1>
          <p>Create and manage blood supply orders from external blood centres.</p>
        </div>
        <button className="blood-supply-refresh" onClick={loadData}>
          Refresh
        </button>
      </div>

      {error && <div className="blood-supply-alert error">{error}</div>}
      {success && <div className="blood-supply-alert success">{success}</div>}

      <section className="blood-supply-card">
        <div className="blood-supply-section-heading">
          <div>
            <h2>Create Supply Order</h2>
            <p>Select a verified centre and specify the required blood components.</p>
          </div>
        </div>

        {centres.length === 0 && !loading && (
          <div className="blood-supply-info">
            No active, verified external blood centres are available.
          </div>
        )}

        <form onSubmit={handleCreateSupply}>
          <div className="blood-supply-form-grid">
            <label>
              External Blood Centre *
              <select
                value={form.externalBloodCentre}
                onChange={(event) =>
                  updateForm("externalBloodCentre", event.target.value)
                }
                required
              >
                <option value="">Select blood centre</option>
                {centres.map((centre) => (
                  <option key={centre._id} value={centre._id}>
                    {centre.centreName || centre.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Supplier Reference
              <input
                type="text"
                value={form.supplierReference}
                onChange={(event) =>
                  updateForm("supplierReference", event.target.value)
                }
                placeholder="Enter supplier reference"
              />
            </label>

            <label>
              Expected Delivery Date *
              <input
                type="date"
                min={minDeliveryDate}
                value={form.expectedDeliveryDate}
                onChange={(event) =>
                  updateForm("expectedDeliveryDate", event.target.value)
                }
                required
              />
            </label>

            <label>
              Delivery Remarks
              <input
                type="text"
                value={form.deliveryRemarks}
                onChange={(event) =>
                  updateForm("deliveryRemarks", event.target.value)
                }
                placeholder="Optional remarks"
              />
            </label>
          </div>

          <div className="blood-supply-items-heading">
            <h3>Supply Items</h3>
            <button type="button" className="blood-supply-add" onClick={addItem}>
              + Add Item
            </button>
          </div>

          {form.items.map((item, index) => (
            <div className="blood-supply-item-row" key={index}>
              <label>
                Blood Group
                <select
                  value={item.bloodGroup}
                  onChange={(event) =>
                    updateItem(index, "bloodGroup", event.target.value)
                  }
                >
                  {BLOOD_GROUPS.map((group) => (
                    <option key={group} value={group}>{group}</option>
                  ))}
                </select>
              </label>

              <label>
                Component Type
                <select
                  value={item.componentType}
                  onChange={(event) =>
                    updateItem(index, "componentType", event.target.value)
                  }
                >
                  {COMPONENT_TYPES.map((component) => (
                    <option key={component} value={component}>
                      {component.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Units Ordered
                <input
                  type="number"
                  min="1"
                  value={item.unitsOrdered}
                  onChange={(event) =>
                    updateItem(index, "unitsOrdered", event.target.value)
                  }
                  required
                />
              </label>

              <button
                type="button"
                className="blood-supply-remove"
                onClick={() => removeItem(index)}
                disabled={form.items.length === 1}
                title="Remove item"
              >
                Remove
              </button>
            </div>
          ))}

          <div className="blood-supply-form-actions">
            <button
              type="submit"
              className="blood-supply-submit"
              disabled={saving || centres.length === 0}
            >
              {saving ? "Creating..." : "Create Supply Order"}
            </button>
          </div>
        </form>
      </section>

      <section className="blood-supply-card">
        <div className="blood-supply-section-heading">
          <div>
            <h2>Supply Orders</h2>
            <p>Review, dispatch or cancel existing supply orders.</p>
          </div>
          <span className="blood-supply-count">{supplies.length} orders</span>
        </div>

        <div className="blood-supply-filters">
          <input
            type="search"
            placeholder="Search supplier reference..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>{status.replaceAll("_", " ")}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="blood-supply-empty">Loading supply orders...</div>
        ) : supplies.length === 0 ? (
          <div className="blood-supply-empty">No supply orders found.</div>
        ) : (
          <div className="blood-supply-table-wrapper">
            <table className="blood-supply-table">
              <thead>
                <tr>
                  <th>Supply ID</th>
                  <th>External Centre</th>
                  <th>Supplier Reference</th>
                  <th>Items</th>
                  <th>Expected Delivery</th>
                  <th>Status</th>
                  <th>Transport Reference</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {supplies.map((supply) => (
                  <tr key={supply._id}>
                    <td><strong>{supply.supplyId}</strong></td>
                    <td>{getCentreName(supply)}</td>
                    <td>{supply.supplierReference || "—"}</td>
                    <td>
                      {(supply.items || []).map((item, index) => (
                        <div key={`${supply._id}-${index}`}>
                          {item.bloodGroup} · {item.componentType?.replaceAll("_", " ")} · {item.unitsOrdered} units
                        </div>
                      ))}
                    </td>
                    <td>{formatDate(supply.expectedDeliveryDate)}</td>
                    <td>
                      <span className={`blood-supply-status ${supply.status?.toLowerCase()}`}>
                        {supply.status?.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>{supply.transportReference || "—"}</td>
                    <td>
                      <div className="blood-supply-actions">
                        {supply.status === "ORDERED" && (
                          <button
                            className="blood-supply-dispatch"
                            onClick={() => handleDispatch(supply)}
                          >
                            Dispatch
                          </button>
                        )}
                        {["DRAFT", "ORDERED"].includes(supply.status) && (
                          <button
                            className="blood-supply-cancel"
                            onClick={() => handleCancel(supply)}
                          >
                            Cancel
                          </button>
                        )}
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

export default BloodSupplyManagement;
