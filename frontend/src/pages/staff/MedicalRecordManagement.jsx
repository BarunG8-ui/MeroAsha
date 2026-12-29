
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import "./MedicalRecordManagement.css";

const EMPTY_FORM = {
  allergies: "",
  chronicConditions: "",
  currentMedications: [],
  pastMedicalHistory: "",
  surgicalHistory: "",
  familyHistory: "",
  medicalNotes: "",
  importantInformation: "",
};

const EMPTY_MEDICATION = {
  name: "",
  dosage: "",
  frequency: "",
  startedAt: "",
};

const formatDate = (value) => {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getArrayText = (value) => {
  if (Array.isArray(value)) {
    return value.join(", ");
  }

  if (typeof value === "string") {
    return value;
  }

  return "";
};

const getPatient = (record) => {
  if (!record?.patientId) return null;

  return typeof record.patientId === "object"
    ? record.patientId
    : null;
};

const getPatientUser = (record) => {
  const patient = getPatient(record);

  if (!patient?.userId) return null;

  return typeof patient.userId === "object"
    ? patient.userId
    : null;
};

const getErrorMessage = (error, fallback) =>
  error?.message || fallback;

const getMedicationDate = (value) => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return typeof value === "string" ? value.slice(0, 10) : "";
  }

  return date.toISOString().slice(0, 10);
};

const normalizeMedication = (medicine = {}) => ({
  name: medicine.name || "",
  dosage: medicine.dosage || "",
  frequency: medicine.frequency || "",
  startedAt: getMedicationDate(medicine.startedAt),
});

const recordToForm = (record) => ({
  allergies: getArrayText(record?.allergies),
  chronicConditions: getArrayText(record?.chronicConditions),
  currentMedications: Array.isArray(record?.currentMedications)
    ? record.currentMedications.map(normalizeMedication)
    : [],
  pastMedicalHistory: record?.pastMedicalHistory || "",
  surgicalHistory: record?.surgicalHistory || "",
  familyHistory: record?.familyHistory || "",
  medicalNotes: record?.medicalNotes || "",
  importantInformation: record?.importantInformation || "",
});

const splitCommaSeparated = (value) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

