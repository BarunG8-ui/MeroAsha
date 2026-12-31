
import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import "./PharmacyPOS.css";

function getLocalDate(value) {
  if (!value) return null;

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const [year, month, day] = value
      .slice(0, 10)
      .split("-")
      .map(Number);

    return new Date(year, month - 1, day);
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function PharmacyPOS() {
  const [stocks, setStocks] = useState([]);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [amountPaid, setAmountPaid] = useState("");
  const [loading, setLoading] = useState(true);
  const [checkingOut, setCheckingOut] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [lastTransaction, setLastTransaction] = useState(null);

  // PRESCRIPTION DISPENSING
  const [prescriptions, setPrescriptions] = useState([]);
  const [prescriptionsLoading, setPrescriptionsLoading] = useState(false);
  const [prescriptionError, setPrescriptionError] = useState("");
  const [prescriptionSuccess, setPrescriptionSuccess] = useState("");
  const [selectedPrescription, setSelectedPrescription] = useState("");
  const [prescriptionNotes, setPrescriptionNotes] = useState("");
  const [dispensing, setDispensing] = useState(false);

  // LOAD AVAILABLE STOCK
  useEffect(() => {
    let active = true;

    async function loadInventory() {
      try {
        setLoading(true);

        const stockData = await apiRequest(
          "/medicine-stock?active=true"
        );

        if (!active) return;

        setStocks(
          stockData?.stocks ||
          stockData?.data?.stocks ||
          []
        );

        setError("");
      } catch (err) {
        if (active) {
          setError(
            err.message || "Unable to load pharmacy inventory."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadInventory();

    return () => {
      active = false;
    };
  }, []);

  // LOAD ACTIVE PRESCRIPTIONS
  async function loadPrescriptions() {
    try {
      setPrescriptionsLoading(true);
      setPrescriptionError("");

      const response = await apiRequest("/pharmacy/prescriptions");

      setPrescriptions(
        response?.prescriptions ||
        response?.data?.prescriptions ||
        []
      );
    } catch (err) {
      setPrescriptionError(
        err.message || "Unable to load active prescriptions."
      );
    } finally {
      setPrescriptionsLoading(false);
    }
  }

  // LOAD PRESCRIPTIONS WHEN POS OPENS
  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadPrescriptions();
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  // AVAILABLE INVENTORY
  const inventory = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const term = search.trim().toLowerCase();

    return stocks
      .filter((stock) => {
        const medicine =
          stock.medicineId &&
          typeof stock.medicineId === "object"
            ? stock.medicineId
            : null;

        if (!medicine || medicine.active === false) return false;

        // OTC POS must not sell prescription-only medicines.
        if (medicine.prescriptionRequired) return false;

        const available = Number(stock.availableQuantity);

        if (!Number.isInteger(available) || available <= 0) {
          return false;
        }

        const expiry = getLocalDate(stock.expiryDate);

        if (!expiry || expiry <= today) return false;

        if (!term) return true;

        return [
          medicine.name,
          medicine.genericName,
          medicine.brandName,
          medicine.strength,
          stock.batchNumber,
        ].some((value) =>
          String(value || "").toLowerCase().includes(term)
        );
      })
      .sort(
        (a, b) =>
          getLocalDate(a.expiryDate) -
          getLocalDate(b.expiryDate)
      );
  }, [stocks, search]);

  // BILL CALCULATIONS
  const subtotal = cart.reduce(
    (sum, item) =>
      sum + item.unitPrice * item.quantity,
    0
  );

  const safeDiscount = Math.min(
    100,
    Math.max(0, Number(discount) || 0)
  );

  const discountAmount = (subtotal * safeDiscount) / 100;

  const total = Math.max(0, subtotal - discountAmount);

  // ADD MEDICINE TO CART
  function addToCart(stock) {
    const medicine =
      stock.medicineId &&
      typeof stock.medicineId === "object"
        ? stock.medicineId
        : null;

    const availableQuantity = Number(stock.availableQuantity);
    const unitPrice = Number(stock.sellingPrice);

    if (
      !medicine ||
      medicine.prescriptionRequired ||
      !Number.isInteger(availableQuantity) ||
      availableQuantity < 1 ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0
    ) {
      setError("This medicine cannot be added to the OTC bill.");
      return;
    }

    setError("");
    setSuccess("");

    setCart((current) => {
      const existing = current.find(
        (item) => item.stockId === stock._id
      );

      if (existing) {
        if (existing.quantity >= availableQuantity) {
          setError("Maximum available quantity reached.");
          return current;
        }

        return current.map((item) =>
          item.stockId === stock._id
            ? {
                ...item,
                quantity: item.quantity + 1,
              }
            : item
        );
      }

      return [
        ...current,
        {
          stockId: stock._id,
          medicineId: medicine._id,
          medicineName: `${medicine.name} ${medicine.strength || ""}`.trim(),
          batchNumber: stock.batchNumber,
          expiryDate: stock.expiryDate,
          availableQuantity,
          unitPrice,
          quantity: 1,
        },
      ];
    });
  }

  // UPDATE QUANTITY
  function updateQuantity(stockId, quantity) {
    const item = cart.find(
      (entry) => entry.stockId === stockId
    );

    if (!item) return;

    const enteredQuantity = Number(quantity);

    if (!Number.isInteger(enteredQuantity)) return;

    const next = Math.max(
      1,
      Math.min(enteredQuantity, item.availableQuantity)
    );

    setCart((current) =>
      current.map((entry) =>
        entry.stockId === stockId
          ? { ...entry, quantity: next }
          : entry
      )
    );
  }

  // REMOVE MEDICINE
  function removeItem(stockId) {
    setCart((current) =>
      current.filter((item) => item.stockId !== stockId)
    );
  }

  // REFRESH INVENTORY AFTER CHECKOUT
  async function refreshInventory() {
    const stockData = await apiRequest(
      "/medicine-stock?active=true"
    );

    setStocks(
      stockData?.stocks ||
      stockData?.data?.stocks ||
      []
    );
  }

  // DISPENSE SELECTED PRESCRIPTION
  async function handleDispensePrescription() {
    if (!selectedPrescription) {
      setPrescriptionError("Please select a prescription.");
      return;
    }

    try {
      setDispensing(true);
      setPrescriptionError("");
      setPrescriptionSuccess("");

      const response = await apiRequest("/pharmacy/dispense", {
        method: "POST",
        body: JSON.stringify({
          prescriptionId: selectedPrescription,
          notes: prescriptionNotes.trim(),
        }),
      });

      setPrescriptionSuccess(
        response?.message || "Prescription dispensed successfully."
      );

      setSelectedPrescription("");
      setPrescriptionNotes("");

      await loadPrescriptions();
      try {
        await refreshInventory();
      } catch {
        setPrescriptionSuccess(
          "Prescription dispensed successfully, but inventory could not refresh. Reload inventory before the next sale."
        );
      }
    } catch (err) {
      setPrescriptionError(
        err.message || "Unable to dispense prescription."
      );
    } finally {
      setDispensing(false);
    }
  }

  // COMPLETE OTC CHECKOUT
  async function handleCheckout() {
    if (cart.length === 0) {
      setError("Add at least one medicine before checkout.");
      return;
    }

    const paid = Number(amountPaid);

    if (!Number.isFinite(paid) || paid < 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    if (!Number.isFinite(Number(discount)) ||
        Number(discount) < 0 ||
        Number(discount) > 100) {
      setError("Discount must be between 0 and 100.");
      return;
    }

    try {
      setCheckingOut(true);
      setError("");
      setSuccess("");
      setLastTransaction(null);

      const response = await apiRequest("/pharmacy/checkout", {
        method: "POST",
        body: JSON.stringify({
          items: cart.map((item) => ({
            stockId: item.stockId,
            quantity: item.quantity,
          })),
          discountPercentage: safeDiscount,
          paymentMethod,
          amountPaid: paid,
        }),
      });

      setLastTransaction(response.transaction || null);

      setSuccess(
        response.message || "Pharmacy sale completed successfully."
      );

      setCart([]);
      setDiscount("0");
      setAmountPaid("");
      setPaymentMethod("CASH");

      try {
        await refreshInventory();
      } catch {
        setSuccess(
          `${response.message || "Pharmacy sale completed successfully."} Inventory could not refresh; reload it before the next sale.`
        );
      }
    } catch (err) {
      setError(
        err.message || "Checkout failed. Please try again."
      );
    } finally {
      setCheckingOut(false);
    }
  }

  return (
    <div className="pharmacy-page">
      <div className="pharmacy-heading">
        <div>
          <span className="pharmacy-eyebrow">
            MEROASHA PHARMACY
          </span>

          <h1>Point of Sale</h1>

          <p>
            Medicine billing and batch-wise inventory
          </p>
        </div>

        <div className="pharmacy-status">
          OTC billing
        </div>
      </div>

      {error && (
        <div className="pharmacy-error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="pharmacy-success" role="status">
          <strong>{success}</strong>

          {lastTransaction && (
            <div>
              Transaction ID: {lastTransaction.transactionId}
            </div>
          )}

          {lastTransaction && (
            <div>
              Total: ₹{Number(lastTransaction.totalAmount).toFixed(2)}
            </div>
          )}
        </div>
      )}

      <div className="pharmacy-workspace">
        {/* PRESCRIPTION DISPENSING */}
        <section className="pharmacy-panel prescription-panel">
          <div className="pharmacy-panel-heading">
            <div>
              <h2>Prescription Dispensing</h2>
              <p>Review and dispense active patient prescriptions</p>
            </div>

            <button
              type="button"
              onClick={loadPrescriptions}
              disabled={prescriptionsLoading || dispensing}
            >
              {prescriptionsLoading ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {prescriptionError && (
            <div className="pharmacy-error" role="alert">
              {prescriptionError}
            </div>
          )}

          {prescriptionSuccess && (
            <div className="pharmacy-success" role="status">
              {prescriptionSuccess}
            </div>
          )}

          {prescriptionsLoading ? (
            <p className="pharmacy-empty">Loading prescriptions...</p>
          ) : prescriptions.length === 0 ? (
            <p className="pharmacy-empty">
              No active prescriptions waiting for dispensing.
            </p>
          ) : (
            <>
              <label htmlFor="prescription-select">
                Select prescription
              </label>

              <select
                id="prescription-select"
                className="pharmacy-search"
                value={selectedPrescription}
                disabled={dispensing}
                onChange={(event) =>
                  setSelectedPrescription(event.target.value)
                }
              >
                <option value="">Choose a prescription</option>

                {prescriptions.map((prescription) => (
                  <option
                    key={prescription._id}
                    value={prescription._id}
                  >
                    {prescription.prescriptionId} —{" "}
                    {prescription.patientId?.patientId || "Patient"} —{" "}
                    {prescription.status}
                  </option>
                ))}
              </select>

              {selectedPrescription && (() => {
                const prescription = prescriptions.find(
                  (item) => item._id === selectedPrescription
                );

                if (!prescription) return null;

                return (
                  <div className="prescription-details">
                    <h3>Prescription details</h3>

                    <p>
                      <strong>Patient ID:</strong>{" "}
                      {prescription.patientId?.patientId || "N/A"}
                    </p>

                    <p>
                      <strong>Prescription:</strong>{" "}
                      {prescription.prescriptionId}
                    </p>

                    <p>
                      <strong>Status:</strong> {prescription.status}
                    </p>

                    <div className="prescription-medicine-list">
                      {prescription.medicines?.map((medicine) => {
                        const prescribed = Number(medicine.quantity || 0);
                        const dispensed = Number(
                          medicine.dispensedQuantity || 0
                        );

                        return (
                          <article key={medicine._id}>
                            <strong>{medicine.medicineName}</strong>
                            <p>
                              {medicine.dosage} · {medicine.frequency} ·{" "}
                              {medicine.duration}
                            </p>
                            <p>
                              Prescribed: {prescribed} · Dispensed: {dispensed} ·
                              {" "}Remaining: {Math.max(0, prescribed - dispensed)}
                            </p>
                            {medicine.instructions && (
                              <small>{medicine.instructions}</small>
                            )}
                          </article>
                        );
                      })}
                    </div>

                    <label htmlFor="prescription-notes">
                      Dispensing notes
                    </label>

                    <textarea
                      id="prescription-notes"
                      className="pharmacy-search"
                      rows="3"
                      value={prescriptionNotes}
                      disabled={dispensing}
                      onChange={(event) =>
                        setPrescriptionNotes(event.target.value)
                      }
                      placeholder="Optional dispensing notes"
                    />

                    <button
                      type="button"
                      className="pharmacy-checkout"
                      disabled={dispensing}
                      onClick={handleDispensePrescription}
                    >
                      {dispensing
                        ? "Dispensing..."
                        : "Dispense prescription"}
                    </button>
                  </div>
                );
              })()}
            </>
          )}
        </section>

        {/* MEDICINE INVENTORY */}
        <section className="pharmacy-panel pharmacy-inventory">
          <div className="pharmacy-panel-heading">
            <div>
              <h2>Medicine inventory</h2>
              <p>Available, unexpired OTC batches</p>
            </div>

            <span className="pharmacy-count">
              {inventory.length} batches
            </span>
          </div>

          <input
            className="pharmacy-search"
            type="search"
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            placeholder="Search medicine, generic name, brand or batch..."
          />

          {loading ? (
            <p className="pharmacy-empty">
              Loading inventory...
            </p>
          ) : inventory.length === 0 ? (
            <p className="pharmacy-empty">
              No matching available OTC stock found.
            </p>
          ) : (
            <div className="pharmacy-stock-list">
              {inventory.map((stock) => {
                const medicine = stock.medicineId;

                return (
                  <article
                    className="pharmacy-stock-item"
                    key={stock._id}
                  >
                    <div className="pharmacy-stock-main">
                      <strong>{medicine.name}</strong>

                      <span>
                        {[
                          medicine.brandName,
                          medicine.strength,
                          medicine.dosageForm,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>

                      <small>
                        Batch {stock.batchNumber} · Expires{" "}
                        {getLocalDate(stock.expiryDate)
                          ?.toLocaleDateString("en-IN") || "Invalid date"}
                      </small>
                    </div>

                    <div className="pharmacy-stock-side">
                      <strong>
                        ₹{Number(stock.sellingPrice).toFixed(2)}
                      </strong>

                      <span>
                        {stock.availableQuantity} available
                      </span>

                      <button
                        type="button"
                        onClick={() => addToCart(stock)}
                        disabled={checkingOut}
                      >
                        Add
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* CURRENT BILL */}
        <section className="pharmacy-panel pharmacy-cart">
          <div className="pharmacy-panel-heading">
            <div>
              <h2>Current bill</h2>
              <p>{cart.length} line items</p>
            </div>

            <button
              className="pharmacy-clear"
              type="button"
              onClick={() => setCart([])}
              disabled={!cart.length || checkingOut}
            >
              Clear
            </button>
          </div>

          {cart.length === 0 ? (
            <div className="pharmacy-empty pharmacy-cart-empty">
              Add medicines from inventory to start a bill.
            </div>
          ) : (
            <div className="pharmacy-cart-list">
              {cart.map((item) => (
                <div
                  className="pharmacy-cart-item"
                  key={item.stockId}
                >
                  <div>
                    <strong>{item.medicineName}</strong>

                    <small>
                      Batch {item.batchNumber}
                    </small>

                    <small>
                      ₹{item.unitPrice.toFixed(2)} each
                    </small>
                  </div>

                  <div className="pharmacy-cart-controls">
                    <input
                      aria-label={`Quantity for ${item.medicineName}`}
                      type="number"
                      min="1"
                      max={item.availableQuantity}
                      value={item.quantity}
                      disabled={checkingOut}
                      onChange={(event) =>
                        updateQuantity(
                          item.stockId,
                          event.target.value
                        )
                      }
                    />

                    <strong>
                      ₹{(
                        item.unitPrice * item.quantity
                      ).toFixed(2)}
                    </strong>

                    <button
                      type="button"
                      className="pharmacy-remove"
                      disabled={checkingOut}
                      onClick={() =>
                        removeItem(item.stockId)
                      }
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* BILL SUMMARY */}
          <div className="pharmacy-bill-summary">
            <label htmlFor="pharmacy-discount">
              Bill discount (%)
            </label>

            <input
              id="pharmacy-discount"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={discount}
              disabled={checkingOut}
              onChange={(event) =>
                setDiscount(event.target.value)
              }
            />

            <div>
              <span>Subtotal</span>
              <strong>₹{subtotal.toFixed(2)}</strong>
            </div>

            <div>
              <span>Discount</span>
              <strong>
                − ₹{discountAmount.toFixed(2)}
              </strong>
            </div>

            <div className="pharmacy-grand-total">
              <span>Total</span>
              <strong>₹{total.toFixed(2)}</strong>
            </div>

            <label htmlFor="pharmacy-payment-method">
              Payment method
            </label>

            <select
              id="pharmacy-payment-method"
              className="pharmacy-search"
              value={paymentMethod}
              disabled={checkingOut}
              onChange={(event) =>
                setPaymentMethod(event.target.value)
              }
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
            </select>

            <label htmlFor="pharmacy-amount-paid">
              Amount received (₹)
            </label>

            <input
              id="pharmacy-amount-paid"
              type="number"
              min="0"
              step="0.01"
              className="pharmacy-search"
              value={amountPaid}
              disabled={checkingOut}
              onChange={(event) =>
                setAmountPaid(event.target.value)
              }
              placeholder="Enter amount received"
            />

            <button
              type="button"
              className="pharmacy-checkout"
              disabled={checkingOut || cart.length === 0}
              onClick={handleCheckout}
            >
              {checkingOut
                ? "Processing sale..."
                : "Complete checkout"}
            </button>

            <small>
              Stock is deducted only after the backend successfully
              records the transaction. Partial payments are recorded
              as partially paid.
            </small>
          </div>
        </section>
      </div>
    </div>
  );
}

export default PharmacyPOS;
