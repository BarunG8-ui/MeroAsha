
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import "./DoctorLabRequestForm.css";

export default function DoctorLabRequestForm() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const [patients, setPatients] = useState([]);
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [patientSearch, setPatientSearch] = useState("");

  const [form, setForm] = useState({
    patientId: "",
    priority: "NORMAL",
    fasting: "No",
    specimens: [],
    otherSpecimen: "",
    clinicalNotes: "",
    drugTherapy: "",
    lastDose: "",
    additionalTests: "",
    instructions: ""
  });

  const [selectedExams, setSelectedExams] = useState([]);

  // =========================================
  // LOGGED-IN DOCTOR INFORMATION
  // =========================================

  const doctor = user?.doctor || null;
  const department = doctor?.department || null;

  // =========================================
  // LOAD PATIENTS AND ACTIVE LAB TESTS
  // =========================================

  useEffect(() => {
    loadFormData();
  }, []);

  async function loadFormData() {
    try {
      setError("");

      const [patientResponse, testResponse] = await Promise.all([
        apiRequest("/patients?limit=100"),
        apiRequest("/lab-tests/active")
      ]);

      setPatients(
        Array.isArray(patientResponse)
          ? patientResponse
          : patientResponse?.data ||
            patientResponse?.patients ||
            []
      );

      setTests(
        Array.isArray(testResponse)
          ? testResponse
          : testResponse?.data ||
            testResponse?.tests ||
            []
      );
    } catch (err) {
      setError(
        err.message || "Unable to load patients and lab tests."
      );
    }
  }

  // =========================================
  // SELECTED PATIENT
  // =========================================

  const selectedPatient = patients.find(
    patient =>
      String(patient._id || patient.id) ===
      String(form.patientId)
  );

  // =========================================
  // PATIENT SEARCH
  // =========================================

  const filteredPatients = patients.filter(patient => {
    const search = patientSearch.toLowerCase().trim();

    const searchableText = [
      patient.name,
      patient.fullName,
      patient.patientId,
      patient.email,
      patient.phone,
      patient.mobile
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(search);
  });

  // =========================================
  // UPDATE FORM FIELDS
  // =========================================

  function updateField(event) {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  }

  // =========================================
  // TOGGLE LABORATORY EXAMINATION
  // =========================================

  function toggleExam(exam) {
    setSelectedExams(previous =>
      previous.includes(exam)
        ? previous.filter(item => item !== exam)
        : [...previous, exam]
    );
  }

  // =========================================
  // TOGGLE SPECIMEN
  // =========================================

  function toggleSpecimen(specimen) {
    setForm(previous => ({
      ...previous,
      specimens: previous.specimens.includes(specimen)
        ? previous.specimens.filter(item => item !== specimen)
        : [...previous.specimens, specimen]
    }));
  }

  // =========================================
  // SUBMIT LABORATORY REQUEST
  // =========================================

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!user || user.role !== "DOCTOR") {
      setError("Only an authenticated doctor can submit a laboratory request.");
      return;
    }

    if (!form.patientId) {
      setError("Please select a patient.");
      return;
    }

    if (!selectedExams.length) {
      setError("Please select at least one examination.");
      return;
    }

    const matchedTests = selectedExams.map(testId =>
      tests.find(
        test => String(test._id || test.id) === String(testId)
      )
    );

    const missingTests = selectedExams.filter(
      (_, index) => !matchedTests[index]
    );

    if (missingTests.length) {
      setError(
        "Some selected examinations are no longer available in the active laboratory catalogue. Please refresh and select again."
      );
      return;
    }

    const clinicalNotes = [
      form.clinicalNotes &&
        `Clinical information: ${form.clinicalNotes}`,

      `Fasting: ${form.fasting}`,

      form.specimens.length &&
        `Specimens: ${form.specimens.join(", ")}`,

      form.otherSpecimen &&
        `Other specimen: ${form.otherSpecimen}`,

      form.drugTherapy &&
        `Drug therapy: ${form.drugTherapy}`,

      form.lastDose &&
        `Last dose: ${form.lastDose}`,

      form.additionalTests &&
        `Additional tests: ${form.additionalTests}`
    ]
      .filter(Boolean)
      .join("\n");

    try {
      setLoading(true);

      await apiRequest("/lab-requests", {
        method: "POST",

        body: JSON.stringify({
          patientId: form.patientId,
          priority: form.priority,
          clinicalNotes,

          tests: matchedTests.map(test => ({
            testId: test._id || test.id,
            instructions: form.instructions
          }))
        })
      });

      navigate("/doctor/lab-requests");

    } catch (err) {
      setError(
        err.message || "Failed to submit laboratory request."
      );
    } finally {
      setLoading(false);
    }
  }

  // =========================================
  // REUSABLE DETAIL FIELD
  // =========================================

  function renderDetail(label, value) {
    if (
      value === undefined ||
      value === null ||
      value === ""
    ) {
      return null;
    }

    return (
      <div className="lab-patient-detail" key={label}>
        <span>{label}</span>
        <strong>{String(value)}</strong>
      </div>
    );
  }

  // =========================================
  // FORMAT DATE
  // =========================================

  function formatDate(value) {
    if (!value) return null;

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return null;
    }

    return date.toLocaleDateString();
  }

  // =========================================
  // PAGE
  // =========================================

  if (authLoading) {
    return (
      <main className="lab-request-page">
        <p className="lab-muted">
          Loading authenticated doctor information...
        </p>
      </main>
    );
  }

  return (
    <main className="lab-request-page">

      {/* PAGE HEADER */}

      <div className="lab-form-heading">
        <div>
          <p className="lab-eyebrow">
            MEROASHA · DOCTOR PORTAL
          </p>

          <h1>Laboratory Test Request Form</h1>

          <p>
            Complete the details to request laboratory investigations.
          </p>
        </div>

        <button
          type="button"
          className="lab-secondary-btn"
          onClick={() => navigate("/doctor/lab-requests")}
        >
          Back to Requests
        </button>
      </div>

      <form
        className="lab-request-form"
        onSubmit={handleSubmit}
      >

        {error && (
          <div className="lab-alert lab-alert-error">
            {error}
          </div>
        )}

        {/* =================================
            1. PRESCRIBING DOCTOR
        ================================= */}

        <section className="lab-form-section">

          <h2>1. Prescribing Doctor & Department</h2>

          <div className="lab-patient-card">

            <div className="lab-patient-card-heading">
              <div>
                <span className="lab-muted">
                  AUTHENTICATED DOCTOR
                </span>

                <h3>
                  {user?.name || "Doctor information unavailable"}
                </h3>

                <p>
                  {user?.email || ""}
                </p>
              </div>

              <span className="lab-patient-selected">
                Read Only
              </span>
            </div>

            <div className="lab-patient-details-grid">

              {renderDetail(
                "Doctor ID",
                doctor?.doctorId
              )}

              {renderDetail(
                "Specialization",
                doctor?.specialization
              )}

              {renderDetail(
                "Qualification",
                doctor?.qualification
              )}

              {renderDetail(
                "Department",
                department?.name
              )}

              {renderDetail(
                "Department Code",
                department?.code
              )}

              {renderDetail(
                "Contact Number",
                user?.phone
              )}

            </div>

            {!doctor && (
              <p className="lab-muted">
                Doctor profile details are not available from
                the authentication response.
              </p>
            )}

            {doctor && !department && (
              <p className="lab-muted">
                Department information is not linked to this
                doctor profile.
              </p>
            )}

          </div>

        </section>

        {/* =================================
            2. PATIENT DETAILS
        ================================= */}

        <section className="lab-form-section">

          <h2>2. Patient Details</h2>

          <label className="lab-field">
            Search Patient

            <input
              type="search"
              value={patientSearch}
              onChange={event =>
                setPatientSearch(event.target.value)
              }
              placeholder="Search by patient name, ID, email or phone..."
            />
          </label>

          <label className="lab-field">
            Select Patient *

            <select
              name="patientId"
              value={form.patientId}
              onChange={event => {
                updateField(event);
                setPatientSearch("");
              }}
              required
            >
              <option value="">
                Select patient
              </option>

              {filteredPatients.map(patient => (
                <option
                  key={patient._id || patient.id}
                  value={patient._id || patient.id}
                >
                  {patient.name ||
                    patient.fullName ||
                    patient.email ||
                    "Unnamed patient"}

                  {patient.patientId
                    ? ` (${patient.patientId})`
                    : ""}
                </option>
              ))}

            </select>
          </label>

          {selectedPatient && (
            <div className="lab-patient-card">

              <div className="lab-patient-card-heading">
                <div>
                  <span className="lab-muted">
                    SELECTED PATIENT
                  </span>

                  <h3>
                    {selectedPatient.name ||
                      selectedPatient.fullName ||
                      "Patient"}
                  </h3>

                  <p>
                    {selectedPatient.patientId
                      ? `Patient ID: ${selectedPatient.patientId}`
                      : "Patient ID not available"}
                  </p>
                </div>

                <span className="lab-patient-selected">
                  Selected
                </span>
              </div>

              <div className="lab-patient-details-grid">

                {renderDetail(
                  "Email",
                  selectedPatient.email
                )}

                {renderDetail(
                  "Phone",
                  selectedPatient.phone ||
                    selectedPatient.mobile
                )}

                {renderDetail(
                  "Gender",
                  selectedPatient.gender
                )}

                {renderDetail(
                  "Age",
                  selectedPatient.age
                )}

                {renderDetail(
                  "Date of Birth",
                  formatDate(selectedPatient.dateOfBirth)
                )}

                {renderDetail(
                  "Blood Group",
                  selectedPatient.bloodGroup
                )}

                {renderDetail(
                  "Allergies",
                  Array.isArray(selectedPatient.allergies)
                    ? selectedPatient.allergies.join(", ")
                    : selectedPatient.allergies
                )}

                {renderDetail(
                  "Address",
                  selectedPatient.address
                )}

              </div>
            </div>
          )}

          {!patients.length && (
            <p className="lab-muted">
              No patient records are available.
            </p>
          )}

        </section>

        {/* =================================
            3. REQUEST DETAILS
        ================================= */}

        <section className="lab-form-section">

          <h2>3. Request Details</h2>

          <div className="lab-form-grid">

            <label className="lab-field">
              Priority

              <select
                name="priority"
                value={form.priority}
                onChange={updateField}
              >
                <option value="NORMAL">Normal</option>
                <option value="URGENT">Urgent</option>
                <option value="STAT">STAT / Emergency</option>
              </select>
            </label>

            <label className="lab-field">
              Fasting Required?

              <select
                name="fasting"
                value={form.fasting}
                onChange={updateField}
              >
                <option>No</option>
                <option>Yes</option>
              </select>
            </label>

          </div>

        </section>

        {/* =================================
            4. SPECIMEN SELECTION
        ================================= */}

        <section className="lab-form-section">

          <h2>4. Specimen Selection</h2>

          <div className="lab-check-grid">

            {[
              "Blood",
              "Urine",
              "Stool",
              "Sputum",
              "Swab",
              "Tissue",
              "CSF"
            ].map(specimen => (
              <label
                className="lab-check"
                key={specimen}
              >
                <input
                  type="checkbox"
                  checked={form.specimens.includes(specimen)}
                  onChange={() => toggleSpecimen(specimen)}
                />

                {specimen}
              </label>
            ))}

          </div>

          <label className="lab-field">
            Other specimen

            <input
              name="otherSpecimen"
              value={form.otherSpecimen}
              onChange={updateField}
              placeholder="Specify other specimen"
            />
          </label>

        </section>

        {/* =================================
            5. CLINICAL INFORMATION
        ================================= */}

        <section className="lab-form-section">

          <h2>5. Clinical Information</h2>

          <label className="lab-field">
            Relevant clinical details

            <textarea
              name="clinicalNotes"
              value={form.clinicalNotes}
              onChange={updateField}
              rows="4"
              placeholder="Symptoms, diagnosis, clinical findings..."
            />
          </label>

          <div className="lab-form-grid">

            <label className="lab-field">
              Current drug therapy

              <input
                name="drugTherapy"
                value={form.drugTherapy}
                onChange={updateField}
              />
            </label>

            <label className="lab-field">
              Last dose

              <input
                name="lastDose"
                value={form.lastDose}
                onChange={updateField}
              />
            </label>

          </div>

        </section>

        {/* =================================
            6. EXAMINATIONS REQUESTED
        ================================= */}

        <section className="lab-form-section">

          <h2>6. Examinations Requested</h2>

          {!tests.length && (
            <p className="lab-muted">
              No active examinations are available in the
              laboratory catalogue.
            </p>
          )}

          {Object.entries(
            tests.reduce((groups, test) => {
              const category = test.category || "OTHER";

              if (!groups[category]) {
                groups[category] = [];
              }

              groups[category].push(test);

              return groups;
            }, {})
          ).map(([category, categoryTests]) => {

            const categoryLabels = {
              BLOOD: "Hematology & Blood Tests",
              URINE: "Urine Investigations",
              BIOCHEMISTRY: "Clinical Biochemistry",
              MICROBIOLOGY: "Microbiology",
              PATHOLOGY: "Pathology",
              IMAGING: "Imaging",
              OTHER: "Other Investigations"
            };

            return (
              <div
                className="lab-exam-group"
                key={category}
              >

                <h3>
                  {categoryLabels[category] || category}
                </h3>

                <div className="lab-check-grid">

                  {categoryTests.map(test => (
                    <label
                      className="lab-check"
                      key={test._id || test.id}
                    >

                      <input
                        type="checkbox"
                        checked={selectedExams.includes(
                          String(test._id || test.id)
                        )}
                        onChange={() =>
                          toggleExam(
                            String(test._id || test.id)
                          )
                        }
                      />

                      <span>
                        {test.name}

                        {test.code && (
                          <small> ({test.code})</small>
                        )}

                        {test.preparationRequired && (
                          <small>
                            {" "}— {test.preparationRequired}
                          </small>
                        )}

                      </span>

                    </label>
                  ))}

                </div>

              </div>
            );
          })}

          <p className="lab-muted">
            Only examinations available in the active laboratory
            catalogue can be submitted.
          </p>

          <div className="lab-selected-summary">

            <strong>
              Selected examinations: {selectedExams.length}
            </strong>

            {selectedExams.length > 0 && (
              <ul>
                {selectedExams.map(id => {
                  const test = tests.find(
                    item =>
                      String(item._id || item.id) === id
                  );

                  return (
                    <li key={id}>
                      {test?.name || "Selected examination"}
                    </li>
                  );
                })}
              </ul>
            )}

          </div>

        </section>

        {/* =================================
            7. ADDITIONAL TESTS AND INSTRUCTIONS
        ================================= */}

        <section className="lab-form-section">

          <h2>7. Additional Tests and Instructions</h2>

          <label className="lab-field">
            Additional tests

            <textarea
              name="additionalTests"
              value={form.additionalTests}
              onChange={updateField}
              rows="2"
            />
          </label>

          <label className="lab-field">
            Laboratory instructions

            <textarea
              name="instructions"
              value={form.instructions}
              onChange={updateField}
              rows="3"
            />
          </label>

        </section>

        {/* =================================
            FORM FOOTER
        ================================= */}

        <footer className="lab-form-footer">

          <button
            type="button"
            className="lab-secondary-btn"
            onClick={() => navigate("/doctor/lab-requests")}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="lab-primary-btn"
            disabled={loading || authLoading}
          >
            {loading
              ? "Submitting..."
              : "Submit Laboratory Request"}
          </button>

        </footer>

      </form>
    </main>
  );
}