function MedicalRecordManagement() {
  const [records, setRecords] = useState([]);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");

  // ==========================================================
  // LOAD ALL MEDICAL RECORDS
  // GET /api/medical-records
  // ==========================================================

  const loadRecords = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await apiRequest("/medical-records");

      const list = Array.isArray(response?.medicalRecords)
        ? response.medicalRecords
        : Array.isArray(response?.data?.medicalRecords)
          ? response.data.medicalRecords
          : [];

      setRecords(list);

      // Keep the selected record synchronized after reloading.
      setSelectedRecord((previous) => {
        if (!previous?._id) return null;

        return (
          list.find(
            (record) => String(record._id) === String(previous._id)
          ) || null
        );
      });
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to load medical records.")
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  // ==========================================================
  // SEARCH
  // ==========================================================

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return records;

    return records.filter((record) => {
      const patient = getPatient(record);
      const user = getPatientUser(record);

      return [
        patient?.patientId,
        user?.name,
        user?.email,
        user?.phone,
      ].some((value) =>
        String(value || "").toLowerCase().includes(query)
      );
    });
  }, [records, search]);

  // ==========================================================
  // SELECT RECORD
  // ==========================================================

  const selectRecord = (record) => {
    setSelectedRecord(record);
    setForm(recordToForm(record));
    setError("");
    setSuccess("");
  };

  // ==========================================================
  // TEXT INPUT CHANGES
  // ==========================================================

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setError("");
    setSuccess("");
  };

  // ==========================================================
  // MEDICATION EDITING
  // ==========================================================

  const addMedication = () => {
    setForm((previous) => ({
      ...previous,
      currentMedications: [
        ...previous.currentMedications,
        { ...EMPTY_MEDICATION },
      ],
    }));

    setError("");
    setSuccess("");
  };

  const updateMedication = (index, field, value) => {
    setForm((previous) => ({
      ...previous,
      currentMedications: previous.currentMedications.map(
        (medicine, medicineIndex) =>
          medicineIndex === index
            ? { ...medicine, [field]: value }
            : medicine
      ),
    }));

    setError("");
    setSuccess("");
  };

  const removeMedication = (index) => {
    setForm((previous) => ({
      ...previous,
      currentMedications: previous.currentMedications.filter(
        (_, medicineIndex) => medicineIndex !== index
      ),
    }));

    setError("");
    setSuccess("");
  };

  // ==========================================================
  // SAVE MEDICAL RECORD
  // PATCH /api/medical-records/patient/:patientId
  // ==========================================================

  const handleSave = async (event) => {
    event.preventDefault();

    if (!selectedRecord) {
      setError("Select a patient record before saving.");
      return;
    }

    const patient = getPatient(selectedRecord);
    const patientId = patient?._id;

    if (!patientId) {
      setError(
        "The selected record does not contain a valid patient ID."
      );
      return;
    }

    const currentMedications = form.currentMedications
      .filter((medicine) => medicine.name.trim())
      .map((medicine) => ({
        name: medicine.name.trim(),
        dosage: medicine.dosage.trim(),
        frequency: medicine.frequency.trim(),
        startedAt: medicine.startedAt || null,
      }));

    const payload = {
      allergies: splitCommaSeparated(form.allergies),
      chronicConditions: splitCommaSeparated(
        form.chronicConditions
      ),
      currentMedications,
      pastMedicalHistory: form.pastMedicalHistory.trim(),
      surgicalHistory: form.surgicalHistory.trim(),
      familyHistory: form.familyHistory.trim(),
      medicalNotes: form.medicalNotes.trim(),
      importantInformation: form.importantInformation.trim(),
    };

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await apiRequest(
        `/medical-records/patient/${patientId}`,
        {
          method: "PATCH",
          body: JSON.stringify(payload),
        }
      );

      const updatedRecord =
        response?.medicalRecord ||
        response?.data?.medicalRecord;

      if (!updatedRecord?._id) {
        throw new Error(
          response?.message ||
            "The server did not return the updated medical record."
        );
      }

      setRecords((previous) =>
        previous.map((record) =>
          String(record._id) === String(updatedRecord._id)
            ? updatedRecord
            : record
        )
      );

      setSelectedRecord(updatedRecord);
      setForm(recordToForm(updatedRecord));

      setSuccess("Medical record updated successfully.");
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to update medical record.")
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================
  // LOADING
  // ==========================================================

  if (loading) {
    return (
      <div className="staff-medical-page">
        <div className="staff-medical-loading">
          Loading medical records...
        </div>
      </div>
    );
  }

  // ==========================================================
  // PAGE
  // ==========================================================

  return (
    <div className="staff-medical-page">
      <div className="staff-medical-header">
        <div>
          <span className="staff-medical-label">
            CLINICAL RECORDS
          </span>

          <h1>Medical Record Management</h1>

          <p>
            Review and maintain patient clinical information.
          </p>
        </div>

        <div className="record-count">
          {records.length}
          <span>Records</span>
        </div>
      </div>

      {error && (
        <div
          className="staff-medical-message error"
          role="alert"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          className="staff-medical-message success"
          role="status"
        >
          {success}
        </div>
      )}

      <div className="staff-medical-layout">
        {/* PATIENT RECORD LIST */}

        <section className="record-list-panel">
          <div className="panel-heading">
            <div>
              <h2>Patients</h2>
              <span>Select a patient record</span>
            </div>

            <button
              type="button"
              className="secondary-button"
              onClick={loadRecords}
              disabled={saving}
            >
              Refresh
            </button>
          </div>

          <div className="record-search">
            <input
              type="search"
              placeholder="Search patient, ID, email..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search medical records"
            />
          </div>

          <div className="record-list">
            {filteredRecords.length === 0 ? (
              <div className="empty-records">
                {records.length === 0
                  ? "No medical records are available."
                  : "No records match your search."}
              </div>
            ) : (
              filteredRecords.map((record) => {
                const patient = getPatient(record);
                const user = getPatientUser(record);

                const active =
                  String(selectedRecord?._id) ===
                  String(record._id);

                return (
                  <button
                    key={record._id}
                    type="button"
                    className={`record-list-item ${
                      active ? "active" : ""
                    }`}
                    onClick={() => selectRecord(record)}
                    disabled={saving}
                  >
                    <div className="patient-avatar">
                      {(user?.name || "P")
                        .charAt(0)
                        .toUpperCase()}
                    </div>

                    <div className="patient-summary">
                      <strong>{user?.name || "Patient"}</strong>

                      <span>
                        {patient?.patientId || "No patient ID"}
                      </span>

                      <small>
                        Updated {formatDate(record.updatedAt)}
                      </small>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* MEDICAL RECORD EDITOR */}

        <section className="record-editor-panel">
          {!selectedRecord ? (
            <div className="record-empty-state">
              <div className="empty-icon">+</div>

              <h2>Select a patient</h2>

              <p>
                Choose a patient from the list to view and edit
                their medical record.
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleSave}
              className="record-editor"
            >
              {/* PATIENT HEADER */}

              <div className="patient-header">
                <div>
                  <span>Patient</span>

                  <h2>
                    {getPatientUser(selectedRecord)?.name ||
                      "Patient"}
                  </h2>

                  <p>
                    ID: {getPatient(selectedRecord)?.patientId || "-"}
                  </p>
                </div>

                <div className="patient-meta">
                  <span>
                    {getPatient(selectedRecord)?.bloodGroup ||
                      "Blood group N/A"}
                  </span>

                  <span>
                    {getPatient(selectedRecord)?.gender ||
                      "Gender N/A"}
                  </span>
                </div>
              </div>

              {/* ALLERGIES */}

              <div className="editor-section">
                <h3>Allergies</h3>

                <p>Separate multiple allergies with commas.</p>

                <input
                  name="allergies"
                  value={form.allergies}
                  onChange={handleChange}
                  placeholder="Penicillin, Dust, Latex"
                />
              </div>

              {/* CHRONIC CONDITIONS */}

              <div className="editor-section">
                <h3>Chronic Conditions</h3>

                <p>
                  Record clinically relevant long-term conditions.
                </p>

                <input
                  name="chronicConditions"
                  value={form.chronicConditions}
                  onChange={handleChange}
                  placeholder="Diabetes, Hypertension"
                />
              </div>

              {/* CURRENT MEDICATIONS */}

              <div className="editor-section">
                <div className="section-heading-row">
                  <div>
                    <h3>Current Medications</h3>

                    <p>
                      Maintain active medications for the patient.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={addMedication}
                    disabled={saving}
                  >
                    + Add Medicine
                  </button>
                </div>

                {form.currentMedications.length === 0 ? (
                  <div className="no-medications">
                    No current medications.
                  </div>
                ) : (
                  <div className="medication-editor">
                    {form.currentMedications.map(
                      (medicine, index) => (
                        <div
                          className="medication-row"
                          key={`${index}-${medicine.name}`}
                        >
                          <input
                            placeholder="Medicine name"
                            aria-label={`Medicine ${index + 1} name`}
                            value={medicine.name}
                            onChange={(event) =>
                              updateMedication(
                                index,
                                "name",
                                event.target.value
                              )
                            }
                            disabled={saving}
                          />

                          <input
                            placeholder="Dosage"
                            aria-label={`Medicine ${index + 1} dosage`}
                            value={medicine.dosage}
                            onChange={(event) =>
                              updateMedication(
                                index,
                                "dosage",
                                event.target.value
                              )
                            }
                            disabled={saving}
                          />

                          <input
                            placeholder="Frequency"
                            aria-label={`Medicine ${index + 1} frequency`}
                            value={medicine.frequency}
                            onChange={(event) =>
                              updateMedication(
                                index,
                                "frequency",
                                event.target.value
                              )
                            }
                            disabled={saving}
                          />

                          <input
                            type="date"
                            aria-label={`Medicine ${index + 1} start date`}
                            value={medicine.startedAt}
                            onChange={(event) =>
                              updateMedication(
                                index,
                                "startedAt",
                                event.target.value
                              )
                            }
                            disabled={saving}
                          />

                          <button
                            type="button"
                            className="remove-medication"
                            onClick={() => removeMedication(index)}
                            disabled={saving}
                          >
                            Remove
                          </button>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>

              {/* PAST MEDICAL HISTORY */}

              <div className="editor-grid">
                <div className="editor-section">
                  <h3>Past Medical History</h3>

                  <textarea
                    name="pastMedicalHistory"
                    value={form.pastMedicalHistory}
                    onChange={handleChange}
                    rows={5}
                    placeholder="Previous illnesses, admissions..."
                  />
                </div>

                <div className="editor-section">
                  <h3>Surgical History</h3>

                  <textarea
                    name="surgicalHistory"
                    value={form.surgicalHistory}
                    onChange={handleChange}
                    rows={5}
                    placeholder="Previous surgeries..."
                  />
                </div>
              </div>

              {/* FAMILY HISTORY AND MEDICAL NOTES */}

              <div className="editor-grid">
                <div className="editor-section">
                  <h3>Family History</h3>

                  <textarea
                    name="familyHistory"
                    value={form.familyHistory}
                    onChange={handleChange}
                    rows={5}
                    placeholder="Relevant family medical history..."
                  />
                </div>

                <div className="editor-section">
                  <h3>Medical Notes</h3>

                  <textarea
                    name="medicalNotes"
                    value={form.medicalNotes}
                    onChange={handleChange}
                    rows={5}
                    placeholder="Clinical notes..."
                  />
                </div>
              </div>

              {/* IMPORTANT INFORMATION */}

              <div className="editor-section important-editor">
                <h3>Important Information</h3>

                <textarea
                  name="importantInformation"
                  value={form.importantInformation}
                  onChange={handleChange}
                  rows={5}
                  placeholder="Important clinical alerts or information..."
                />
              </div>

              {/* AUDIT INFORMATION */}

              <div className="record-audit">
                <div>
                  <span>Last updated</span>

                  <strong>
                    {formatDate(selectedRecord.updatedAt)}
                  </strong>
                </div>

                <div>
                  <span>Updated by</span>

                  <strong>
                    {selectedRecord.lastUpdatedBy?.name ||
                      selectedRecord.lastUpdatedBy?.fullName ||
                      "Not available"}
                  </strong>
                </div>
              </div>

              {/* SAVE */}

              <div className="editor-actions">
                <button
                  type="submit"
                  className="save-record-button"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : "Save Medical Record"}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

export default MedicalRecordManagement;
