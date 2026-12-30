import { Link } from "react-router-dom";

function PharmacyDashboard() {
  return (
    <div style={{ padding: "25px", background: "#f8fafc", minHeight: "100vh" }}>
      <div style={{ marginBottom: "25px" }}>
        <h1 style={{ marginBottom: "8px", color: "#172033" }}>
          Pharmacy Dashboard
        </h1>
        <p style={{ color: "#64748b" }}>
          Manage medicines, inventory, prescriptions and pharmacy sales.
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
          gap: "20px",
        }}
      >
        <Link to="/pharmacy/inventory" style={cardStyle}>
          <h2>Medicine Inventory</h2>
          <p>Manage medicine catalogue, stock batches and expiry dates.</p>
          <strong>Open Inventory →</strong>
        </Link>

        <Link to="/pharmacy/pos" style={cardStyle}>
          <h2>Pharmacy POS</h2>
          <p>Dispense medicines and process over-the-counter sales.</p>
          <strong>Open POS →</strong>
        </Link>

        <div style={cardStyle}>
          <h2>Prescriptions</h2>
          <p>Access active prescriptions for medicine dispensing.</p>
          <span>Available through Pharmacy POS</span>
        </div>

        <div style={cardStyle}>
          <h2>Stock Monitoring</h2>
          <p>Monitor medicine availability, low stock and expiry dates.</p>
          <Link to="/pharmacy/inventory">View stock →</Link>
        </div>
      </div>
    </div>
  );
}

const cardStyle = {
  display: "block",
  padding: "25px",
  background: "#ffffff",
  borderRadius: "12px",
  border: "1px solid #e2e8f0",
  textDecoration: "none",
  color: "#172033",
  minHeight: "150px",
};

export default PharmacyDashboard;