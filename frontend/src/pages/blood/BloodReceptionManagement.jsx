import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getBloodSupplies,
  receiveBloodSupply,
} from "../../services/api";
import "./BloodReceptionManagement.css";

const getArray = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.supplies)) return response.data.supplies;
  if (Array.isArray(response?.supplies)) return response.supplies;
  return [];
};

const emptyUnit = () => ({
  unitNumber: "",
  collectionDate: "",
  expiryDate: "",
  volume: "",
  labelVerified: false,
  sourceDocumentsVerified: false,
  screeningReportReference: "",
  remarks: "",
});

function BloodReceptionManagement() {
  const [supplies, setSupplies] = useState([]);
  const [selectedSupplyId, setSelectedSupplyId] = useState("");
  const [items, setItems] = useState([]);
  const [transportTemperature, setTransportTemperature] = useState("");
  const [temperatureUnit, setTemperatureUnit] = useState("CELSIUS");
  const [temperatureCondition, setTemperatureCondition] =
    useState("NOT_RECORDED");
  const [sealCondition, setSealCondition] = useState("NOT_VERIFIED");
  const [documentsVerified, setDocumentsVerified] = useState(false);
  const [documentReference, setDocumentReference] = useState("");
  const [remarks, setRemarks] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadSupplies = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getBloodSupplies({ limit: 100 });
      const eligible = getArray(response).filter((supply) =>
        ["DISPATCHED", "PARTIALLY_RECEIVED"].includes(supply.status)
      );

      setSupplies(eligible);
    } catch (err) {
      setError(err.message || "Unable to load dispatched supplies.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSupplies();
  }, [loadSupplies]);

  const selectedSupply = useMemo(
    () => supplies.find((supply) => supply._id === selectedSupplyId),
    [supplies, selectedSupplyId]
  );

  const handleSupplyChange = (supplyId) => {
    setSelectedSupplyId(supplyId);
    setError("");
    setSuccess("");

    const supply = supplies.find((entry) => entry._id === supplyId);

    setItems(
      (supply?.items || []).map((item) => ({
        supplyItemId: item._id,
        bloodGroup: item.bloodGroup,
        componentType: item.componentType,
        unitsDispatched: Number(item.unitsDispatched || 0),
        unitsAlreadyReceived: Number(item.unitsReceived || 0),
        unitsReceived: 0,
        unitsRejected: 0,
        units: [],
      }))
    );
  };

  const updateItem = (index, field, value) => {
    setItems((current) =>
      current.map((item, itemIndex) => {
        if (itemIndex !== index) return item;

        const updated = { ...item, [field]: value };

        if (field === "unitsReceived") {
          const count = Math.max(0, Number(value) || 0);
          updated.units = Array.from(
            { length: count },
            (_, unitIndex) => item.units[unitIndex] || emptyUnit()
          );
        }

        return updated;
      })
    );
  };

  const updateUnit = (itemIndex, unitIndex, field, value) => {
    setItems((current) =>
      current.map((item, index) =>
        index === itemIndex
          ? {
              ...item,
              units: item.units.map((unit, position) =>
                position === unitIndex
                  ? { ...unit, [field]: value }
                  : unit
              ),
            }
          : item
      )
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!selectedSupply) {
      setError("Please select a dispatched supply order.");
      return;
    }

    if (items.length === 0) {
      setError("The selected supply has no items.");
      return;
    }

    for (const item of items) {
      const received = Number(item.unitsReceived);
      const rejected = Number(item.unitsRejected);

      if (
        !Number.isSafeInteger(received) ||
        received < 0 ||
        !Number.isSafeInteger(rejected) ||
        rejected < 0
      ) {
        setError("Received and rejected quantities must be whole numbers.");
        return;
      }

      if (received + rejected === 0) {
        setError(
          `Record at least one received or rejected unit for ${item.bloodGroup} ${item.componentType}.`
        );
        return;
      }

      if (item.units.length !== received) {
        setError("Please provide details for every received blood unit.");
        return;
      }

      for (const unit of item.units) {
        if (
          !unit.unitNumber.trim() ||
          !unit.collectionDate ||
          !unit.expiryDate
        ) {
          setError(
            `Complete the unit number, collection date and expiry date for ${item.bloodGroup} ${item.componentType}.`
          );
          return;
        }
      }
    }

    try {
      setSaving(true);

      const payload = {
        items: items.map((item) => ({
          supplyItemId: item.supplyItemId,
          unitsReceived: Number(item.unitsReceived),
          unitsRejected: Number(item.unitsRejected),
          units: item.units.map((unit) => ({
            unitNumber: unit.unitNumber.trim(),
            collectionDate: unit.collectionDate,
            expiryDate: unit.expiryDate,
            ...(unit.volume !== ""
              ? { volume: Number(unit.volume) }
              : {}),
            labelVerified: unit.labelVerified,
            sourceDocumentsVerified: unit.sourceDocumentsVerified,
            screeningReportReference:
              unit.screeningReportReference.trim(),
            remarks: unit.remarks.trim(),
          })),
        })),
        ...(transportTemperature !== ""
          ? { transportTemperature: Number(transportTemperature) }
          : {}),
        temperatureUnit,
        temperatureCondition,
        sealCondition,
        documentsVerified,
        documentReference: documentReference.trim(),
        remarks: remarks.trim(),
      };

      const response = await receiveBloodSupply(
        selectedSupply._id,
        payload
      );

      setSuccess(
        response.message ||
          "Blood supply reception recorded successfully. Units are quarantined."
      );

      setSelectedSupplyId("");
      setItems([]);
      setTransportTemperature("");
      setTemperatureUnit("CELSIUS");
      setTemperatureCondition("NOT_RECORDED");
      setSealCondition("NOT_VERIFIED");
      setDocumentsVerified(false);
      setDocumentReference("");
      setRemarks("");

      await loadSupplies();
    } catch (err) {
      setError(err.message || "Unable to record blood reception.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="blood-reception-page">Loading dispatched supplies...</div>;
  }

  return (
    <div className="blood-reception-page">
      <div className="blood-reception-header">
        <div>
          <h1>Blood Reception Management</h1>
          <p>Record incoming blood units and inspect delivery conditions.</p>
        </div>
        <button
          type="button"
          className="br-refresh-button"
          onClick={loadSupplies}
        >
          Refresh Orders
        </button>
      </div>

      {error && <div className="br-alert br-error">{error}</div>}
      {success && <div className="br-alert br-success">{success}</div>}

      <form className="br-form" onSubmit={handleSubmit}>
        <section className="br-section">
          <h2>1. Select dispatched supply</h2>

          <label htmlFor="br-supply">Supply order</label>
          <select
            id="br-supply"
            value={selectedSupplyId}
            onChange={(event) => handleSupplyChange(event.target.value)}
          >
            <option value="">Select a supply order</option>
            {supplies.map((supply) => (
              <option key={supply._id} value={supply._id}>
                {supply.supplyId} — {supply.status}
              </option>
            ))}
          </select>

          {supplies.length === 0 && (
            <p className="br-muted">
              No dispatched or partially received supply orders are available.
            </p>
          )}

          {selectedSupply && (
            <div className="br-supply-summary">
              <p>
                <strong>Supplier reference:</strong>{" "}
                {selectedSupply.supplierReference || "—"}
              </p>
              <p>
                <strong>Transport reference:</strong>{" "}
                {selectedSupply.transportReference || "—"}
              </p>
              <p>
                <strong>Status:</strong> {selectedSupply.status}
              </p>
            </div>
          )}
        </section>

        {selectedSupply && (
          <>
            <section className="br-section">
              <h2>2. Record received items</h2>

              {items.map((item, itemIndex) => (
                <div className="br-item-card" key={item.supplyItemId}>
                  <h3>
                    {item.bloodGroup} — {item.componentType}
                  </h3>

                  <p className="br-muted">
                    Dispatched: {item.unitsDispatched} | Previously received:{" "}
                    {item.unitsAlreadyReceived}
                  </p>

                  <div className="br-grid">
                    <div>
                      <label>Units received</label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={item.unitsReceived}
                        onChange={(event) =>
                          updateItem(
                            itemIndex,
                            "unitsReceived",
                            event.target.value
                          )
                        }
                      />
                    </div>

                    <div>
                      <label>Units rejected</label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={item.unitsRejected}
                        onChange={(event) =>
                          updateItem(
                            itemIndex,
                            "unitsRejected",
                            event.target.value
                          )
                        }
                      />
                    </div>
                  </div>

                  {item.units.map((unit, unitIndex) => (
                    <div
                      className="br-unit-card"
                      key={`${item.supplyItemId}-${unitIndex}`}
                    >
                      <h4>Blood unit {unitIndex + 1}</h4>

                      <div className="br-grid">
                        <div>
                          <label>Unit number</label>
                          <input
                            value={unit.unitNumber}
                            onChange={(event) =>
                              updateUnit(
                                itemIndex,
                                unitIndex,
                                "unitNumber",
                                event.target.value
                              )
                            }
                            placeholder="e.g. UNIT-001"
                            required
                          />
                        </div>

                        <div>
                          <label>Volume (mL)</label>
                          <input
                            type="number"
                            min="1"
                            value={unit.volume}
                            onChange={(event) =>
                              updateUnit(
                                itemIndex,
                                unitIndex,
                                "volume",
                                event.target.value
                              )
                            }
                            placeholder="Optional"
                          />
                        </div>

                        <div>
                          <label>Collection date</label>
                          <input
                            type="date"
                            value={unit.collectionDate}
                            onChange={(event) =>
                              updateUnit(
                                itemIndex,
                                unitIndex,
                                "collectionDate",
                                event.target.value
                              )
                            }
                            required
                          />
                        </div>

                        <div>
                          <label>Expiry date</label>
                          <input
                            type="date"
                            value={unit.expiryDate}
                            onChange={(event) =>
                              updateUnit(
                                itemIndex,
                                unitIndex,
                                "expiryDate",
                                event.target.value
                              )
                            }
                            required
                          />
                        </div>

                        <div>
                          <label>Screening report reference</label>
                          <input
                            value={unit.screeningReportReference}
                            onChange={(event) =>
                              updateUnit(
                                itemIndex,
                                unitIndex,
                                "screeningReportReference",
                                event.target.value
                              )
                            }
                            placeholder="Report reference"
                          />
                        </div>
                      </div>

                      <div className="br-checkbox-row">
                        <label>
                          <input
                            type="checkbox"
                            checked={unit.labelVerified}
                            onChange={(event) =>
                              updateUnit(
                                itemIndex,
                                unitIndex,
                                "labelVerified",
                                event.target.checked
                              )
                            }
                          />
                          Label verified
                        </label>

                        <label>
                          <input
                            type="checkbox"
                            checked={unit.sourceDocumentsVerified}
                            onChange={(event) =>
                              updateUnit(
                                itemIndex,
                                unitIndex,
                                "sourceDocumentsVerified",
                                event.target.checked
                              )
                            }
                          />
                          Source documents verified
                        </label>
                      </div>

                      <label>Unit remarks</label>
                      <textarea
                        value={unit.remarks}
                        onChange={(event) =>
                          updateUnit(
                            itemIndex,
                            unitIndex,
                            "remarks",
                            event.target.value
                          )
                        }
                        rows="2"
                      />
                    </div>
                  ))}
                </div>
              ))}
            </section>

            <section className="br-section">
              <h2>3. Transport inspection</h2>

              <div className="br-grid">
                <div>
                  <label>Transport temperature</label>
                  <input
                    type="number"
                    step="0.1"
                    value={transportTemperature}
                    onChange={(event) =>
                      setTransportTemperature(event.target.value)
                    }
                    placeholder="Optional"
                  />
                </div>

                <div>
                  <label>Temperature unit</label>
                  <select
                    value={temperatureUnit}
                    onChange={(event) =>
                      setTemperatureUnit(event.target.value)
                    }
                  >
                    <option value="CELSIUS">Celsius</option>
                    <option value="FAHRENHEIT">Fahrenheit</option>
                  </select>
                </div>

                <div>
                  <label>Temperature condition</label>
                  <select
                    value={temperatureCondition}
                    onChange={(event) =>
                      setTemperatureCondition(event.target.value)
                    }
                  >
                    <option value="NOT_RECORDED">Not recorded</option>
                    <option value="ACCEPTABLE">Acceptable</option>
                    <option value="EXCURSION">Excursion</option>
                  </select>
                </div>

                <div>
                  <label>Seal condition</label>
                  <select
                    value={sealCondition}
                    onChange={(event) => setSealCondition(event.target.value)}
                  >
                    <option value="NOT_VERIFIED">Not verified</option>
                    <option value="INTACT">Intact</option>
                    <option value="DAMAGED">Damaged</option>
                  </select>
                </div>
              </div>
            </section>

            <section className="br-section">
              <h2>4. Documentation</h2>

              <label className="br-checkbox-row">
                <input
                  type="checkbox"
                  checked={documentsVerified}
                  onChange={(event) =>
                    setDocumentsVerified(event.target.checked)
                  }
                />
                Delivery documents verified
              </label>

              <label>Document reference</label>
              <input
                value={documentReference}
                onChange={(event) => setDocumentReference(event.target.value)}
                placeholder="Document or invoice reference"
              />

              <label>Reception remarks</label>
              <textarea
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
                rows="3"
                placeholder="Additional observations"
              />
            </section>

            <div className="br-submit-row">
              <p>
                All received units will enter <strong>QUARANTINED</strong>{" "}
                status pending laboratory verification.
              </p>
              <button type="submit" disabled={saving}>
                {saving ? "Recording reception..." : "Record Blood Reception"}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}

export default BloodReceptionManagement;