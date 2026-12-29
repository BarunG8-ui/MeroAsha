
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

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

      const role = data.user?.role;

      // Patient
      if (role === "PATIENT") {
        navigate("/patient/dashboard");
      } else if (role === "ADMIN") {
        navigate("/admin/users");
      } else if (
        [
          "LAB_STAFF",
          "LAB_ASSISTANT",
          "LAB_TECHNICIAN",
          "PATHOLOGIST",
        ].includes(role)
      ) {
        navigate("/lab/dashboard");
      } else if (role === "DOCTOR") {
        navigate("/doctor/dashboard");
      } else if (role === "NURSE") {
        navigate("/nurse/dashboard");
      } else {
        navigate("/dashboard");
      }
    } catch (error) {
      setError(error.message || "Login failed.");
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
              <h1>MeroAsha</h1>
              <span>Connected Healthcare</span>
            </div>
          </div>
        </div>

        <div className="auth-form-panel">
          <h2>Welcome Back</h2>
          <p>Sign in to your MeroAsha account.</p>

          {error && (
            <div className="auth-error">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>

            <div className="form-group">
              <label htmlFor="email">Email Address</label>

              <input
                id="email"
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter your email"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>

              <input
                id="password"
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter your password"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>

          </form>

          <div className="auth-register-prompt">
            <p>Don't have an account?</p>
            <Link to="/register" className="auth-register-link">
              Create Patient Account
            </Link>
          </div>

        </div>
      </div>
    </div>
  );
}

export default Login;
