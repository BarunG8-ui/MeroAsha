import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import "./PharmacyInventory.css";

const EMPTY_MEDICINE = {
  name: "",
  genericName: "",
  brandName: "",
  category: "TABLET",
  strength: "",
  dosageForm: "",
  manufacturer: "",
  description: "",
  prescriptionRequired: true,
  unitPrice: "",
};

const EMPTY_STOCK = {
  medicineId: "",
  batchNumber: "",
  quantity: "",
  expiryDate: "",
  purchasePrice: "",
  sellingPrice: "",
  supplier: "",
  receivedDate: new Date().toISOString().slice(0, 10),
};

const CATEGORIES = [
  "TABLET", "CAPSULE", "SYRUP", "INJECTION", "CREAM",
  "OINTMENT", "DROPS", "INHALER", "OTHER",
];

function PharmacyInventory() {
  const [medicines, setMedicines] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [medicineForm, setMedicineForm] = useState(EMPTY_MEDICINE);
  const [stockForm, setStockForm] = useState(EMPTY_STOCK);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("inventory");
  const [loading, setLoading] = useState(true);
  const [savingMedicine, setSavingMedicine] = useState(false);
  const [savingStock, setSavingStock] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadInventory = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [medicineData, stockData] = await Promise.all([
        apiRequest("/medicines?active=true"),
        apiRequest("/medicine-stock?active=true"),
      ]);
      setMedicines(medicineData.medicines || []);
      setStocks(stockData.stocks || []);
    } catch (err) {
      setError(err.message || "Unable to load pharmacy inventory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const inThirtyDays = new Date(today);
  inThirtyDays.setDate(inThirtyDays.getDate() + 30);

  const stats = useMemo(() => {
    const usable = stocks.filter((s) => {
      const expiry = new Date(s.expiryDate);
      return Number(s.availableQuantity) > 0 && expiry > today;
    });
    const low = usable.filter((s) => Number(s.availableQuantity) <= 10);
    const expiring = usable.filter((s) => new Date(s.expiryDate) <= inThirtyDays);
    return {
      medicines: medicines.length,
      batches: stocks.length,
      units: usable.reduce((sum, s) => sum + Number(s.availableQuantity || 0), 0),
      low: low.length,
      expiring: expiring.length,
    };
  }, [medicines, stocks]);

  const filteredStocks = useMemo(() => {
    const term = search.trim().toLowerCase();
    return [...stocks]
      .filter((stock) => {
        const medicine = stock.medicineId || {};
        return !term || [
          medicine.name, medicine.genericName, medicine.brandName,
          medicine.strength, stock.batchNumber, stock.supplier,
        ].some((value) => String(value || "").toLowerCase().includes(term));
      })
      .sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate));
  }, [stocks, search]);

  async function submitMedicine(event) {
    event.preventDefault();
    setSavingMedicine(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest("/medicines", {
        method: "POST",
        body: JSON.stringify({
          ...medicineForm,
          unitPrice: Number(medicineForm.unitPrice),
        }),
      });
      setMedicineForm(EMPTY_MEDICINE);
      setSuccess("Medicine added to the catalogue.");
      await loadInventory();
      setTab("receive");
    } catch (err) {
      setError(err.message || "Unable to add medicine.");
    } finally {
      setSavingMedicine(false);
    }
  }

  async function submitStock(event) {
    event.preventDefault();
    setSavingStock(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest("/medicine-stock", {
        method: "POST",
        body: JSON.stringify({
          ...stockForm,
          quantity: Number(stockForm.quantity),
          purchasePrice: Number(stockForm.purchasePrice),
          sellingPrice: Number(stockForm.sellingPrice),
        }),
      });
      setStockForm({
        ...EMPTY_STOCK,
        receivedDate: new Date().toISOString().slice(0, 10),
      });
      setSuccess("Stock batch received successfully.");
      await loadInventory();
      setTab("inventory");
    } catch (err) {
      setError(err.message || "Unable to receive stock.");
    } finally {
      setSavingStock(false);
    }
  }

  function statusFor(stock) {
    const expiry = new Date(stock.expiryDate);
    if (expiry <= today) return ["Expired", "expired"];
    if (Number(stock.availableQuantity) <= 0) return ["Out of stock", "empty"];
    if (expiry <= inThirtyDays) return ["Expiring soon", "warning"];
    if (Number(stock.availableQuantity) <= 10) return ["Low stock", "warning"];
    return ["Available", "good"];
  }

  return (
    <main className="inventory-page">
      <header className="inventory-heading">
        <div>
          <span className="inventory-eyebrow">MEROASHA PHARMACY</span>
          <h1>Pharmacy Inventory</h1>
          <p>Medicine catalogue, stock receiving and batch monitoring</p>
        </div>
        <button className="inventory-refresh" type="button" onClick={loadInventory}>
          Refresh inventory
        </button>
      </header>

      {error && <div className="inventory-message error">{error}</div>}
      {success && <div className="inventory-message success">{success}</div>}

      <section className="inventory-stats">
        <article><span>Active medicines</span><strong>{stats.medicines}</strong></article>
        <article><span>Stock batches</span><strong>{stats.batches}</strong></article>
        <article><span>Available units</span><strong>{stats.units}</strong></article>
        <article><span>Low-stock batches</span><strong>{stats.low}</strong></article>
        <article><span>Expiring within 30 days</span><strong>{stats.expiring}</strong></article>
      </section>

      <nav className="inventory-tabs" aria-label="Inventory sections">
        <button className={tab === "inventory" ? "active" : ""} onClick={() => setTab("inventory")}>Stock overview</button>
        <button className={tab === "medicine" ? "active" : ""} onClick={() => setTab("medicine")}>Add medicine</button>
        <button className={tab === "receive" ? "active" : ""} onClick={() => setTab("receive")}>Receive stock</button>
      </nav>

      {tab === "inventory" && (
        <section className="inventory-panel">
          <div className="inventory-panel-heading">
            <div><h2>Batch-wise stock</h2><p>All active stock batches, including expired and depleted batches</p></div>
            <span>{filteredStocks.length} batches</span>
          </div>
          <input className="inventory-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search medicine, brand, batch or supplier..." />
          {loading ? <p className="inventory-empty">Loading inventory...</p> :
            filteredStocks.length === 0 ? <p className="inventory-empty">No stock batches found. Add a medicine and receive stock to begin.</p> : (
              <div className="inventory-table-wrap">
                <table className="inventory-table">
                  <thead><tr>
                    <th>Medicine</th><th>Batch</th><th>Available</th>
                    <th>Expiry date</th><th>Purchase price</th><th>Selling price</th><th>Supplier</th><th>Status</th>
                  </tr></thead>
                  <tbody>
                    {filteredStocks.map((stock) => {
                      const medicine = stock.medicineId || {};
                      const [label, kind] = statusFor(stock);
                      return <tr key={stock._id}>
                        <td><strong>{medicine.name || "Unknown medicine"}</strong><small>{[medicine.brandName, medicine.strength, medicine.dosageForm].filter(Boolean).join(" · ")}</small></td>
                        <td>{stock.batchNumber}</td>
                        <td>{stock.availableQuantity} / {stock.quantity}</td>
                        <td>{new Date(stock.expiryDate).toLocaleDateString("en-IN")}</td>
                        <td>₹{Number(stock.purchasePrice).toFixed(2)}</td>
                        <td>₹{Number(stock.sellingPrice).toFixed(2)}</td>
                        <td>{stock.supplier || "—"}</td>
                        <td><span className={`inventory-status ${kind}`}>{label}</span></td>
                      </tr>;
                    })}
                  </tbody>
                </table>
              </div>
            )}
        </section>
      )}

      {tab === "medicine" && (
        <section className="inventory-panel inventory-form-panel">
          <h2>Add medicine to catalogue</h2>
          <p>Register a medicine before receiving its stock batches.</p>
          <form onSubmit={submitMedicine} className="inventory-form">
            <label>Medicine name *<input required value={medicineForm.name} onChange={(e) => setMedicineForm({...medicineForm, name:e.target.value})} /></label>
            <label>Generic name *<input required value={medicineForm.genericName} onChange={(e) => setMedicineForm({...medicineForm, genericName:e.target.value})} /></label>
            <label>Brand name<input value={medicineForm.brandName} onChange={(e) => setMedicineForm({...medicineForm, brandName:e.target.value})} /></label>
            <label>Category *<select required value={medicineForm.category} onChange={(e) => setMedicineForm({...medicineForm, category:e.target.value})}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label>Strength *<input required placeholder="e.g. 500 mg" value={medicineForm.strength} onChange={(e) => setMedicineForm({...medicineForm, strength:e.target.value})} /></label>
            <label>Dosage form *<input required placeholder="e.g. Tablet" value={medicineForm.dosageForm} onChange={(e) => setMedicineForm({...medicineForm, dosageForm:e.target.value})} /></label>
            <label>Manufacturer<input value={medicineForm.manufacturer} onChange={(e) => setMedicineForm({...medicineForm, manufacturer:e.target.value})} /></label>
            <label>Catalogue unit price (₹) *<input required type="number" min="0" step="0.01" value={medicineForm.unitPrice} onChange={(e) => setMedicineForm({...medicineForm, unitPrice:e.target.value})} /></label>
            <label className="inventory-full">Description<textarea rows="2" value={medicineForm.description} onChange={(e) => setMedicineForm({...medicineForm, description:e.target.value})} /></label>
            <label className="inventory-check"><input type="checkbox" checked={medicineForm.prescriptionRequired} onChange={(e) => setMedicineForm({...medicineForm, prescriptionRequired:e.target.checked})} /> Prescription required</label>
            <div className="inventory-full"><button className="inventory-submit" disabled={savingMedicine}>{savingMedicine ? "Saving..." : "Add medicine"}</button></div>
          </form>
        </section>
      )}

      {tab === "receive" && (
        <section className="inventory-panel inventory-form-panel">
          <h2>Receive medicine stock</h2>
          <p>Record each supplier batch separately for expiry-aware stock management.</p>
          {medicines.length === 0 ? <p className="inventory-empty">Add a medicine to the catalogue before receiving stock.</p> : (
            <form onSubmit={submitStock} className="inventory-form">
              <label className="inventory-full">Medicine *
                <select required value={stockForm.medicineId} onChange={(e) => setStockForm({...stockForm, medicineId:e.target.value})}>
                  <option value="">Select medicine</option>
                  {medicines.map((m) => <option key={m._id} value={m._id}>{m.name} — {m.strength} ({m.genericName})</option>)}
                </select>
              </label>
              <label>Batch number *<input required value={stockForm.batchNumber} onChange={(e) => setStockForm({...stockForm, batchNumber:e.target.value})} /></label>
              <label>Quantity received *<input required type="number" min="1" step="1" value={stockForm.quantity} onChange={(e) => setStockForm({...stockForm, quantity:e.target.value})} /></label>
              <label>Expiry date *<input required type="date" min={new Date().toISOString().slice(0,10)} value={stockForm.expiryDate} onChange={(e) => setStockForm({...stockForm, expiryDate:e.target.value})} /></label>
              <label>Purchase price per unit (₹) *<input required type="number" min="0" step="0.01" value={stockForm.purchasePrice} onChange={(e) => setStockForm({...stockForm, purchasePrice:e.target.value})} /></label>
              <label>Selling price per unit (₹) *<input required type="number" min="0" step="0.01" value={stockForm.sellingPrice} onChange={(e) => setStockForm({...stockForm, sellingPrice:e.target.value})} /></label>
              <label>Supplier<input value={stockForm.supplier} onChange={(e) => setStockForm({...stockForm, supplier:e.target.value})} /></label>
              <label>Received date<input type="date" value={stockForm.receivedDate} onChange={(e) => setStockForm({...stockForm, receivedDate:e.target.value})} /></label>
              <div className="inventory-full"><button className="inventory-submit" disabled={savingStock}>{savingStock ? "Receiving..." : "Receive stock batch"}</button></div>
            </form>
          )}
        </section>
      )}
    </main>
  );
}

export default PharmacyInventory;
