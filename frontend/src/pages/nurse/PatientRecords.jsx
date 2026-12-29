
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import "./PatientRecords.css";

const formatDate = (value) => {
  if (!value) return "Not recorded";

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : date.toLocaleString();
};

const formatLabel = (key) =>
  String(key)
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]/g, " ")
    .replace(/^./, (char) => char.toUpperCase())
    .trim();

const displayValue = (value) => {
  if (value === null || value === undefined || value === "") {
    return "Not recorded";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return "None recorded";

    const isMedicationList = value.every(
      (item) =>
        item &&
        typeof item === "object" &&
        !Array.isArray(item) &&
        ("name" in item || "dosage" in item || "frequency" in item)
    );

    if (isMedicationList) {
      return value
        .map((medication, index) => {
          const details = [
            medication.name,
            medication.dosage,
            medication.frequency,
          ].filter(
            (item) => item !== null && item !== undefined && item !== ""
          );

          const startedAt = medication.startedAt
            ? `Started: ${formatDate(medication.startedAt)}`
            : "";

          const description = [...details, startedAt]
            .filter(Boolean)
            .join(" — ");

          return `${index + 1}. ${
            description || "Medication details not recorded"
          }`;
        })
        .join("\n");
    }

    return value.map((item) => displayValue(item)).join(", ");
  }

  if (typeof value === "object") {
    const entries = Object.entries(value).filter(
      ([key, item]) =>
        !["_id", "__v", "createdAt", "updatedAt"].includes(key) &&
        item !== null &&
        item !== undefined &&
        item !== ""
    );

    if (entries.length === 0) return "Not recorded";

    return entries
      .map(([key, item]) => `${formatLabel(key)}: ${displayValue(item)}`)
      .join(" | ");
  }

  return String(value);
};

function InfoCard({ label, value }) {
  return (
    <div className="nurse-record-info-card">
      <span>{label}</span>
      <p>{displayValue(value)}</p>
    </div>
  );
}

