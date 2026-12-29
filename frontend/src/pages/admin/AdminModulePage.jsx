import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import AuditLogs from "./AuditLogs";
import HospitalReports from "../HospitalReports";

const API = "http://localhost:5001/api";

// ============================================================
// ADMIN MODULE CONFIGURATION
// ============================================================

const MODULES = {
  "/admin/doctors": {
    title: "Doctor Management",
    description: "Manage hospital doctors and their information.",
    icon: "♙",
  },
  "/admin/departments": {
    title: "Department Management",
    description: "Manage hospital departments and their assignments.",
    icon: "▤",
  },
  "/admin/reports": {
    title: "Hospital Reports",
    description: "Review hospital operational and management reports.",
    icon: "▥",
  },
  "/admin/audit-logs": {
    title: "Audit Logs",
    description: "Review recorded activities performed in the system.",
    icon: "≡",
  },
};

// ============================================================
// DEPARTMENT FORM
// ============================================================

const EMPTY_FORM = {
  name: "",
  code: "",
  description: "",
  location: "",
  floor: "",
  contactNumber: "",
};

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "11px 12px",
  border: "1px solid #cbd5e1",
  borderRadius: 8,
  fontSize: 14,
};

const buttonStyle = {
  padding: "10px 14px",
  border: 0,
  borderRadius: 8,
  cursor: "pointer",
  fontWeight: 600,
};

// ============================================================
// DEPARTMENT MANAGEMENT
// ============================================================

