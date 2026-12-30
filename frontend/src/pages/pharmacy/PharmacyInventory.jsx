
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import "./PharmacyInventory.css";

// Returns today's date in local YYYY-MM-DD format.
const getLocalDateString = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

// Parse date-only values as local dates to avoid timezone shifts.
const parseLocalDate = (value) => {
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
};

const EMPTY_MEDICINE = {
  name: "",
  genericName: "",
  brandName: "",
  productCategory: "MEDICINES",
  subCategory: "",
  category: "TABLET",
  strength: "",
  dosageForm: "",
  manufacturer: "",
  imageUrl: "",
  hsnCode: "",
  gstRate: "0",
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
  receivedDate: getLocalDateString(),
};

const CATEGORIES = [
  "TABLET",
  "CAPSULE",
  "SYRUP",
  "INJECTION",
  "CREAM",
  "OINTMENT",
  "DROPS",
  "INHALER",
  "OTHER",
];

const PRODUCT_CATEGORIES = {
  MEDICINES: {
    label: "Medicines",
    subCategories: [
      "Bone, Joint & Muscle",
      "Sleep Aids",
      "Wound Care",
      "Cold & Cough",
      "Eye Care",
      "Respiratory",
      "Stomach Care",
      "Kidney Care",
      "Cholesterol",
      "Blood Pressure",
      "Cardiac",
      "Pain Relief",
      "Diabetic Care",
      "Liver Care",
      "Mental Wellness",
      "Sexual Health",
      "Skin, Hair & Nails",
      "Immunity Boosters",
      "Pregnancy Care",
      "Menstrual Care",
    ],
  },
  OTC_MEDICINES: {
    label: "OTC Medicines",
    subCategories: [
      "Cold & Cough",
      "Pain Relief",
      "Eye & Ear Care",
      "Indigestion",
      "First Aid",
      "Antiseptic Liquids",
      "Wound Care",
    ],
  },
  VITAMINS_SUPPLEMENTS: {
    label: "Vitamins & Supplements",
    subCategories: [
      "Vitamin A",
      "Vitamin B",
      "Vitamin C",
      "Vitamin D",
      "Vitamin E",
      "Multivitamins",
      "Calcium",
      "Iron",
      "Magnesium",
      "Zinc",
      "Fish Oil",
      "Cod Liver Oil",
      "Omega & Fish Oil",
      "Protein Powders",
      "Immunity Boosters",
    ],
  },
  AYURVEDIC_PRODUCTS: {
    label: "Ayurvedic Products",
    subCategories: [
      "Amla",
      "Tulsi",
      "Aloe Vera",
      "Ashwagandha",
      "Giloy",
      "Triphala",
      "Shilajit",
      "Neem",
      "Turmeric",
      "Chyawanprash",
      "Herbal Juices",
      "Honey",
    ],
  },
  MEDICAL_DEVICES: {
    label: "Medical Devices",
    subCategories: [
      "Diabetes Testing Kits",
      "Glucometers",
      "Test Strips",
      "Thermometers",
      "Blood Pressure Monitors",
      "Pulse Oximeters",
      "Nebulizers",
      "Pregnancy Test Kits",
    ],
  },
  PERSONAL_CARE_HEALTHCARE: {
    label: "Personal Care & Healthcare",
    subCategories: [
      "Face Masks",
      "Gloves",
      "Adult Diapers",
      "Sanitary Pads",
      "Personal Hygiene",
      "Healthcare Essentials",
    ],
  },
};