function RecordSection({ title, children }) {
  return (
    <section className="nurse-record-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export default function PatientRecords() {
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [recordData, setRecordData] = useState(null);
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [error, setError] = useState("");

  const loadPatients = useCallback(async () => {
    try {
      setLoadingPatients(true);
      setError("");

      const response = await apiRequest("/nurses/patients");
      setPatients(response.patients || []);
    } catch (err) {
      setError(err.message || "Unable to load patients.");
    } finally {
      setLoadingPatients(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const filteredPatients = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return patients;

    return patients.filter((patient) =>
      [patient.name, patient.patientId, patient.email, patient.phone]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    );
  }, [patients, search]);

  const openPatientRecord = async (patient) => {
    try {
      setSelectedPatient(patient);
      setRecordData(null);
      setLoadingRecord(true);
      setError("");

      const response = await apiRequest(
        `/nurses/patients/${patient._id}/medical-records`
      );

      setRecordData(response);
    } catch (err) {
      setError(err.message || "Unable to load this patient's medical record.");
    } finally {
      setLoadingRecord(false);
    }
  };

  const handleRefresh = async () => {
    const currentPatient = selectedPatient;
    await loadPatients();

    if (currentPatient) {
      await openPatientRecord(currentPatient);
    }
  };

  const patientDetails = recordData?.patient || selectedPatient;
  const medicalRecord = recordData?.medicalRecord;
  const consultations = recordData?.consultations || [];

  return (
    <div className="nurse-patient-records">
      <div className="nurse-records-header">
        <div>
          <h1>Patient Medical Records</h1>
          <p>View patient records within your assigned department.</p>
        </div>

        <button
          type="button"
          className="nurse-record-refresh"
          onClick={handleRefresh}
          disabled={loadingPatients || loadingRecord}
        >
          {loadingPatients || loadingRecord ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div className="nurse-record-error" role="alert">
          {error}
        </div>
      )}

      <div className="nurse-records-layout">
        <aside className="nurse-patient-directory">
          <div className="nurse-directory-heading">
            <h2>Department Patients</h2>
            <span>{patients.length}</span>
          </div>

          <input
            type="search"
            placeholder="Search name, ID, email..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="nurse-patient-search"
          />

          {loadingPatients ? (
            <p className="nurse-record-message">Loading patients...</p>
          ) : filteredPatients.length === 0 ? (
            <p className="nurse-record-message">
              No patients found in your department.
            </p>
          ) : (
            <div className="nurse-patient-list">
              {filteredPatients.map((patient) => (
                <button
                  type="button"
                  key={patient._id}
                  className={`nurse-patient-item ${
                    selectedPatient?._id === patient._id ? "active" : ""
                  }`}
                  onClick={() => openPatientRecord(patient)}
                >
                  <strong>{patient.name || "Unnamed patient"}</strong>
                  <span>{patient.patientId || "Patient ID unavailable"}</span>
                  <small>
                    {patient.email || patient.phone || "No contact details"}
                  </small>
                </button>
              ))}
            </div>
          )}
        </aside>

        <main className="nurse-record-details">
          {!selectedPatient ? (
            <div className="nurse-record-empty">
              <h2>Select a patient</h2>
              <p>
                Choose a patient from the department list to view their
                available medical information.
              </p>
            </div>
          ) : loadingRecord ? (
            <div className="nurse-record-empty">
              <p>Loading medical records...</p>
            </div>
          ) : recordData ? (
            <>
              <div className="nurse-record-patient-heading">
                <div>
                  <h2>{patientDetails?.name || "Patient Details"}</h2>
                  <p>
                    Patient ID: {patientDetails?.patientId || "Not recorded"}
                  </p>
                </div>
                <span className="nurse-readonly-label">Read only</span>
              </div>

              <RecordSection title="Patient Information">
                <div className="nurse-record-grid">
                  <InfoCard label="Email" value={patientDetails?.email} />
                  <InfoCard label="Phone" value={patientDetails?.phone} />
                  <InfoCard label="Blood Group" value={patientDetails?.bloodGroup} />
                </div>
              </RecordSection>

              <RecordSection title="Health Information">
                <div className="nurse-record-grid">
                  <InfoCard label="Allergies" value={patientDetails?.allergies} />
                  <InfoCard
                    label="Chronic Conditions"
                    value={patientDetails?.chronicConditions}
                  />
                  <InfoCard
                    label="Current Medications"
                    value={patientDetails?.currentMedications}
                  />
                  <InfoCard
                    label="Medical Notes"
                    value={patientDetails?.medicalNotes}
                  />
                </div>
              </RecordSection>

              <RecordSection title="Medical Record">
                {!medicalRecord ? (
                  <p className="nurse-record-message">
                    No separate medical record is available.
                  </p>
                ) : (
                  <div className="nurse-record-grid">
                    {Object.entries(medicalRecord)
                      .filter(
                        ([key]) =>
                          !["_id", "patientId", "__v", "createdAt", "updatedAt"].includes(
                            key
                          )
                      )
                      .map(([key, value]) => (
                        <InfoCard
                          key={key}
                          label={formatLabel(key)}
                          value={value}
                        />
                      ))}
                  </div>
                )}
              </RecordSection>

              <RecordSection title="Consultation History">
                {consultations.length === 0 ? (
                  <p className="nurse-record-message">
                    No consultations are available for this department.
                  </p>
                ) : (
                  <div className="nurse-consultation-list">
                    {consultations.map((consultation, index) => (
                      <article
                        className="nurse-consultation-card"
                        key={consultation._id || index}
                      >
                        <div className="nurse-consultation-heading">
                          <strong>
                            Consultation {consultations.length - index}
                          </strong>
                          <span>
                            {formatDate(
                              consultation.consultationDate ||
                                consultation.createdAt
                            )}
                          </span>
                        </div>

                        {Object.entries(consultation)
                          .filter(
                            ([key, value]) =>
                              ![
                                "_id",
                                "patientId",
                                "doctorId",
                                "departmentId",
                                "__v",
                                "createdAt",
                                "updatedAt",
                              ].includes(key) &&
                              value !== null &&
                              value !== undefined &&
                              value !== ""
                          )
                          .map(([key, value]) => (
                            <div className="nurse-consultation-field" key={key}>
                              <strong>{formatLabel(key)}</strong>
                              <p>{displayValue(value)}</p>
                            </div>
                          ))}
                      </article>
                    ))}
                  </div>
                )}
              </RecordSection>
            </>
          ) : (
            <div className="nurse-record-empty">
              <h2>Record unavailable</h2>
              <p>
                We could not retrieve this patient's medical information.
              </p>
            </div>
          )}
        </main>
      </div>

      <p className="nurse-records-security-note">
        Access is restricted to patients with an active appointment or queue
        in your assigned department. Medical records are view-only for Nurses.
      </p>
    </div>
  );
}
