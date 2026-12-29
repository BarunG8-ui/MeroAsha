import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import "./AdminLabTests.css";

const CATEGORIES = [
  "BLOOD", "URINE", "IMAGING", "BIOCHEMISTRY",
  "MICROBIOLOGY", "PATHOLOGY", "OTHER"
];

const emptyForm = {
  name: "",
  code: "",
  category: "BLOOD",
  description: "",
  sampleType: "",
  preparationRequired: "",
  price: "",
  turnaroundTime: "",
  parameters: []
};

export default function AdminLabTests() {
  const [tests, setTests] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [active, setActive] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadTests = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ page: "1", limit: "100" });
      if (search.trim()) params.set("search", search.trim());
      if (category) params.set("category", category);
      if (active !== "") params.set("active", active);

      const response = await apiRequest(`/lab-tests?${params.toString()}`);
      setTests(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      setError(err.message || "Unable to load laboratory tests.");
    } finally {
      setLoading(false);
    }
  }, [search, category, active]);

  useEffect(() => {
    loadTests();
  }, [loadTests]);

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const resetForm = () => {
    setForm({ ...emptyForm, parameters: [] });
    setEditingId(null);
  };

  const addParameter = () => {
    setForm((previous) => ({
      ...previous,
      parameters: [
        ...previous.parameters,
        {
          key: "",
          name: "",
          unit: "",
          referenceRange: "",
          normalMin: "",
          normalMax: "",
          required: true
        }
      ]
    }));
  };

  const updateParameter = (index, field, value) => {
    setForm((previous) => ({
      ...previous,
      parameters: previous.parameters.map((parameter, i) =>
        i === index ? { ...parameter, [field]: value } : parameter
      )
    }));
  };

  const removeParameter = (index) => {
    setForm((previous) => ({
      ...previous,
      parameters: previous.parameters.filter((_, i) => i !== index)
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const parameterKeys = form.parameters.map((p) => p.key.trim().toLowerCase());

    if (parameterKeys.some((key) => !key)) {
      setError("Every measurement must have a parameter key.");
      setSaving(false);
      return;
    }

    if (new Set(parameterKeys).size !== parameterKeys.length) {
      setError("Parameter keys must be unique.");
      setSaving(false);
      return;
    }

    if (form.parameters.some((p) => !p.name.trim())) {
      setError("Every measurement must have a parameter name.");
      setSaving(false);
      return;
    }

    const payload = {
      ...form,
      price: Number(form.price),
      parameters: form.parameters.map((parameter) => ({
        ...parameter,
        key: parameter.key.trim().toLowerCase(),
        name: parameter.name.trim(),
        unit: parameter.unit.trim(),
        referenceRange: parameter.referenceRange.trim(),
        normalMin: parameter.normalMin === "" ? null : Number(parameter.normalMin),
        normalMax: parameter.normalMax === "" ? null : Number(parameter.normalMax)
      }))
    };

    try {
      if (editingId) {
        await apiRequest(`/lab-tests/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
        setMessage("Laboratory test updated successfully.");
      } else {
        await apiRequest("/lab-tests", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        setMessage("Laboratory test added successfully.");
      }

      resetForm();
      await loadTests();
    } catch (err) {
      setError(err.message || "Unable to save laboratory test.");
    } finally {
      setSaving(false);
    }
  };

  const editTest = (test) => {
    setEditingId(test._id);
    setForm({
      name: test.name || "",
      code: test.code || "",
      category: test.category || "OTHER",
      description: test.description || "",
      sampleType: test.sampleType || "",
      preparationRequired: test.preparationRequired || "",
      price: String(test.price ?? ""),
      turnaroundTime: test.turnaroundTime || "",
      parameters: (test.parameters || []).map((parameter) => ({
        key: parameter.key || "",
        name: parameter.name || "",
        unit: parameter.unit || "",
        referenceRange: parameter.referenceRange || "",
        normalMin: parameter.normalMin ?? "",
        normalMax: parameter.normalMax ?? "",
        required: parameter.required !== false
      }))
    });
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleStatus = async (test) => {
    setError("");
    setMessage("");

    try {
      if (test.active) {
        await apiRequest(`/lab-tests/${test._id}/deactivate`, {
          method: "PATCH"
        });
        setMessage("Laboratory test deactivated.");
      } else {
        await apiRequest(`/lab-tests/${test._id}`, {
          method: "PATCH",
          body: JSON.stringify({ active: true })
        });
        setMessage("Laboratory test activated.");
      }
      await loadTests();
    } catch (err) {
      setError(err.message || "Unable to change test status.");
    }
  };

  const activeCount = tests.filter((test) => test.active).length;
  const inactiveCount = tests.length - activeCount;

  return (
    <main className="admin-lab-page">
      <header className="admin-lab-header">
        <div>
          <p className="admin-lab-eyebrow">ADMINISTRATION / LABORATORY</p>
          <h1>Laboratory Test Catalogue</h1>
          <p>Manage diagnostic tests, categories, pricing and availability.</p>
        </div>
        <button className="lab-refresh-btn" onClick={loadTests}>
          ↻ Refresh
        </button>
      </header>

      <section className="lab-summary-grid">
        <article className="lab-summary-card">
          <span>Total tests</span>
          <strong>{tests.length}</strong>
        </article>
        <article className="lab-summary-card">
          <span>Active tests</span>
          <strong>{activeCount}</strong>
        </article>
        <article className="lab-summary-card">
          <span>Inactive tests</span>
          <strong>{inactiveCount}</strong>
        </article>
      </section>

      {error && <div className="lab-alert lab-error">{error}</div>}
      {message && <div className="lab-alert lab-success">{message}</div>}

      <section className="lab-panel">
        <div className="lab-panel-heading">
          <div>
            <h2>{editingId ? "Edit Laboratory Test" : "Add New Laboratory Test"}</h2>
            <p>Enter the test details below.</p>
          </div>
          {editingId && (
            <button type="button" className="lab-cancel-btn" onClick={resetForm}>
              Cancel editing
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="lab-form">
          <label>
            Test name *
            <input name="name" value={form.name} onChange={updateField}
              placeholder="Complete Blood Count" required />
          </label>

          <label>
            Test code *
            <input name="code" value={form.code} onChange={updateField}
              placeholder="CBC001" required />
          </label>

          <label>
            Category *
            <select name="category" value={form.category} onChange={updateField} required>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>

          <label>
            Price *
            <input name="price" type="number" min="0" step="0.01"
              value={form.price} onChange={updateField} placeholder="500" required />
          </label>

          <label>
            Sample type
            <input name="sampleType" value={form.sampleType} onChange={updateField}
              placeholder="Blood" />
          </label>

          <label>
            Turnaround time
            <input name="turnaroundTime" value={form.turnaroundTime}
              onChange={updateField} placeholder="24 hours" />
          </label>

          <label className="lab-full-field">
            Preparation required
            <input name="preparationRequired" value={form.preparationRequired}
              onChange={updateField} placeholder="Fasting for 8 hours, if applicable" />
          </label>

          <label className="lab-full-field">
            Description
            <textarea name="description" rows="3" value={form.description}
              onChange={updateField} placeholder="Describe this diagnostic test." />
          </label>

          <div className="lab-full-field lab-parameters">
            <div className="lab-parameters-heading">
              <div>
                <h3>Test measurements / Parameters</h3>
                <p>Add each individual measurement this test requires. Reference ranges must be configured by the hospital laboratory.</p>
              </div>
              <button type="button" onClick={addParameter}>
                + Add Measurement
              </button>
            </div>

            {form.parameters.length === 0 && (
              <p className="lab-parameters-empty">
                No individual measurements configured. You can add them for tests such as CBC, LFT or KFT.
              </p>
            )}

            {form.parameters.map((parameter, index) => (
              <div className="lab-parameter-card" key={index}>
                <div className="lab-parameter-card-heading">
                  <strong>Measurement {index + 1}</strong>
                  <button
                    type="button"
                    className="lab-parameter-remove"
                    onClick={() => removeParameter(index)}
                  >
                    Remove
                  </button>
                </div>

                <div className="lab-parameter-grid">
                  <label>
                    Parameter key *
                    <input
                      value={parameter.key}
                      onChange={(e) => updateParameter(index, "key", e.target.value)}
                      placeholder="haemoglobin"
                      required
                    />
                  </label>

                  <label>
                    Parameter name *
                    <input
                      value={parameter.name}
                      onChange={(e) => updateParameter(index, "name", e.target.value)}
                      placeholder="Haemoglobin"
                      required
                    />
                  </label>

                  <label>
                    Unit
                    <input
                      value={parameter.unit}
                      onChange={(e) => updateParameter(index, "unit", e.target.value)}
                      placeholder="g/dL"
                    />
                  </label>

                  <label>
                    Reference range (display)
                    <input
                      value={parameter.referenceRange}
                      onChange={(e) => updateParameter(index, "referenceRange", e.target.value)}
                      placeholder="Configured lab range"
                    />
                  </label>

                  <label>
                    Minimum value
                    <input
                      type="number"
                      step="any"
                      value={parameter.normalMin}
                      onChange={(e) => updateParameter(index, "normalMin", e.target.value)}
                      placeholder="Optional"
                    />
                  </label>

                  <label>
                    Maximum value
                    <input
                      type="number"
                      step="any"
                      value={parameter.normalMax}
                      onChange={(e) => updateParameter(index, "normalMax", e.target.value)}
                      placeholder="Optional"
                    />
                  </label>

                  <label className="lab-parameter-required">
                    <input
                      type="checkbox"
                      checked={parameter.required}
                      onChange={(e) => updateParameter(index, "required", e.target.checked)}
                    />
                    Required measurement
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="lab-form-actions lab-full-field">
            <button type="submit" disabled={saving}>
              {saving ? "Saving..." : editingId ? "Update Test" : "Add Test"}
            </button>
            <button type="button" className="lab-cancel-btn" onClick={resetForm}>
              Clear
            </button>
          </div>
        </form>
      </section>

      <section className="lab-panel">
        <div className="lab-panel-heading">
          <div>
            <h2>All Laboratory Tests</h2>
            <p>Search and manage the hospital's test catalogue.</p>
          </div>
        </div>

        <div className="lab-filters">
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search test name or code..." />

          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>

          <select value={active} onChange={(e) => setActive(e.target.value)}>
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>

        {loading ? (
          <p className="lab-empty">Loading laboratory tests...</p>
        ) : tests.length === 0 ? (
          <p className="lab-empty">No laboratory tests found.</p>
        ) : (
          <div className="lab-table-wrap">
            <table className="lab-table">
              <thead>
                <tr>
                  <th>Test</th>
                  <th>Code</th>
                  <th>Category</th>
                  <th>Sample</th>
                  <th>Price</th>
                  <th>Turnaround</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((test) => (
                  <tr key={test._id}>
                    <td>
                      <strong>{test.name}</strong>
                      <small>{test.description}</small>
                    </td>
                    <td>{test.code}</td>
                    <td>{test.category}</td>
                    <td>{test.sampleType || "—"}</td>
                    <td>{Number(test.price).toFixed(2)}</td>
                    <td>{test.turnaroundTime || "—"}</td>
                    <td>
                      <span className={test.active ? "lab-status active" : "lab-status inactive"}>
                        {test.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <div className="lab-row-actions">
                        <button type="button" onClick={() => editTest(test)}>Edit</button>
                        <button type="button"
                          className={test.active ? "lab-deactivate" : "lab-activate"}
                          onClick={() => toggleStatus(test)}>
                          {test.active ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
