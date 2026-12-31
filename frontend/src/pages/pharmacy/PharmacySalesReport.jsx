import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import "./PharmacySalesReport.css";

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value || 0);

const toLocalDateInputValue = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function PharmacySalesReport() {
  const today = toLocalDateInputValue(new Date());
  const firstDay = new Date();
  firstDay.setDate(firstDay.getDate() - 29);

  const [dateFrom, setDateFrom] = useState(
    toLocalDateInputValue(firstDay)
  );
  const [dateTo, setDateTo] = useState(today);
  const [report, setReport] = useState([]);
  const [totals, setTotals] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("ALL");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("ALL");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(10);
  const [pagination, setPagination] = useState(null);
  const [exporting, setExporting] = useState(false);

  const loadReport = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        dateFrom,
        dateTo,
        page: String(currentPage),
        limit: String(pageSize),
        search: searchTerm.trim(),
        paymentStatus: paymentStatusFilter,
        paymentMethod: paymentMethodFilter,
      });

      const response = await apiRequest(
        `/pharmacy/reports/sales?${params.toString()}`
      );

      setReport(response.report || []);
      setTotals(response.totals || null);
      setPagination(response.pagination || null);
    } catch (err) {
      setError(err.message || "Unable to load sales report.");
      setReport([]);
      setTotals(null);
      setPagination(null);
    } finally {
      setLoading(false);
    }
  }, [
    dateFrom,
    dateTo,
    currentPage,
    pageSize,
    searchTerm,
    paymentStatusFilter,
    paymentMethodFilter,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadReport();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadReport]);

  const filteredReport = report;

  const exportCSV = async () => {
    setExporting(true);
    setError("");

    const exportParams = (page) => {
      const params = new URLSearchParams({
        dateFrom,
        dateTo,
        page: String(page),
        limit: String(pageSize),
        search: searchTerm.trim(),
        paymentStatus: paymentStatusFilter,
        paymentMethod: paymentMethodFilter,
      });
      return params;
    };

    let allRows;

    try {
      const firstPage = await apiRequest(
        `/pharmacy/reports/sales?${exportParams(1).toString()}`
      );
      allRows = [...(firstPage.report || [])];

      const totalPages = firstPage.pagination?.totalPages || 1;
      for (let page = 2; page <= totalPages; page += 1) {
        const response = await apiRequest(
          `/pharmacy/reports/sales?${exportParams(page).toString()}`
        );
        allRows.push(...(response.report || []));
      }
    } catch (err) {
      setError(err.message || "Unable to export the complete sales report.");
      setExporting(false);
      return;
    }

    const columns = [
      "Transaction ID",
      "Date",
      "Medicine",
      "Batch",
      "Quantity",
      "Selling Price",
      "Purchase Price",
      "Revenue",
      "Cost",
      "Gross Profit",
      "Payment Method",
      "Payment Status",
    ];

    const escapeCSV = (value) => {
      const safeValue = String(value ?? "");
      const protectedValue = /^[\s]*[=+\-@]/.test(safeValue)
        ? `'${safeValue}`
        : safeValue;

      return `"${protectedValue.replace(/"/g, '""')}"`;
    };

    const rows = allRows.map((item) => [
      item.transactionId,
      item.date ? new Date(item.date).toLocaleString("en-IN") : "",
      item.medicineName,
      item.batchNumber,
      item.quantity,
      item.sellingPrice,
      item.purchasePrice ?? "",
      item.revenue,
      item.cost ?? "",
      item.grossProfit ?? "",
      item.paymentMethod,
      item.paymentStatus,
    ]);

    const csvContent = [
      columns,
      ...rows,
    ]
      .map((row) => row.map(escapeCSV).join(","))
      .join("\r\n");

    const blob = new Blob(
      ["\uFEFF" + csvContent],
      { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `pharmacy-sales-report-${dateFrom}-to-${dateTo}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setExporting(false);
  };

  return (
    <div className="pharmacy-sales-report">
      <div className="sales-report-header">
        <div>
          <h1>Pharmacy Sales Reports</h1>
          <p>Review pharmacy sales, costs, and profitability.</p>
        </div>

        <button
          type="button"
          onClick={exportCSV}
          disabled={loading || exporting || filteredReport.length === 0}
        >
          {exporting ? "Exporting..." : "Export CSV"}
        </button>
      </div>

      <section className="sales-report-filters">
        <label>
          From
          <input
            type="date"
            value={dateFrom}
            max={dateTo}
            onChange={(event) => {
              setCurrentPage(1);
              setDateFrom(event.target.value);
            }}
          />
        </label>

        <label>
          To
          <input
            type="date"
            value={dateTo}
            min={dateFrom}
            onChange={(event) => {
              setCurrentPage(1);
              setDateTo(event.target.value);
            }}
          />
        </label>

        <button
          type="button"
          onClick={loadReport}
          disabled={loading}
        >
          {loading ? "Loading..." : "Refresh Report"}
        </button>
      </section>

      {error && (
        <div className="sales-report-error" role="alert">
          {error}
        </div>
      )}

      {loading && <p>Loading sales report...</p>}

      {!loading && totals && (
        <>
          <section className="sales-report-summary">
            <article>
              <span>Total Transactions</span>
              <strong>{totals.totalTransactions}</strong>
            </article>

            <article>
              <span>Items Sold</span>
              <strong>{totals.totalItemsSold}</strong>
            </article>

            <article>
              <span>Total Revenue</span>
              <strong>{formatCurrency(totals.totalRevenue)}</strong>
            </article>

            <article>
              <span>Total Cost</span>
              <strong>{formatCurrency(totals.totalCost)}</strong>
            </article>

            <article>
              <span>Gross Profit</span>
              <strong>
                {totals.totalGrossProfit === null
                  ? "Unavailable"
                  : formatCurrency(totals.totalGrossProfit)}
              </strong>
            </article>
          </section>

          {totals.missingCostItems > 0 && (
            <div className="sales-report-warning" role="status">
              Purchase cost is missing for {totals.missingCostItems} sold
              item(s). Gross profit is unavailable until the cost data is
              reconciled.
            </div>
          )}

          <section className="sales-report-table-section">
            <h2>Sales Details</h2>

            <div className="sales-report-advanced-filters">
              <input
                type="search"
                placeholder="Search transaction, medicine or batch..."
                value={searchTerm}
                onChange={(event) => {
                  setCurrentPage(1);
                  setSearchTerm(event.target.value);
                }}
                aria-label="Search sales records"
              />

              <select
                value={paymentStatusFilter}
                onChange={(event) => {
                  setCurrentPage(1);
                  setPaymentStatusFilter(event.target.value)
                }}
                aria-label="Filter by payment status"
              >
                <option value="ALL">All Payment Statuses</option>
                <option value="PAID">Paid</option>
                <option value="PENDING">Pending</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
              </select>

              <select
                value={paymentMethodFilter}
                onChange={(event) => {
                  setCurrentPage(1);
                  setPaymentMethodFilter(event.target.value);
                }}
                aria-label="Filter by payment method"
              >
                <option value="ALL">All Payment Methods</option>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="CARD">Card</option>
              </select>
            </div>

            <div className="sales-report-table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Transaction</th>
                    <th>Date</th>
                    <th>Medicine</th>
                    <th>Batch</th>
                    <th>Qty</th>
                    <th>Selling Price</th>
                    <th>Purchase Price</th>
                    <th>Revenue</th>
                    <th>Cost</th>
                    <th>Profit</th>
                    <th>Payment</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredReport.length === 0 ? (
                    <tr>
                      <td colSpan="12">No sales found for this period.</td>
                    </tr>
                  ) : (
                    filteredReport.map((item, index) => (
                      <tr
                        key={`${item.transactionId}-${item.batchNumber}-${index}`}
                      >
                        <td>{item.transactionId}</td>
                        <td>
                          {item.date
                            ? new Date(item.date).toLocaleDateString("en-IN")
                            : "—"}
                        </td>
                        <td>{item.medicineName}</td>
                        <td>{item.batchNumber}</td>
                        <td>{item.quantity}</td>
                        <td>{formatCurrency(item.sellingPrice)}</td>
                        <td>
                          {item.purchasePrice === null
                            ? "Unavailable"
                            : formatCurrency(item.purchasePrice)}
                        </td>
                        <td>{formatCurrency(item.revenue)}</td>
                        <td>
                          {item.cost === null
                            ? "Unavailable"
                            : formatCurrency(item.cost)}
                        </td>
                        <td>
                          {item.grossProfit === null
                            ? "Unavailable"
                            : formatCurrency(item.grossProfit)}
                        </td>
                        <td>{item.paymentMethod || "—"}</td>
                        <td>{item.paymentStatus || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {pagination && (
              <div className="sales-report-pagination">
                <button
                  type="button"
                  onClick={() => setCurrentPage((prev) => prev - 1)}
                  disabled={loading || !pagination.hasPreviousPage}
                >
                  Previous
                </button>

                <span>
                  Page {pagination.currentPage} of{" "}
                  {Math.max(pagination.totalPages, 1)}
                </span>

                <button
                  type="button"
                  onClick={() => setCurrentPage((prev) => prev + 1)}
                  disabled={loading || !pagination.hasNextPage}
                >
                  Next
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default PharmacySalesReport;
