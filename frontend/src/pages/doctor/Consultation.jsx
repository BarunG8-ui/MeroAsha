
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./Consultation.css";

const API_BASE_URL = "http://localhost:5001/api";

const emptyForm = {
  symptoms: "",
  diagnosis: "",
  clinicalNotes: "",
  treatmentPlan: "",
  bloodPressure: "",
  temperature: "",
  heartRate: "",
  respiratoryRate: "",
  oxygenSaturation: "",
  weight: "",
  height: "",
};

const Consultation = () => {
  const { appointmentId } = useParams();
  const navigate = useNavigate();

  const [consultationId, setConsultationId] = useState("");
  const [consultationStatus, setConsultationStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [formData, setFormData] = useState(emptyForm);

  const getToken = () =>
    localStorage.getItem("meroasha_token") ||
    localStorage.getItem("token");

  const getHeaders = () => {
    const token = getToken();

    if (!token) {
      throw new Error(
        "Authentication token is missing. Please log in again."
      );
    }

    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  };

  const readResponse = async (response) => {
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.message ||
          result.error ||
          `Request failed (${response.status})`
      );
    }

    return result;
  };

  const toNumberOrEmpty = (value) =>
    value === null || value === undefined ? "" : value;

  const applyConsultation = (consultation) => {
    setConsultationId(consultation?._id || "");
    setConsultationStatus(consultation?.status || "IN_PROGRESS");

    const vitals =
      consultation?.vitalSigns || consultation?.vitals || {};

    setFormData({
      symptoms: consultation?.symptoms || "",
      diagnosis: consultation?.diagnosis || "",
      clinicalNotes: consultation?.clinicalNotes || "",
      treatmentPlan: consultation?.treatmentPlan || "",
      bloodPressure: vitals.bloodPressure || "",
      temperature: toNumberOrEmpty(vitals.temperature),
      heartRate: toNumberOrEmpty(vitals.heartRate),
      respiratoryRate: toNumberOrEmpty(vitals.respiratoryRate),
      oxygenSaturation: toNumberOrEmpty(vitals.oxygenSaturation),
      weight: toNumberOrEmpty(vitals.weight),
      height: toNumberOrEmpty(vitals.height),
    });
  };

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setError("");
    setMessage("");
  };

  const loadConsultation = useCallback(async () => {
    if (!appointmentId) {
      setError("Appointment ID is missing.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      setMessage("");

      const response = await fetch(
        `${API_BASE_URL}/consultations/by-appointment/${encodeURIComponent(
          appointmentId
        )}`,
        {
          headers: getHeaders(),
        }
      );

      if (response.status === 404) {
        const result = await response.json().catch(() => ({}));

        // An appointment that exists but has no consultation yet
        // is a valid state. An unknown appointment is not.
        if (
          /appointment not found/i.test(result.message || "")
        ) {
          throw new Error(result.message);
        }

        setConsultationId("");
        setConsultationStatus("");
        setFormData({ ...emptyForm });
        return;
      }

      const result = await readResponse(response);
      const consultation =
        result.consultation || result.data || result;

      if (!consultation?._id) {
        throw new Error(
          "The consultation response did not contain a consultation ID."
        );
      }

      applyConsultation(consultation);
    } catch (err) {
      setError(err.message || "Unable to load consultation.");
    } finally {
      setLoading(false);
    }
  }, [appointmentId]);

  useEffect(() => {
    loadConsultation();
  }, [loadConsultation]);

  const makePayload = () => ({
    appointmentId,
    symptoms: formData.symptoms,
    diagnosis: formData.diagnosis,
    clinicalNotes: formData.clinicalNotes,
    treatmentPlan: formData.treatmentPlan,
    vitals: {
      bloodPressure: formData.bloodPressure,
      temperature: formData.temperature,
      heartRate: formData.heartRate,
      respiratoryRate: formData.respiratoryRate,
      oxygenSaturation: formData.oxygenSaturation,
      weight: formData.weight,
      height: formData.height,
    },
  });

  const handleSave = async (event) => {
    event.preventDefault();

    if (consultationStatus === "COMPLETED") {
      setError("This consultation has already been completed.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const response = consultationId
        ? await fetch(
            `${API_BASE_URL}/consultations/${consultationId}`,
            {
              method: "PATCH",
              headers: getHeaders(),
              body: JSON.stringify(makePayload()),
            }
          )
        : await fetch(`${API_BASE_URL}/consultations`, {
            method: "POST",
            headers: getHeaders(),
            body: JSON.stringify(makePayload()),
          });

      const result = await readResponse(response);
      const consultation =
        result.consultation || result.data || result;

      if (consultation?._id) {
        applyConsultation(consultation);
      }

      setMessage(
        result.message || "Consultation saved successfully."
      );
    } catch (err) {
      console.error("Save consultation error:", err);
      setError(err.message || "Unable to save consultation.");
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async () => {
    if (!consultationId) {
      setError("Save the consultation before completing it.");
      return;
    }

    if (
      !window.confirm(
        "Are you sure you want to complete this consultation?"
      )
    ) {
      return;
    }

    try {
      setCompleting(true);
      setError("");
      setMessage("");

      const response = await fetch(
        `${API_BASE_URL}/consultations/${consultationId}/complete`,
        {
          method: "PATCH",
          headers: getHeaders(),
        }
      );

      const result = await readResponse(response);
      const consultation =
        result.consultation || result.data;

      if (consultation?._id) {
        applyConsultation(consultation);
      } else {
        setConsultationStatus("COMPLETED");
      }

      setMessage(
        result.message || "Consultation completed successfully."
      );
    } catch (err) {
      setError(err.message || "Unable to complete consultation.");
    } finally {
      setCompleting(false);
    }
  };

  if (loading) {
    return (
      <div className="consultation-page">
        <div className="consultation-loading">
          <p>Loading consultation...</p>
        </div>
      </div>
    );
  }

  const isCompleted = consultationStatus === "COMPLETED";

  return (
    <div className="consultation-page">
      <div className="consultation-header">
        <div>
          <p className="page-label">DOCTOR PORTAL</p>
          <h1>Patient Consultation</h1>
          <p className="page-description">
            Record clinical findings, diagnosis, treatment and patient
            vitals.
          </p>
        </div>

        <div className="consultation-status">
          <span className="status-dot" />
          {isCompleted
            ? "Consultation Completed"
            : consultationId
              ? "Consultation In Progress"
              : "Ready to Start"}
        </div>
      </div>

      {error && (
        <div role="alert" className="consultation-alert error">
          {error}
          <button type="button" onClick={loadConsultation}>
            Retry
          </button>
        </div>
      )}

      {message && (
        <div role="status" className="consultation-alert success">
          {message}
        </div>
      )}

      <div className="patient-card">
        <div className="patient-avatar">P</div>

        <div className="patient-info">
          <h2>Patient Consultation</h2>
          <p>Appointment ID: {appointmentId}</p>
        </div>
      </div>

      <form onSubmit={handleSave}>
        <section className="consultation-card">
          <div className="section-header">
            <div>
              <h2>Clinical Information</h2>
              <p>
                Record the patient's current clinical condition.
              </p>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group full-width">
              <label htmlFor="symptoms">Symptoms</label>
              <textarea
                id="symptoms"
                name="symptoms"
                value={formData.symptoms}
                onChange={handleChange}
                placeholder="Describe patient's symptoms..."
                rows={4}
                disabled={isCompleted}
              />
            </div>

            <div className="form-group full-width">
              <label htmlFor="diagnosis">Diagnosis</label>
              <textarea
                id="diagnosis"
                name="diagnosis"
                value={formData.diagnosis}
                onChange={handleChange}
                placeholder="Enter diagnosis..."
                rows={4}
                disabled={isCompleted}
              />
            </div>

            <div className="form-group full-width">
              <label htmlFor="clinicalNotes">Clinical Notes</label>
              <textarea
                id="clinicalNotes"
                name="clinicalNotes"
                value={formData.clinicalNotes}
                onChange={handleChange}
                placeholder="Enter examination findings and clinical observations..."
                rows={5}
                disabled={isCompleted}
              />
            </div>

            <div className="form-group full-width">
              <label htmlFor="treatmentPlan">Treatment Plan</label>
              <textarea
                id="treatmentPlan"
                name="treatmentPlan"
                value={formData.treatmentPlan}
                onChange={handleChange}
                placeholder="Describe recommended treatment and follow-up..."
                rows={4}
                disabled={isCompleted}
              />
            </div>
          </div>
        </section>

        <section className="consultation-card">
          <div className="section-header">
            <div>
              <h2>Patient Vitals</h2>
              <p>Enter the latest patient measurements.</p>
            </div>
          </div>

          <div className="vitals-grid">
            {[
              ["bloodPressure", "Blood Pressure", "120/80 mmHg"],
              ["temperature", "Temperature", "e.g. 37"],
              ["heartRate", "Heart Rate", "e.g. 72"],
              ["respiratoryRate", "Respiratory Rate", "e.g. 16"],
              ["oxygenSaturation", "Oxygen Saturation", "e.g. 98"],
              ["weight", "Weight (kg)", "e.g. 65"],
              ["height", "Height (cm)", "e.g. 170"],
            ].map(([name, label, placeholder]) => (
              <div className="form-group" key={name}>
                <label htmlFor={name}>{label}</label>

                <input
                  id={name}
                  name={name}
                  value={formData[name]}
                  onChange={handleChange}
                  placeholder={placeholder}
                  disabled={isCompleted}
                  inputMode={
                    name === "bloodPressure" ? "text" : "decimal"
                  }
                />
              </div>
            ))}
          </div>
        </section>

        <div className="consultation-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => navigate("/doctor/dashboard")}
          >
            Back to Dashboard
          </button>

          {!isCompleted && (
            <button
              type="submit"
              className="primary-button"
              disabled={saving || completing}
            >
              {saving
                ? "Saving..."
                : consultationId
                  ? "Save Consultation"
                  : "Start & Save Consultation"}
            </button>
          )}

          {consultationId && !isCompleted && (
            <button
              type="button"
              className="complete-button"
              onClick={handleComplete}
              disabled={saving || completing}
            >
              {completing
                ? "Completing..."
                : "Complete Consultation"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

export default Consultation;
