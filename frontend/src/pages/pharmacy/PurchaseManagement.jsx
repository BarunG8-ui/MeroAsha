import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import "./PurchaseManagement.css";

const emptyItem = {
  medicineId: "",
  orderedQuantity: 1,
  purchasePrice: "",
  sellingPrice: "",
};

const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const dateValue = (value) => {
  if (!value) return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const isValidFutureDate = (value, today) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value <= today) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
};

function PurchaseManagement() {
  const { user } = useAuth();
  const role = String(user?.role || "").toUpperCase();
  const canManage = ["ADMIN", "PHARMACIST"].includes(role);

  const [orders, setOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [supplierId, setSupplierId] = useState("");
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showCreate, setShowCreate] = useState(false);
  const [receivingOrder, setReceivingOrder] = useState(null);
  const [receipts, setReceipts] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [orderData, supplierData, medicineData] = await Promise.all([
        apiRequest("/purchase-orders"),
        apiRequest("/suppliers"),
        apiRequest("/medicines?active=true"),
      ]);

      setOrders(orderData.purchaseOrders || []);
      setSuppliers((supplierData.suppliers || []).filter((s) => s.active));
      setMedicines(
        (medicineData.medicines || medicineData?.data?.medicines || []).filter(
          (medicine) => medicine.active !== false
        )
      );
    } catch (err) {
      setError(err.message || "Unable to load purchase management data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadData();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadData]);

  useEffect(() => {
    if (!receivingOrder) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !saving) {
        setReceivingOrder(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [receivingOrder, saving]);

  const updateItem = (index, field, value) => {
    setItems((previous) =>
      previous.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  };

  const addItem = () => {
    setItems((previous) => [...previous, { ...emptyItem }]);
  };

  const removeItem = (index) => {
    setItems((previous) => previous.filter((_, i) => i !== index));
  };

  const resetCreateForm = () => {
    setSupplierId("");
    setItems([{ ...emptyItem }]);
    setNotes("");
    setShowCreate(false);
  };

  const createOrder = async (event) => {
    event.preventDefault();

    if (!supplierId) {
      setError("Please select a supplier.");
      return;
    }

    if (
      items.some(
        (item) =>
          !item.medicineId ||
          Number(item.orderedQuantity) < 1 ||
          item.purchasePrice === "" ||
          item.sellingPrice === ""
      )
    ) {
      setError("Complete all medicine and pricing fields.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const payload = {
        supplierId,
        notes,
        items: items.map((item) => ({
          medicineId: item.medicineId,
          orderedQuantity: Number(item.orderedQuantity),
          purchasePrice: Number(item.purchasePrice),
          sellingPrice: Number(item.sellingPrice),
        })),
      };

      const result = await apiRequest("/purchase-orders", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setSuccess(result.message || "Purchase order created.");
      resetCreateForm();
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to create purchase order.");
    } finally {
      setSaving(false);
    }
  };

  const performOrderAction = async (order, action) => {
    const labels = {
      place: "Place",
      cancel: "Cancel",
    };

    if (!window.confirm(`${labels[action]} purchase order ${order.orderNumber}?`)) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      const result = await apiRequest(
        `/purchase-orders/${order._id}/${action}`,
        { method: "PATCH" }
      );

      setSuccess(result.message || `Purchase order ${action}d.`);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to update purchase order.");
    }
  };

  const openReceiving = (order) => {
    const initialReceipts = {};

    order.items.forEach((item) => {
      initialReceipts[item._id] = {
        receivedQuantity: "",
        batchNumber: item.batchNumber || "",
        expiryDate: dateValue(item.expiryDate),
      };
    });

    setReceipts(initialReceipts);
    setReceivingOrder(order);
    setError("");
  };

  const updateReceipt = (itemId, field, value) => {
    setReceipts((previous) => ({
      ...previous,
      [itemId]: {
        ...previous[itemId],
        [field]: value,
      },
    }));
  };

  const submitReceiving = async (event) => {
    event.preventDefault();

    if (!receivingOrder) return;

    const enteredReceipts = receivingOrder.items.map((item) => {
      const receipt = receipts[item._id] || {};
      const quantityText = String(receipt.receivedQuantity ?? "").trim();
      return {
        itemId: item._id,
        remaining: Number(item.orderedQuantity) - Number(item.receivedQuantity),
        quantityText,
        receivedQuantity: quantityText ? Number(quantityText) : 0,
        batchNumber: String(receipt.batchNumber || "").trim(),
        expiryDate: receipt.expiryDate || "",
      };
    });

    const receivingItems = enteredReceipts
      .filter((item) => item.receivedQuantity > 0)
      .map(({ itemId, receivedQuantity, batchNumber, expiryDate }) => ({
        itemId,
        receivedQuantity,
        batchNumber,
        expiryDate,
      }));

    if (!receivingItems.length) {
      setError("Enter a received quantity for at least one medicine.");
      return;
    }

    const today = dateValue(new Date());
    const invalidQuantity = enteredReceipts.some(
      (item) =>
        (item.quantityText &&
          (!Number.isInteger(item.receivedQuantity) ||
            item.receivedQuantity < 0 ||
            item.receivedQuantity > item.remaining))
    );
    const invalidDetails = receivingItems.some(
      (item) =>
        !item.batchNumber ||
        !isValidFutureDate(item.expiryDate, today)
    );

    if (invalidQuantity || invalidDetails) {
      setError(
        "Received quantities must be whole numbers within the remaining amount. Enter a batch number and future expiry date for each received item."
      );
      return;
    }

    try {
      setSaving(true);
      setError("");

      const result = await apiRequest(
        `/purchase-orders/${receivingOrder._id}/receive`,
        {
          method: "POST",
          body: JSON.stringify({ items: receivingItems }),
        }
      );

      setSuccess(result.message || "Stock received successfully.");
      setReceivingOrder(null);
      setReceipts({});
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to receive stock.");
    } finally {
      setSaving(false);
    }
  };

  const filteredOrders = orders.filter((order) => {
    const matchesSearch = [
      order.orderNumber,
      order.supplierId?.companyName,
      order.supplierId?.supplierCode,
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesStatus =
      statusFilter === "ALL" || order.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const totalValue = orders.reduce(
    (sum, order) => sum + Number(order.subtotal || 0),
    0
  );

  const pendingCount = orders.filter((order) =>
    ["DRAFT", "ORDERED", "PARTIALLY_RECEIVED"].includes(order.status)
  ).length;

  const statusClass = (status) =>
    `purchase-status status-${String(status).toLowerCase()}`;

  return (
    <main className="purchase-page">
      <header className="purchase-header">
        <div>
          <span className="purchase-eyebrow">PHARMACY OPERATIONS</span>
          <h1>Purchase Management</h1>
          <p>Manage suppliers, purchase orders, deliveries, and incoming stock.</p>
        </div>

        {canManage && (
          <button
            className="purchase-primary-btn"
            onClick={() => setShowCreate((value) => !value)}
          >
            {showCreate ? "Close form" : "+ Create purchase order"}
          </button>
        )}
      </header>

      {error && <div className="purchase-alert error">{error}</div>}
      {success && <div className="purchase-alert success">{success}</div>}

      <section className="purchase-summary">
        <article>
          <span>Total purchase orders</span>
          <strong>{orders.length}</strong>
        </article>
        <article>
          <span>Pending orders</span>
          <strong>{pendingCount}</strong>
        </article>
        <article>
          <span>Registered suppliers</span>
          <strong>{suppliers.length}</strong>
        </article>
        <article>
          <span>Total order value</span>
          <strong>{money(totalValue)}</strong>
        </article>
      </section>

      {showCreate && canManage && (
        <section className="purchase-panel">
          <div className="purchase-panel-heading">
            <div>
              <h2>Create purchase order</h2>
              <p>Select a supplier and add the medicines to purchase.</p>
            </div>
          </div>

          <form onSubmit={createOrder}>
            <label className="purchase-field">
              Supplier *
              <select
                value={supplierId}
                onChange={(event) => setSupplierId(event.target.value)}
                required
              >
                <option value="">Select supplier</option>
                {suppliers.map((supplier) => (
                  <option key={supplier._id} value={supplier._id}>
                    {supplier.companyName} ({supplier.supplierCode})
                  </option>
                ))}
              </select>
            </label>

            <div className="purchase-items-heading">
              <h3>Order items</h3>
              <button type="button" className="purchase-secondary-btn" onClick={addItem}>
                + Add medicine
              </button>
            </div>

            {items.map((item, index) => (
              <div className="purchase-order-item" key={index}>
                <label className="purchase-field medicine-field">
                  Medicine *
                  <select
                    value={item.medicineId}
                    onChange={(event) =>
                      updateItem(index, "medicineId", event.target.value)
                    }
                    required
                  >
                    <option value="">Select medicine</option>
                    {medicines.map((medicine) => (
                      <option key={medicine._id} value={medicine._id}>
                        {medicine.name}
                        {medicine.strength ? ` - ${medicine.strength}` : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="purchase-field">
                  Quantity *
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={item.orderedQuantity}
                    onChange={(event) =>
                      updateItem(index, "orderedQuantity", event.target.value)
                    }
                    required
                  />
                </label>

                <label className="purchase-field">
                  Purchase price (₹) *
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.purchasePrice}
                    onChange={(event) =>
                      updateItem(index, "purchasePrice", event.target.value)
                    }
                    required
                  />
                </label>

                <label className="purchase-field">
                  Selling price (₹) *
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.sellingPrice}
                    onChange={(event) =>
                      updateItem(index, "sellingPrice", event.target.value)
                    }
                    required
                  />
                </label>

                <div className="purchase-line-total">
                  <span>Line total</span>
                  <strong>
                    {money(
                      Number(item.orderedQuantity || 0) *
                        Number(item.purchasePrice || 0)
                    )}
                  </strong>
                </div>

                {items.length > 1 && (
                  <button
                    type="button"
                    className="purchase-remove-btn"
                    onClick={() => removeItem(index)}
                    aria-label="Remove medicine"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}

            <label className="purchase-field">
              Notes
              <textarea
                rows="3"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Optional purchase notes..."
              />
            </label>

            <div className="purchase-form-actions">
              <button
                type="button"
                className="purchase-secondary-btn"
                onClick={resetCreateForm}
              >
                Discard
              </button>
              <button className="purchase-primary-btn" disabled={saving}>
                {saving ? "Creating..." : "Create draft order"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="purchase-panel">
        <div className="purchase-panel-heading">
          <div>
            <h2>Purchase orders</h2>
            <p>Track order progress and manage incoming deliveries.</p>
          </div>
          <button className="purchase-refresh-btn" onClick={loadData}>
            ↻ Refresh
          </button>
        </div>

        <div className="purchase-filters">
          <input
            type="search"
            placeholder="Search order number or supplier..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="ALL">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="ORDERED">Ordered</option>
            <option value="PARTIALLY_RECEIVED">Partially received</option>
            <option value="RECEIVED">Received</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <p className="purchase-empty">Loading purchase orders...</p>
        ) : filteredOrders.length === 0 ? (
          <p className="purchase-empty">No purchase orders found.</p>
        ) : (
          <div className="purchase-table-wrap">
            <table className="purchase-table">
              <thead>
                <tr>
                  <th>Order number</th>
                  <th>Supplier</th>
                  <th>Items</th>
                  <th>Order value</th>
                  <th>Status</th>
                  <th>Created</th>
                  {canManage && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr key={order._id}>
                    <td>
                      <strong>{order.orderNumber}</strong>
                    </td>
                    <td>{order.supplierId?.companyName || "Unknown supplier"}</td>
                    <td>
                      {order.items?.length || 0}
                      <small className="purchase-subtext">
                        {order.items?.reduce(
                          (sum, item) => sum + Number(item.orderedQuantity || 0),
                          0
                        )}{" "}
                        units ordered
                      </small>
                      <small className="purchase-subtext">
                        {order.items?.reduce(
                          (sum, item) => sum + Number(item.receivedQuantity || 0),
                          0
                        )}{" "}
                        units received
                      </small>
                    </td>
                    <td>{money(order.subtotal)}</td>
                    <td>
                      <span className={statusClass(order.status)}>
                        {order.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>{new Date(order.createdAt).toLocaleDateString("en-IN")}</td>
                    {canManage && (
                      <td>
                        <div className="purchase-actions">
                          {order.status === "DRAFT" && (
                            <button
                              onClick={() => performOrderAction(order, "place")}
                            >
                              Place
                            </button>
                          )}

                          {["ORDERED", "PARTIALLY_RECEIVED"].includes(order.status) && (
                            <button onClick={() => openReceiving(order)}>
                              Receive stock
                            </button>
                          )}

                          {["DRAFT", "ORDERED"].includes(order.status) && (
                            <button
                              className="danger-action"
                              onClick={() => performOrderAction(order, "cancel")}
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {receivingOrder && (
        <div className="purchase-modal-backdrop">
          <section
            className="purchase-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="purchase-receive-title"
          >
            <div className="purchase-panel-heading">
              <div>
                <h2 id="purchase-receive-title">Receive purchase order</h2>
                <p>{receivingOrder.orderNumber}</p>
              </div>
              <button
                type="button"
                className="purchase-close-btn"
                onClick={() => setReceivingOrder(null)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={submitReceiving}>
              {receivingOrder.items.map((item) => {
                const remaining =
                  Number(item.orderedQuantity) - Number(item.receivedQuantity);

                if (remaining <= 0) return null;

                const receipt = receipts[item._id] || {};

                return (
                  <div className="purchase-receive-item" key={item._id}>
                    <strong>
                      {item.medicineName ||
                        item.medicineId?.name ||
                        "Medicine"}
                    </strong>

                    <p>
                      Ordered: {item.orderedQuantity} · Received:{" "}
                      {item.receivedQuantity} · Remaining: {remaining}
                    </p>

                    <label className="purchase-field">
                      Quantity received *
                      <input
                        type="number"
                        min="0"
                        max={remaining}
                        step="1"
                        value={receipt.receivedQuantity}
                        onChange={(event) =>
                          updateReceipt(
                            item._id,
                            "receivedQuantity",
                            event.target.value
                          )
                        }
                      />
                    </label>

                    <label className="purchase-field">
                      Batch number *
                      <input
                        value={receipt.batchNumber || ""}
                        onChange={(event) =>
                          updateReceipt(item._id, "batchNumber", event.target.value)
                        }
                        required
                      />
                    </label>

                    <label className="purchase-field">
                      Expiry date *
                      <input
                        type="date"
                        min={dateValue(new Date())}
                        value={receipt.expiryDate || ""}
                        onChange={(event) =>
                          updateReceipt(item._id, "expiryDate", event.target.value)
                        }
                        required
                      />
                    </label>
                  </div>
                );
              })}

              <div className="purchase-form-actions">
                <button
                  type="button"
                  className="purchase-secondary-btn"
                  onClick={() => setReceivingOrder(null)}
                >
                  Close
                </button>
                <button className="purchase-primary-btn" disabled={saving}>
                  {saving ? "Receiving..." : "Confirm stock receipt"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

export default PurchaseManagement;