function PharmacyInventory() {
  const [medicines, setMedicines] = useState([]);
  const [stocks, setStocks] = useState([]);

  const [medicineForm, setMedicineForm] = useState(EMPTY_MEDICINE);
  const [stockForm, setStockForm] = useState(EMPTY_STOCK);
  // DRUGDB LIVE MEDICINE SEARCH
  const [externalSearchQuery, setExternalSearchQuery] = useState("");
  const [externalSearchResults, setExternalSearchResults] = useState([]);
  const [searchingExternal, setSearchingExternal] = useState(false);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [tab, setTab] = useState("inventory");

  const [loading, setLoading] = useState(true);
  const [savingMedicine, setSavingMedicine] = useState(false);
  const [savingStock, setSavingStock] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const todayString = getLocalDateString();

  // SEARCH LIVE INDIAN MEDICINE CATALOGUE
  useEffect(() => {
    const query = externalSearchQuery.trim();

    if (query.length < 2) {
      setExternalSearchResults([]);
      setSearchingExternal(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setSearchingExternal(true);

        const data = await apiRequest(
          `/medicines/external-search?q=${encodeURIComponent(query)}&limit=10`
        );

        setExternalSearchResults(data.results || []);
      } catch (err) {
        console.error("DrugDB search failed:", err);
        setExternalSearchResults([]);
      } finally {
        setSearchingExternal(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [externalSearchQuery]);

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const minimumExpiryDate = getLocalDateString(tomorrow);

  // LOAD MEDICINES AND STOCK
  const loadInventory = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [medicineData, stockData] = await Promise.all([
        apiRequest("/medicines?active=true"),
        apiRequest("/medicine-stock?active=true"),
      ]);

      setMedicines(
        medicineData?.medicines ||
        medicineData?.data?.medicines ||
        []
      );

      setStocks(
        stockData?.stocks ||
        stockData?.data?.stocks ||
        []
      );
    } catch (err) {
      setError(err.message || "Unable to load pharmacy inventory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const fetchInventory = async () => {
      try {
        const [medicineData, stockData] = await Promise.all([
          apiRequest("/medicines?active=true"),
          apiRequest("/medicine-stock?active=true"),
        ]);

        if (!isMounted) return;

        setMedicines(
          medicineData?.medicines ||
          medicineData?.data?.medicines ||
          []
        );

        setStocks(
          stockData?.stocks ||
          stockData?.data?.stocks ||
          []
        );
      } catch (err) {
        if (isMounted) {
          setError(err.message || "Unable to load pharmacy inventory.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchInventory();

    return () => {
      isMounted = false;
    };
  }, []);

  // INVENTORY STATISTICS
  const stats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const inThirtyDays = new Date(today);
    inThirtyDays.setDate(inThirtyDays.getDate() + 30);

    const usable = stocks.filter((stock) => {
      const expiry = parseLocalDate(stock.expiryDate);

      return (
        Number(stock.availableQuantity) > 0 &&
        expiry &&
        expiry > today
      );
    });

    const low = usable.filter(
      (stock) => Number(stock.availableQuantity) <= 10
    );

    const expiring = usable.filter((stock) => {
      const expiry = parseLocalDate(stock.expiryDate);
      return expiry && expiry <= inThirtyDays;
    });

    return {
      medicines: medicines.length,
      batches: stocks.length,
      units: usable.reduce(
        (sum, stock) =>
          sum + Number(stock.availableQuantity || 0),
        0
      ),
      low: low.length,
      expiring: expiring.length,
    };
  }, [medicines, stocks]);

  // SEARCH AND SORT STOCK
  const filteredStocks = useMemo(() => {
    const term = search.trim().toLowerCase();

    return [...stocks]
      .filter((stock) => {
        const medicine =
          stock.medicineId &&
          typeof stock.medicineId === "object"
            ? stock.medicineId
            : {};

        const matchesCategory =
          categoryFilter === "ALL" ||
          medicine.productCategory === categoryFilter;

        return (
          matchesCategory &&
          (
            !term ||
            [
              medicine.name,
              medicine.genericName,
              medicine.brandName,
              medicine.strength,
              medicine.subCategory,
              stock.batchNumber,
              stock.supplier,
            ].some((value) =>
              String(value || "").toLowerCase().includes(term)
            )
          )
        );
      })
      .sort(
        (a, b) =>
          new Date(a.expiryDate) - new Date(b.expiryDate)
      );
  }, [stocks, search, categoryFilter]);

  // ADD MEDICINE
  async function submitMedicine(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const unitPrice = Number(medicineForm.unitPrice);
    const gstRate = Number(medicineForm.gstRate);

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      setError("Enter a valid medicine unit price.");
      return;
    }

    if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100) {
      setError("GST rate must be between 0 and 100.");
      return;
    }

    try {
      setSavingMedicine(true);

      await apiRequest("/medicines", {
        method: "POST",
        body: JSON.stringify({
          ...medicineForm,
          name: medicineForm.name.trim(),
          genericName: medicineForm.genericName.trim(),
          brandName: medicineForm.brandName.trim(),
          strength: medicineForm.strength.trim(),
          dosageForm: medicineForm.dosageForm.trim(),
          imageUrl: medicineForm.imageUrl.trim(),
          hsnCode: medicineForm.hsnCode.trim(),
          gstRate,
          unitPrice,
        }),
      });

      setMedicineForm({ ...EMPTY_MEDICINE });
      setSuccess("Medicine added to the catalogue.");

      await loadInventory();
      setTab("receive");
    } catch (err) {
      setError(err.message || "Unable to add medicine.");
    } finally {
      setSavingMedicine(false);
    }
  }

  // RECEIVE MEDICINE STOCK
  async function submitStock(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const quantity = Number(stockForm.quantity);
    const purchasePrice = Number(stockForm.purchasePrice);
    const sellingPrice = Number(stockForm.sellingPrice);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      setError("Quantity must be a positive whole number.");
      return;
    }

    if (
      !Number.isFinite(purchasePrice) ||
      purchasePrice < 0 ||
      !Number.isFinite(sellingPrice) ||
      sellingPrice < 0
    ) {
      setError("Enter valid purchase and selling prices.");
      return;
    }

    if (stockForm.expiryDate <= todayString) {
      setError("Expiry date must be a future date.");
      return;
    }

    try {
      setSavingStock(true);

      await apiRequest("/medicine-stock", {
        method: "POST",
        body: JSON.stringify({
          ...stockForm,
          batchNumber: stockForm.batchNumber.trim(),
          supplier: stockForm.supplier.trim(),
          quantity,
          purchasePrice,
          sellingPrice,
        }),
      });

      setStockForm({
        ...EMPTY_STOCK,
        receivedDate: getLocalDateString(),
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

  // STOCK STATUS
  function statusFor(stock) {
    const expiry = parseLocalDate(stock.expiryDate);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const inThirtyDays = new Date(today);
    inThirtyDays.setDate(inThirtyDays.getDate() + 30);

    if (!expiry) return ["Invalid expiry", "expired"];

    if (expiry < today) return ["Expired", "expired"];

    if (Number(stock.availableQuantity) <= 0) {
      return ["Out of stock", "empty"];
    }

    if (expiry <= inThirtyDays) {
      return ["Expiring soon", "warning"];
    }

    if (Number(stock.availableQuantity) <= 10) {
      return ["Low stock", "warning"];
    }

    return ["Available", "good"];
  }

  return (
    <main className="inventory-page">
      <header className="inventory-heading">
        <div>
          <span className="inventory-eyebrow">
            MEROASHA PHARMACY
          </span>

          <h1>Pharmacy Inventory</h1>

          <p>
            Medicine catalogue, stock receiving and batch monitoring
          </p>
        </div>

        <button
          className="inventory-refresh"
          type="button"
          onClick={loadInventory}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh inventory"}
        </button>
      </header>

      {error && (
        <div className="inventory-message error" role="alert">
          {error}
        </div>
      )}

      {success && (
        <div className="inventory-message success" role="status">
          {success}
        </div>
      )}

      {/* INVENTORY STATISTICS */}
      <section className="inventory-stats">
        <article>
          <span>Active medicines</span>
          <strong>{stats.medicines}</strong>
        </article>

        <article>
          <span>Stock batches</span>
          <strong>{stats.batches}</strong>
        </article>

        <article>
          <span>Available units</span>
          <strong>{stats.units}</strong>
        </article>

        <article>
          <span>Low-stock batches</span>
          <strong>{stats.low}</strong>
        </article>

        <article>
          <span>Expiring within 30 days</span>
          <strong>{stats.expiring}</strong>
        </article>
      </section>

      {/* INVENTORY TABS */}
      <nav
        className="inventory-tabs"
        aria-label="Inventory sections"
      >
        <button
          type="button"
          className={tab === "inventory" ? "active" : ""}
          onClick={() => setTab("inventory")}
        >
          Stock overview
        </button>

        <button
          type="button"
          className={tab === "medicine" ? "active" : ""}
          onClick={() => setTab("medicine")}
        >
          Add medicine
        </button>

        <button
          type="button"
          className={tab === "receive" ? "active" : ""}
          onClick={() => setTab("receive")}
        >
          Receive stock
        </button>
      </nav>

      {/* STOCK OVERVIEW */}
      {tab === "inventory" && (
        <section className="inventory-panel">
          <div className="inventory-panel-heading">
            <div>
              <h2>Batch-wise stock</h2>
              <p>
                All active stock batches, including expired and
                depleted batches
              </p>
            </div>

            <span>{filteredStocks.length} batches</span>
          </div>

          <input
            className="inventory-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search medicine, brand, batch or supplier..."
          />

          <select
            className="inventory-category-filter"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            aria-label="Filter inventory by product category"
          >
            <option value="ALL">All product categories</option>
            {Object.entries(PRODUCT_CATEGORIES).map(([value, item]) => (
              <option key={value} value={value}>
                {item.label}
              </option>
            ))}
          </select>

          {loading ? (
            <p className="inventory-empty">
              Loading inventory...
            </p>
          ) : filteredStocks.length === 0 ? (
            <p className="inventory-empty">
              No stock batches found. Add a medicine and receive
              stock to begin.
            </p>
          ) : (
            <div className="inventory-table-wrap">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Batch</th>
                    <th>Available</th>
                    <th>Expiry date</th>
                    <th>Purchase price</th>
                    <th>Selling price</th>
                    <th>Supplier</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredStocks.map((stock) => {
                    const medicine =
                      stock.medicineId &&
                      typeof stock.medicineId === "object"
                        ? stock.medicineId
                        : {};

                    const [label, kind] = statusFor(stock);

                    return (
                      <tr key={stock._id}>
                        <td>
                          <div className="medicine-product-display">
                            {medicine.imageUrl ? (
                              <img
                                src={medicine.imageUrl}
                                alt={medicine.name || "Medicine"}
                                className="medicine-product-image"
                                loading="lazy"
                                onError={(event) => {
                                  event.currentTarget.style.display = "none";
                                }}
                              />
                            ) : (
                              <div className="medicine-image-placeholder">
                                <span>💊</span>
                              </div>
                            )}

                            <strong>
                              {medicine.name || "Unknown medicine"}
                            </strong>
                          </div>

                          <small>
                            {[
                              PRODUCT_CATEGORIES[medicine.productCategory]?.label,
                              medicine.subCategory,
                              medicine.brandName,
                              medicine.strength,
                              medicine.dosageForm,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                        </td>

                        <td>{stock.batchNumber}</td>

                        <td>
                          {stock.availableQuantity} / {stock.quantity}
                        </td>

                        <td>
                          {parseLocalDate(stock.expiryDate)
                            ?.toLocaleDateString("en-IN") || "Invalid date"}
                        </td>

                        <td>
                          ₹{Number(stock.purchasePrice).toFixed(2)}
                        </td>

                        <td>
                          ₹{Number(stock.sellingPrice).toFixed(2)}
                        </td>

                        <td>{stock.supplier || "—"}</td>

                        <td>
                          <span
                            className={`inventory-status ${kind}`}
                          >
                            {label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ADD MEDICINE */}
      {tab === "medicine" && (
        <section className="inventory-panel inventory-form-panel">
          <h2>Add medicine to catalogue</h2>

          <div className="drugdb-search">
            <label htmlFor="drugdb-search-input">
              Search Indian medicine catalogue
            </label>

            <input
              id="drugdb-search-input"
              type="search"
              placeholder="Search medicine, e.g. Dolo 650"
              value={externalSearchQuery}
              onChange={(event) =>
                setExternalSearchQuery(event.target.value)
              }
            />

            {searchingExternal && (
              <p>Searching medicine catalogue...</p>
            )}

            {externalSearchResults.length > 0 && (
              <div className="drugdb-results">
                {externalSearchResults.map((item) => {
                  const normalize = (value) =>
                    String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
                  const itemStrength =
                    String(item.composition || "").match(/\(([^)]+)\)/)?.[1] || "";

                  const existingMedicine = medicines.find(
                    (medicine) =>
                      normalize(medicine.name) === normalize(item.name) &&
                      normalize(medicine.strength) === normalize(itemStrength)
                  );

                  return (
                    <button
                      type="button"
                      key={item.product_id}
                      className="drugdb-result"
                      disabled={Boolean(existingMedicine)}
                      onClick={() => {
                        if (existingMedicine) return;

                        const form = {
                          ...medicineForm,
                          name: item.name || "",
                          genericName: item.composition || "",
                          brandName: "",
                          category: "OTHER",
                          dosageForm: item.dosage_form || "",
                          strength: itemStrength,
                          manufacturer: item.manufacturer || "",
                          imageUrl: item.image || "",
                          description: [
                            item.composition,
                            item.packaging,
                            `DrugDB Product ID: ${item.product_id}`,
                          ]
                            .filter(Boolean)
                            .join(" | "),
                          productCategory: "MEDICINES",
                          unitPrice: "",
                          hsnCode: "",
                          gstRate: "0",
                        };

                        const formType = String(
                          item.dosage_form || ""
                        ).toUpperCase();

                        if (formType.includes("TABLET")) form.category = "TABLET";
                        else if (formType.includes("CAPSULE")) form.category = "CAPSULE";
                        else if (formType.includes("SYRUP")) form.category = "SYRUP";
                        else if (formType.includes("INJECTION")) form.category = "INJECTION";
                        else if (formType.includes("CREAM")) form.category = "CREAM";
                        else if (formType.includes("OINTMENT")) form.category = "OINTMENT";
                        else if (formType.includes("DROPS")) form.category = "DROPS";
                        else if (formType.includes("INHALER")) form.category = "INHALER";

                        setMedicineForm(form);
                        setExternalSearchResults([]);
                        setExternalSearchQuery("");
                        setSuccess(
                          "Medicine details loaded. Verify the information and enter the selling unit price."
                        );
                      }}
                    >
                      <strong>{item.name}</strong>
                      <span>{item.composition || "Composition unavailable"}</span>
                      <span>{item.manufacturer || "Manufacturer unavailable"}</span>
                      <span>{item.packaging || "Pack size unavailable"}</span>
                      <span>
                        MRP: {item.mrp != null ? `₹${item.mrp}` : "Not available"}
                      </span>
                      {existingMedicine && (
                        <span className="drugdb-already-added">
                          Already Added to MeroAsha
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {!searchingExternal &&
              externalSearchQuery.trim().length >= 2 &&
              externalSearchResults.length === 0 && (
                <p>No results found. You can still enter the medicine manually.</p>
              )}
          </div>

          <p>
            Register a medicine before receiving its stock batches.
          </p>

          <form
            onSubmit={submitMedicine}
            className="inventory-form"
          >
            <label>
              Medicine name *
              <input
                required
                value={medicineForm.name}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    name: event.target.value,
                  })
                }
              />
            </label>

            <label>
              Generic name *
              <input
                required
                value={medicineForm.genericName}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    genericName: event.target.value,
                  })
                }
              />
            </label>

            <label>
              Brand name
              <input
                value={medicineForm.brandName}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    brandName: event.target.value,
                  })
                }
              />
            </label>

            <label>
              Product category *
              <select
                required
                value={medicineForm.productCategory}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    productCategory: event.target.value,
                    subCategory: "",
                  })
                }
              >
                {Object.entries(PRODUCT_CATEGORIES).map(([value, item]) => (
                  <option key={value} value={value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Subcategory
              <select
                value={medicineForm.subCategory}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    subCategory: event.target.value,
                  })
                }
              >
                <option value="">Select subcategory</option>
                {PRODUCT_CATEGORIES[medicineForm.productCategory].subCategories.map(
                  (item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  )
                )}
              </select>
            </label>

            <label>
              Medicine type *
              <select
                required
                value={medicineForm.category}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    category: event.target.value,
                  })
                }
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Strength *
              <input
                required
                placeholder="e.g. 500 mg"
                value={medicineForm.strength}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    strength: event.target.value,
                  })
                }
              />
            </label>

            <label>
              Dosage form *
              <input
                required
                placeholder="e.g. Tablet"
                value={medicineForm.dosageForm}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    dosageForm: event.target.value,
                  })
                }
              />
            </label>

            <label>
              Manufacturer
              <input
                value={medicineForm.manufacturer}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    manufacturer: event.target.value,
                  })
                }
              />
            </label>

            <label>
              HSN Code
              <input
                type="text"
                placeholder="Enter HSN code"
                value={medicineForm.hsnCode}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    hsnCode: event.target.value,
                  })
                }
              />
            </label>

            <label>
              GST Rate (%)
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                placeholder="Enter GST rate"
                value={medicineForm.gstRate}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    gstRate: event.target.value,
                  })
                }
              />
            </label>

            <label>
              Catalogue unit price (₹) *
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={medicineForm.unitPrice}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    unitPrice: event.target.value,
                  })
                }
              />
            </label>

            <label className="inventory-full">
              Description
              <textarea
                rows="2"
                value={medicineForm.description}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    description: event.target.value,
                  })
                }
              />
            </label>

            <label className="inventory-check">
              <input
                type="checkbox"
                checked={medicineForm.prescriptionRequired}
                onChange={(event) =>
                  setMedicineForm({
                    ...medicineForm,
                    prescriptionRequired: event.target.checked,
                  })
                }
              />

              Prescription required
            </label>

            <div className="inventory-full">
              <button
                className="inventory-submit"
                type="submit"
                disabled={savingMedicine}
              >
                {savingMedicine ? "Saving..." : "Add medicine"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* RECEIVE STOCK */}
      {tab === "receive" && (
        <section className="inventory-panel inventory-form-panel">
          <h2>Receive medicine stock</h2>

          <p>
            Record each supplier batch separately for expiry-aware
            stock management.
          </p>

          {medicines.length === 0 ? (
            <p className="inventory-empty">
              Add a medicine to the catalogue before receiving stock.
            </p>
          ) : (
            <form
              onSubmit={submitStock}
              className="inventory-form"
            >
              <label className="inventory-full">
                Medicine *
                <select
                  required
                  value={stockForm.medicineId}
                  onChange={(event) =>
                    setStockForm({
                      ...stockForm,
                      medicineId: event.target.value,
                    })
                  }
                >
                  <option value="">Select medicine</option>

                  {medicines.map((medicine) => (
                    <option
                      key={medicine._id}
                      value={medicine._id}
                    >
                      {medicine.name} — {medicine.strength} (
                      {medicine.genericName})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Batch number *
                <input
                  required
                  value={stockForm.batchNumber}
                  onChange={(event) =>
                    setStockForm({
                      ...stockForm,
                      batchNumber: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Quantity received *
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  value={stockForm.quantity}
                  onChange={(event) =>
                    setStockForm({
                      ...stockForm,
                      quantity: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Expiry date *
                <input
                  required
                  type="date"
                  min={minimumExpiryDate}
                  value={stockForm.expiryDate}
                  onChange={(event) =>
                    setStockForm({
                      ...stockForm,
                      expiryDate: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Purchase price per unit (₹) *
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={stockForm.purchasePrice}
                  onChange={(event) =>
                    setStockForm({
                      ...stockForm,
                      purchasePrice: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Selling price per unit (₹) *
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={stockForm.sellingPrice}
                  onChange={(event) =>
                    setStockForm({
                      ...stockForm,
                      sellingPrice: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Supplier
                <input
                  value={stockForm.supplier}
                  onChange={(event) =>
                    setStockForm({
                      ...stockForm,
                      supplier: event.target.value,
                    })
                  }
                />
              </label>

              <label>
                Received date
                <input
                  type="date"
                  max={todayString}
                  value={stockForm.receivedDate}
                  onChange={(event) =>
                    setStockForm({
                      ...stockForm,
                      receivedDate: event.target.value,
                    })
                  }
                />
              </label>

              <div className="inventory-full">
                <button
                  className="inventory-submit"
                  type="submit"
                  disabled={savingStock}
                >
                  {savingStock
                    ? "Receiving..."
                    : "Receive stock batch"}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </main>
  );
}

export default PharmacyInventory;