function DepartmentManagement({ token }) {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  // ----------------------------------------------------------
  // API REQUEST
  // ----------------------------------------------------------

  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.message || `Request failed with status ${response.status}`
      );
    }

    return data;
  }

  // ----------------------------------------------------------
  // LOAD DEPARTMENTS
  // ----------------------------------------------------------

  async function loadDepartments() {
    setLoading(true);
    setError("");

    try {
      const data = await request("/departments");

      const list = Array.isArray(data)
        ? data
        : data.departments || data.data || [];

      setDepartments(list);
    } catch (err) {
      setError(err.message || "Failed to load departments.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (token) {
      loadDepartments();
    } else {
      setLoading(false);
      setError("Please sign in again to access departments.");
    }
  }, [token]);

  // ----------------------------------------------------------
  // CREATE DEPARTMENT
  // ----------------------------------------------------------

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError("");
    setNotice("");
    setShowForm(true);
  }

  // ----------------------------------------------------------
  // EDIT DEPARTMENT
  // ----------------------------------------------------------

  function openEdit(department) {
    setEditingId(department._id);

    setForm({
      name: department.name || "",
      code: department.code || "",
      description: department.description || "",
      location: department.location || "",
      floor: department.floor ?? "",
      contactNumber: department.contactNumber || "",
    });

    setError("");
    setNotice("");
    setShowForm(true);
  }

  // ----------------------------------------------------------
  // HANDLE FORM INPUT
  // ----------------------------------------------------------

  function changeForm(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // ----------------------------------------------------------
  // SAVE DEPARTMENT
  // ----------------------------------------------------------

  async function saveDepartment(event) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        description: form.description.trim(),
        location: form.location.trim(),
        floor: form.floor,
        contactNumber: form.contactNumber.trim(),
      };

      const data = await request(
        editingId
          ? `/departments/${editingId}`
          : "/departments",
        {
          method: editingId ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        }
      );

      setNotice(
        data.message || "Department saved successfully."
      );

      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);

      await loadDepartments();
    } catch (err) {
      setError(err.message || "Failed to save department.");
    } finally {
      setSaving(false);
    }
  }

  // ----------------------------------------------------------
  // ACTIVATE / DEACTIVATE DEPARTMENT
  // ----------------------------------------------------------

  async function toggleStatus(department) {
    const nextActive = !department.active;

    if (
      !window.confirm(
        `${nextActive ? "Activate" : "Deactivate"} ${department.name}?`
      )
    ) {
      return;
    }

    setError("");
    setNotice("");

    try {
      const data = await request(
        `/departments/${department._id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            active: nextActive,
          }),
        }
      );

      setNotice(
        data.message || "Department status updated."
      );

      await loadDepartments();
    } catch (err) {
      setError(
        err.message || "Failed to update department status."
      );
    }
  }

  // ----------------------------------------------------------
  // SEARCH DEPARTMENTS
  // ----------------------------------------------------------

  const filtered = departments.filter((department) => {
    const term = search.toLowerCase().trim();

    return (
      !term ||
      [
        department.name,
        department.code,
        department.description,
        department.location,
        department.floor,
      ].some((value) =>
        String(value || "").toLowerCase().includes(term)
      )
    );
  });

  const activeCount = departments.filter(
    (item) => item.active
  ).length;

  // ----------------------------------------------------------
  // DEPARTMENT MANAGEMENT UI
  // ----------------------------------------------------------

  return (
    <div style={{ display: "grid", gap: 20 }}>

      {/* SUMMARY CARDS */}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))",
          gap: 14,
        }}
      >
        {[
          ["Total Departments", departments.length],
          ["Active Departments", activeCount],
          [
            "Inactive Departments",
            departments.length - activeCount,
          ],
        ].map(([label, value]) => (
          <section
            key={label}
            style={{
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: 14,
              padding: 20,
            }}
          >
            <div style={{ color: "#64748b" }}>
              {label}
            </div>

            <strong
              style={{
                display: "block",
                fontSize: 28,
                marginTop: 8,
              }}
            >
              {loading ? "—" : value}
            </strong>
          </section>
        ))}
      </div>

      {/* DEPARTMENT MANAGEMENT PANEL */}

      <section
        style={{
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: 14,
          padding: 20,
        }}
      >
        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            justifyContent: "space-between",
          }}
        >
          <input
            aria-label="Search departments"
            placeholder="Search departments..."
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            style={{
              ...inputStyle,
              maxWidth: 360,
            }}
          />

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              onClick={loadDepartments}
              style={{
                ...buttonStyle,
                background: "#f1f5f9",
              }}
            >
              Refresh
            </button>

            <button
              type="button"
              onClick={openCreate}
              style={{
                ...buttonStyle,
                background: "#0f766e",
                color: "#fff",
              }}
            >
              + Add Department
            </button>
          </div>
        </div>

        {/* SUCCESS MESSAGE */}

        {notice && (
          <p
            role="status"
            style={{ color: "#047857" }}
          >
            {notice}
          </p>
        )}

        {/* ERROR MESSAGE */}

        {error && (
          <p
            role="alert"
            style={{ color: "#b91c1c" }}
          >
            {error}
          </p>
        )}

        {/* CREATE / EDIT FORM */}

        {showForm && (
          <form
            onSubmit={saveDepartment}
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit,minmax(220px,1fr))",
              gap: 14,
              padding: 18,
              marginTop: 20,
              background: "#f8fafc",
              borderRadius: 12,
            }}
          >
            <h3
              style={{
                gridColumn: "1 / -1",
                margin: 0,
              }}
            >
              {editingId
                ? "Edit Department"
                : "Add Department"}
            </h3>

            {[
              ["name", "Department Name", true],
              ["code", "Department Code", true],
              ["location", "Location", false],
              ["floor", "Floor", false],
              ["contactNumber", "Contact Number", false],
            ].map(([name, label, required]) => (
              <label
                key={name}
                style={{
                  display: "grid",
                  gap: 6,
                }}
              >
                <span>{label}</span>

                <input
                  name={name}
                  value={form[name]}
                  onChange={changeForm}
                  required={required}
                  style={inputStyle}
                />
              </label>
            ))}

            <label
              style={{
                display: "grid",
                gap: 6,
                gridColumn: "1 / -1",
              }}
            >
              <span>Description</span>

              <textarea
                name="description"
                value={form.description}
                onChange={changeForm}
                rows={3}
                style={inputStyle}
              />
            </label>

            <div
              style={{
                gridColumn: "1 / -1",
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
              }}
            >
              <button
                type="button"
                onClick={() => setShowForm(false)}
                style={{
                  ...buttonStyle,
                  background: "#e2e8f0",
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                style={{
                  ...buttonStyle,
                  background: "#0f766e",
                  color: "#fff",
                }}
              >
                {saving
                  ? "Saving..."
                  : editingId
                  ? "Save Changes"
                  : "Create"}
              </button>
            </div>
          </form>
        )}

        {/* DEPARTMENT TABLE */}

        <div
          style={{
            overflowX: "auto",
            marginTop: 20,
          }}
        >
          <table
            style={{
              width: "100%",
              minWidth: 760,
              borderCollapse: "collapse",
            }}
          >
            <thead>
              <tr
                style={{
                  background: "#f8fafc",
                  textAlign: "left",
                }}
              >
                {[
                  "Department",
                  "Code",
                  "Location",
                  "Floor",
                  "Status",
                  "Actions",
                ].map((heading) => (
                  <th
                    key={heading}
                    style={{
                      padding: 12,
                      borderBottom: "1px solid #e2e8f0",
                    }}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {loading && (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      padding: 24,
                      textAlign: "center",
                    }}
                  >
                    Loading departments...
                  </td>
                </tr>
              )}

              {!loading &&
                filtered.map((department) => (
                  <tr key={department._id}>
                    <td
                      style={{
                        padding: 12,
                        borderBottom: "1px solid #f1f5f9",
                      }}
                    >
                      <strong>
                        {department.name}
                      </strong>

                      {department.description && (
                        <div
                          style={{
                            color: "#64748b",
                            fontSize: 12,
                          }}
                        >
                          {department.description}
                        </div>
                      )}
                    </td>

                    <td style={{ padding: 12 }}>
                      {department.code || "—"}
                    </td>

                    <td style={{ padding: 12 }}>
                      {department.location || "—"}
                    </td>

                    <td style={{ padding: 12 }}>
                      {department.floor || "—"}
                    </td>

                    <td style={{ padding: 12 }}>
                      {department.active
                        ? "Active"
                        : "Inactive"}
                    </td>

                    <td style={{ padding: 12 }}>
                      <div
                        style={{
                          display: "flex",
                          gap: 8,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => openEdit(department)}
                          style={{
                            ...buttonStyle,
                            background: "#e0f2fe",
                            color: "#075985",
                          }}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            toggleStatus(department)
                          }
                          style={{
                            ...buttonStyle,
                            background: department.active
                              ? "#fee2e2"
                              : "#dcfce7",
                          }}
                        >
                          {department.active
                            ? "Deactivate"
                            : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

              {!loading && filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      padding: 24,
                      textAlign: "center",
                    }}
                  >
                    {search
                      ? "No matching departments found."
                      : "No departments found."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// ============================================================
// ADMIN MODULE PAGE
// ============================================================

export default function AdminModulePage() {
  const location = useLocation();
  const { token } = useAuth();

  const module = MODULES[location.pathname];

  if (!module) {
    return <p>Admin module not found.</p>;
  }

  return (
    <main
      style={{
        padding: 28,
        maxWidth: 1500,
        margin: "0 auto",
        color: "#172033",
      }}
    >
      {/* PAGE HEADER */}

      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 18,
          marginBottom: 28,
        }}
      >
        <div
          style={{
            width: 66,
            height: 66,
            display: "grid",
            placeItems: "center",
            background: "#e8efff",
            borderRadius: 16,
            fontSize: 32,
            flexShrink: 0,
          }}
        >
          {module.icon}
        </div>

        <div>
          <h1
            style={{
              margin: 0,
              fontSize: 30,
            }}
          >
            {module.title}
          </h1>

          <p
            style={{
              margin: "8px 0 0",
              color: "#64748b",
            }}
          >
            {module.description}
          </p>
        </div>
      </header>

      {/* MODULE CONTENT */}

      {location.pathname === "/admin/departments" ? (
        <DepartmentManagement token={token} />
      ) : location.pathname === "/admin/reports" ? (
        <HospitalReports />
      ) : location.pathname === "/admin/audit-logs" ? (
        <AuditLogs />
      ) : (
        <section
          style={{
            padding: 24,
            background: "#fff",
            border: "1px solid #e2e8f0",
            borderRadius: 16,
          }}
        >
          <h2 style={{ marginTop: 0 }}>
            Module setup in progress
          </h2>

          <p
            style={{
              color: "#64748b",
              lineHeight: 1.7,
            }}
          >
            This route is connected. Real data and management
            operations for this module still need to be
            implemented against the backend.
          </p>
        </section>
      )}
    </main>
  );
}