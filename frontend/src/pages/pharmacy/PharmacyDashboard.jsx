
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../../services/api";

const currency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

function PharmacyDashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState("30");

  const loadAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - Number(period) + 1);

      const formatDate = (date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      };

      const data = await apiRequest(
        `/pharmacy/analytics?dateFrom=${formatDate(start)}&dateTo=${formatDate(end)}`
      );

      setAnalytics(data);
    } catch (err) {
      setError(err.message || "Unable to load pharmacy analytics.");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadAnalytics();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadAnalytics]);

  const summary = analytics?.summary || {};
  const inventory = analytics?.inventory || {};

  const cards = [
    {
      title: "Total Revenue",
      value: currency(summary.revenue),
      description: "After recorded refunds",
    },
    {
      title: "Gross Profit",
      value:
        summary.grossProfit === null ||
        summary.grossProfit === undefined
          ? "Unavailable"
          : currency(summary.grossProfit),
      description:
        summary.profitMargin === null ||
        summary.profitMargin === undefined
          ? "Incomplete purchase-cost data"
          : `${summary.profitMargin}% profit margin`,
    },
    {
      title: "Total Transactions",
      value: summary.totalTransactions || 0,
      description: `${summary.totalItemsSold || 0} items sold`,
    },
    {
      title: "Outstanding Payments",
      value: currency(summary.outstandingPayments),
      description: "Pending collection",
    },
    {
      title: "Collected Payments",
      value: currency(summary.collectedPayments),
      description: "Recorded customer payments",
    },
    {
      title: "Cost of Goods Sold",
      value:
        summary.missingCostItems > 0
          ? "Unavailable"
          : currency(summary.costOfGoodsSold),
      description:
        summary.missingCostItems > 0
          ? "Historical purchase costs missing"
          : "Recorded purchase costs",
    },
  ];

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1>Pharmacy Dashboard</h1>
          <p>Sales performance, profitability and inventory monitoring.</p>
        </div>

        <select
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
          style={styles.select}
        >
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="365">Last 365 days</option>
        </select>
      </header>

      {loading && <p>Loading pharmacy analytics...</p>}

      {error && (
        <div style={styles.error}>
          {error}
          <button onClick={loadAnalytics}>Retry</button>
        </div>
      )}

      {!loading && analytics && (
        <>
          <section style={styles.grid}>
            {cards.map((card) => (
              <article key={card.title} style={styles.card}>
                <p style={styles.cardTitle}>{card.title}</p>
                <h2>{card.value}</h2>
                <small>{card.description}</small>
              </article>
            ))}
          </section>

          <section style={styles.grid}>
            <article style={styles.panel}>
              <h2>Inventory Alerts</h2>
              <p>Active stock batches: {inventory.activeStockBatches || 0}</p>
              <p>Expired batches: {inventory.expiredStockBatches || 0}</p>
              <p>Expiring within 30 days: {inventory.expiringWithin30Days || 0}</p>
              <Link to="/pharmacy/inventory">Manage Inventory →</Link>
            </article>

            <article style={styles.panel}>
              <h2>Payment Breakdown</h2>
              {Object.entries(analytics.paymentBreakdown || {}).map(
                ([method, amount]) => (
                  <p key={method}>
                    {method}: {currency(amount)}
                  </p>
                )
              )}
            </article>
          </section>

          <section style={styles.panel}>
            <h2>Daily Sales Trend</h2>
            {analytics.salesTrend?.length ? (
              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Sales</th>
                      <th>Transactions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.salesTrend.map((day) => (
                      <tr key={day.date}>
                        <td>{day.date}</td>
                        <td>{currency(day.sales)}</td>
                        <td>{day.transactions}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No sales recorded in this period.</p>
            )}
          </section>

          <section style={styles.panel}>
            <h2>Top-Selling Medicines</h2>
            {analytics.topSellingMedicines?.length ? (
              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th>Medicine</th>
                      <th>Quantity Sold</th>
                      <th>Sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.topSellingMedicines.map((medicine) => (
                      <tr key={medicine.medicineName}>
                        <td>{medicine.medicineName}</td>
                        <td>{medicine.quantitySold}</td>
                        <td>{currency(medicine.sales)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No medicine sales recorded.</p>
            )}
          </section>

          {summary.missingCostItems > 0 && (
            <p style={styles.warning}>
              Historical purchase costs are missing for {summary.missingCostItems} sold items. Profit figures may be incomplete.
            </p>
          )}
        </>
      )}

      <section style={styles.grid}>
        <Link to="/pharmacy/inventory" style={styles.linkCard}>
          <h3>Medicine Inventory</h3>
          <p>Manage medicine catalogue, stock batches and expiry dates.</p>
        </Link>

        <Link to="/pharmacy/pos" style={styles.linkCard}>
          <h3>Pharmacy POS</h3>
          <p>Dispense prescriptions and process OTC sales.</p>
        </Link>

        <Link to="/pharmacy/invoices" style={styles.linkCard}>
          <h3>Pharmacy Invoices</h3>
          <p>Review and manage pharmacy invoices.</p>
        </Link>
      </section>
    </div>
  );
}

const styles = {
  page: {
    padding: "25px",
    minHeight: "100vh",
    background: "#f8fafc",
    color: "#172033",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "15px",
    marginBottom: "25px",
  },
  select: {
    padding: "10px",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    background: "#fff",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "18px",
    marginBottom: "22px",
  },
  card: {
    padding: "20px",
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
  },
  cardTitle: {
    color: "#64748b",
    margin: "0 0 10px",
  },
  panel: {
    padding: "22px",
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
    marginBottom: "22px",
    overflow: "hidden",
  },
  tableWrapper: {
    overflowX: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    textAlign: "left",
  },
  linkCard: {
    padding: "20px",
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
    color: "#172033",
    textDecoration: "none",
  },
  error: {
    padding: "15px",
    marginBottom: "20px",
    background: "#fee2e2",
    borderRadius: "8px",
    color: "#991b1b",
  },
  warning: {
    padding: "15px",
    background: "#fef3c7",
    borderRadius: "8px",
    color: "#92400e",
  },
};

export default PharmacyDashboard;
