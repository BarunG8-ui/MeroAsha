import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import "./PharmacyPOS.css";

function PharmacyPOS() {
  const [medicines, setMedicines] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [discount, setDiscount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadInventory() {
      try {
        setLoading(true);
        const [medicineData, stockData] = await Promise.all([
          apiRequest("/medicines?active=true"),
          apiRequest("/medicine-stock?active=true"),
        ]);

        if (!active) return;
        setMedicines(medicineData.medicines || []);
        setStocks(stockData.stocks || []);
        setError("");
      } catch (err) {
        if (active) setError(err.message || "Unable to load pharmacy inventory.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadInventory();
    return () => {
      active = false;
    };
  }, []);

  const inventory = useMemo(() => {
    const today = new Date();

    return stocks
      .filter((stock) => {
        const medicine = stock.medicineId;
        if (!medicine || !medicine.active) return false;
        if (Number(stock.availableQuantity) <= 0) return false;
        if (new Date(stock.expiryDate) <= today) return false;

        const term = search.trim().toLowerCase();
        if (!term) return true;

        return [
          medicine.name,
          medicine.genericName,
          medicine.brandName,
          medicine.strength,
          stock.batchNumber,
        ].some((value) => String(value || "").toLowerCase().includes(term));
      })
      .sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate));
  }, [stocks, search]);

  const subtotal = cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0
  );
  const safeDiscount = Math.min(100, Math.max(0, Number(discount) || 0));
  const discountAmount = (subtotal * safeDiscount) / 100;
  const total = Math.max(0, subtotal - discountAmount);

  function addToCart(stock) {
    const medicine = stock.medicineId;
    if (!medicine || stock.availableQuantity < 1) return;

    setCart((current) => {
      const existing = current.find((item) => item.stockId === stock._id);

      if (existing) {
        if (existing.quantity >= stock.availableQuantity) return current;
        return current.map((item) =>
          item.stockId === stock._id
            ? { ...item, quantity: item.quantity + 1 }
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
          availableQuantity: stock.availableQuantity,
          unitPrice: Number(stock.sellingPrice),
          quantity: 1,
        },
      ];
    });
  }

  function updateQuantity(stockId, quantity) {
    const item = cart.find((entry) => entry.stockId === stockId);
    const next = Math.max(1, Math.min(Number(quantity) || 1, item?.availableQuantity || 1));

    setCart((current) =>
      current.map((entry) =>
        entry.stockId === stockId ? { ...entry, quantity: next } : entry
      )
    );
  }

  function removeItem(stockId) {
    setCart((current) => current.filter((item) => item.stockId !== stockId));
  }

  return (
    <div className="pharmacy-page">
      <div className="pharmacy-heading">
        <div>
          <span className="pharmacy-eyebrow">MEROASHA PHARMACY</span>
          <h1>Point of Sale</h1>
          <p>Medicine billing and batch-wise inventory</p>
        </div>
        <div className="pharmacy-status">Inventory view</div>
      </div>

      {error && <div className="pharmacy-error">{error}</div>}

      <div className="pharmacy-workspace">
        <section className="pharmacy-panel pharmacy-inventory">
          <div className="pharmacy-panel-heading">
            <div>
              <h2>Medicine inventory</h2>
              <p>Available, unexpired batches</p>
            </div>
            <span className="pharmacy-count">{inventory.length} batches</span>
          </div>

          <input
            className="pharmacy-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search medicine, generic name, brand or batch..."
          />

          {loading ? (
            <p className="pharmacy-empty">Loading inventory...</p>
          ) : inventory.length === 0 ? (
            <p className="pharmacy-empty">No matching available stock found.</p>
          ) : (
            <div className="pharmacy-stock-list">
              {inventory.map((stock) => {
                const medicine = stock.medicineId;
                return (
                  <article className="pharmacy-stock-item" key={stock._id}>
                    <div className="pharmacy-stock-main">
                      <strong>{medicine.name}</strong>
                      <span>
                        {[medicine.brandName, medicine.strength, medicine.dosageForm]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      <small>
                        Batch {stock.batchNumber} · Expires{" "}
                        {new Date(stock.expiryDate).toLocaleDateString("en-IN")}
                      </small>
                    </div>
                    <div className="pharmacy-stock-side">
                      <strong>₹{Number(stock.sellingPrice).toFixed(2)}</strong>
                      <span>{stock.availableQuantity} available</span>
                      <button type="button" onClick={() => addToCart(stock)}>
                        Add
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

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
              disabled={!cart.length}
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
                <div className="pharmacy-cart-item" key={item.stockId}>
                  <div>
                    <strong>{item.medicineName}</strong>
                    <small>Batch {item.batchNumber}</small>
                    <small>₹{item.unitPrice.toFixed(2)} each</small>
                  </div>
                  <div className="pharmacy-cart-controls">
                    <input
                      aria-label={`Quantity for ${item.medicineName}`}
                      type="number"
                      min="1"
                      max={item.availableQuantity}
                      value={item.quantity}
                      onChange={(event) =>
                        updateQuantity(item.stockId, event.target.value)
                      }
                    />
                    <strong>₹{(item.unitPrice * item.quantity).toFixed(2)}</strong>
                    <button
                      type="button"
                      className="pharmacy-remove"
                      onClick={() => removeItem(item.stockId)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pharmacy-bill-summary">
            <label htmlFor="pharmacy-discount">Bill discount (%)</label>
            <input
              id="pharmacy-discount"
              type="number"
              min="0"
              max="100"
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
            />
            <div><span>Subtotal</span><strong>₹{subtotal.toFixed(2)}</strong></div>
            <div><span>Discount</span><strong>− ₹{discountAmount.toFixed(2)}</strong></div>
            <div className="pharmacy-grand-total">
              <span>Total</span><strong>₹{total.toFixed(2)}</strong>
            </div>
            <button type="button" className="pharmacy-checkout" disabled>
              Checkout — coming in next stage
            </button>
            <small>
              This preview does not reserve stock, create a sale or accept payment.
            </small>
          </div>
        </section>
      </div>
    </div>
  );
}

export default PharmacyPOS;
