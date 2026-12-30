import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

function PharmacyLogin() {
  const navigate = useNavigate();
  const { login, logout } = useAuth();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await login(
        formData.email,
        formData.password
      );

      const role = String(data.user?.role || "").toUpperCase();

      const allowedRoles = [
        "PHARMACY_RECEPTIONIST",
        "PHARMACIST",
        "ADMIN",
      ];

      if (!allowedRoles.includes(role)) {
        logout();
        setError("Access denied. This login is only for Pharmacy staff.");
        return;
      }

      navigate("/pharmacy/dashboard", { replace: true });

    } catch (error) {
      setError(error.message || "Pharmacy login failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-container">

        <div className="auth-brand-panel">
          <div className="auth-brand">
            <div className="auth-logo">M</div>

            <div>
              <h1>MeroAsha Pharmacy</h1>
              <span>Pharmacy Management Portal</span>
            </div>
          </div>
        </div>

        <div className="auth-form-panel">
          <h2>Pharmacy Staff Login</h2>

          <p>
            Sign in to access your Pharmacy workspace.
          </p>

          {error && (
            <div className="auth-error">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>

            <div className="form-group">
              <label htmlFor="pharmacy-email">
                Email Address
              </label>

              <input
                id="pharmacy-email"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter pharmacy staff email"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="pharmacy-password">
                Password
              </label>

              <input
                id="pharmacy-password"
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter password"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Access Pharmacy Portal"}
            </button>

          </form>

          <div className="auth-register-prompt">
            <Link to="/login" className="auth-register-link">
              Return to Hospital Login
            </Link>
          </div>

        </div>
      </div>
    </div>
  );
}

export default PharmacyLogin;