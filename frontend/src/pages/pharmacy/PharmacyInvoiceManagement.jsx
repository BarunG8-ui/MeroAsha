import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../../services/api";
import "./PharmacyInvoiceManagement.css";

const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

function PharmacyInvoiceManagement() {
  const [invoices, setInvoices] = useState([]);
  const [search, setSearch] = useState("");
  const [channel, setChannel] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const invoiceRequestId = useRef(0);

  const loadInvoices = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
      });

      if (search.trim()) params.set("search", search.trim());
      if (channel) params.set("channel", channel);
      if (paymentStatus) params.set("paymentStatus", paymentStatus);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);

      const result = await apiRequest(
        `/pharmacy/invoices?${params.toString()}`
      );

      setInvoices(result.invoices || []);
      setTotal(result.total || 0);
      setTotalPages(result.totalPages || 0);
    } catch (err) {
      setError(err.message || "Unable to load pharmacy invoices.");
      setInvoices([]);
    } finally {
      setLoading(false);
    }
  }, [page, search, channel, paymentStatus, dateFrom, dateTo]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadInvoices();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadInvoices]);

  useEffect(() => {
    if (!selectedInvoice && !detailLoading) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        invoiceRequestId.current += 1;
        setSelectedInvoice(null);
        setDetailLoading(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedInvoice, detailLoading]);

  const openInvoice = async (invoice) => {
    const requestId = invoiceRequestId.current + 1;
    invoiceRequestId.current = requestId;

    try {
      setDetailLoading(true);
      setSelectedInvoice(null);

      const result = await apiRequest(
        `/pharmacy/transactions/${invoice._id}`
      );

      if (invoiceRequestId.current === requestId) {
        setSelectedInvoice(result.transaction);
      }
    } catch (err) {
      if (invoiceRequestId.current === requestId) {
        setError(err.message || "Unable to load invoice details.");
      }
    } finally {
      if (invoiceRequestId.current === requestId) {
        setDetailLoading(false);
      }
    }
  };

  const resetFilters = () => {
    setSearch("");
    setChannel("");
    setPaymentStatus("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  };

  const statusClass = (status) =>
    String(status || "PENDING").toLowerCase().replaceAll("_", "-");

  return (
    <main className="invoice-page">
      <header className="invoice-header">
        <div>
          <p className="invoice-eyebrow">PHARMACY OPERATIONS</p>
          <h1>Invoice Management</h1>
          <p>Search, review and manage hospital and retail pharmacy invoices.</p>
        </div>
        <button
          type="button"
          className="invoice-refresh"
          onClick={loadInvoices}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </header>

      <section className="invoice-summary">
        <div className="invoice-summary-card">
          <span>Total matching invoices</span>
          <strong>{total}</strong>
        </div>
        <div className="invoice-summary-card">
          <span>Current page</span>
          <strong>{page} / {Math.max(totalPages, 1)}</strong>
        </div>
      </section>

      <section className="invoice-filters">
        <div className="invoice-filter-heading">
          <h2>Find invoices</h2>
          <button type="button" className="invoice-reset" onClick={resetFilters}>
            Clear filters
          </button>
        </div>

        <form
          className="invoice-filter-grid"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            loadInvoices();
          }}
        >
          <label className="invoice-search-field">
            Search
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Invoice, transaction, customer or medicine"
            />
          </label>

          <label>
            Channel
            <select
              value={channel}
              onChange={(event) => {
                setChannel(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All channels</option>
              <option value="HOSPITAL">Hospital</option>
              <option value="RETAIL">Retail</option>
            </select>
          </label>

          <label>
            Payment status
            <select
              value={paymentStatus}
              onChange={(event) => {
                setPaymentStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="PAID">Paid</option>
              <option value="PENDING">Pending</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </label>

          <label>
            From date
            <input
              type="date"
              value={dateFrom}
              onChange={(event) => {
                setDateFrom(event.target.value);
                setPage(1);
              }}
            />
          </label>

          <label>
            To date
            <input
              type="date"
              value={dateTo}
              onChange={(event) => {
                setDateTo(event.target.value);
                setPage(1);
              }}
            />
          </label>

          <button type="submit" className="invoice-search-button">
            Search invoices
          </button>
        </form>
      </section>

      {error && <div className="invoice-error">{error}</div>}

      <section className="invoice-table-section">
        <div className="invoice-table-heading">
          <h2>Invoices</h2>
          <span>{total} records found</span>
        </div>

        {loading ? (
          <div className="invoice-empty">Loading invoices...</div>
        ) : invoices.length === 0 ? (
          <div className="invoice-empty">No invoices found for these filters.</div>
        ) : (
          <div className="invoice-table-scroll">
            <table className="invoice-table">
              <thead>
                <tr>
                  <th>Invoice number</th>
                  <th>Date</th>
                  <th>Channel</th>
                  <th>Customer</th>
                  <th>Amount</th>
                  <th>Payment</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice._id}>
                    <td>
                      <strong>{invoice.invoiceNumber || "—"}</strong>
                      <small>{invoice.transactionId}</small>
                    </td>
                    <td>{formatDate(invoice.invoiceIssuedAt)}</td>
                    <td>
                      <span className={`invoice-channel ${String(invoice.channel).toLowerCase()}`}>
                        {invoice.channel || "—"}
                      </span>
                    </td>
                    <td>{invoice.customer?.name || "Walk-in customer"}</td>
                    <td className="invoice-amount">{money(invoice.totalAmount)}</td>
                    <td>
                      <span className={`invoice-status ${statusClass(invoice.paymentStatus)}`}>
                        {String(invoice.paymentStatus || "PENDING").replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="invoice-view-button"
                        onClick={() => openInvoice(invoice)}
                      >
                        View details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="invoice-pagination">
          <span>
            Page {page} of {Math.max(totalPages, 1)}
          </span>
          <div>
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {(detailLoading || selectedInvoice) && (
        <div
          className="invoice-modal-backdrop"
          onClick={() => {
            if (!detailLoading) setSelectedInvoice(null);
          }}
        >
          <section
            className="invoice-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invoice-detail-title"
            aria-label="Invoice details"
            aria-busy={detailLoading}
            onClick={(event) => event.stopPropagation()}
          >
            {detailLoading ? (
              <div className="invoice-empty" role="status">
                Loading invoice details...
              </div>
            ) : (
              <>
                <div className="invoice-modal-header">
                  <div>
                    <p className="invoice-eyebrow">INVOICE DETAILS</p>
                    <h2 id="invoice-detail-title">
                      {selectedInvoice.invoiceNumber || "Invoice"}
                    </h2>
                  </div>
                  <div className="invoice-modal-actions">
                    <button
                      type="button"
                      className="invoice-print-button"
                      onClick={() => window.print()}
                    >
                      Print / Save PDF
                    </button>
                    <button
                      type="button"
                      className="invoice-close"
                      onClick={() => setSelectedInvoice(null)}
                      aria-label="Close invoice details"
                    >
                      ×
                    </button>
                  </div>
                </div>

                <div className="invoice-detail-grid">
                  <div>
                    <span>Transaction ID</span>
                    <strong>{selectedInvoice.transactionId || "—"}</strong>
                  </div>
                  <div>
                    <span>Invoice date</span>
                    <strong>{formatDate(selectedInvoice.invoiceIssuedAt)}</strong>
                  </div>
                  <div>
                    <span>Channel</span>
                    <strong>{selectedInvoice.channel || "—"}</strong>
                  </div>
                  <div>
                    <span>Payment status</span>
                    <strong>{selectedInvoice.paymentStatus || "—"}</strong>
                  </div>
                  <div>
                    <span>Customer</span>
                    <strong>{selectedInvoice.customer?.name || "Walk-in customer"}</strong>
                  </div>
                  <div>
                    <span>Phone</span>
                    <strong>{selectedInvoice.customer?.phone || "—"}</strong>
                  </div>
                  <div>
                    <span>Dispensed by</span>
                    <strong>{selectedInvoice.dispensedBy?.name || "—"}</strong>
                  </div>
                  <div>
                    <span>Payment method</span>
                    <strong>{selectedInvoice.paymentMethod || "—"}</strong>
                  </div>
                </div>

                <h3 className="invoice-items-title">Medicine items</h3>
                <div className="invoice-table-scroll">
                  <table className="invoice-table">
                    <thead>
                      <tr>
                        <th>Medicine</th>
                        <th>Batch</th>
                        <th>HSN</th>
                        <th>GST %</th>
                        <th>Qty</th>
                        <th>Unit price</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedInvoice.items || []).map((item, index) => (
                        <tr key={item._id || `${item.medicineName}-${index}`}>
                          <td>{item.medicineName || "—"}</td>
                          <td>{item.batchNumber || "—"}</td>
                          <td>{item.hsnCode || "—"}</td>
                          <td>{Number(item.gstRate || 0)}%</td>
                          <td>{item.quantity}</td>
                          <td>{money(item.unitPrice)}</td>
                          <td>{money(item.totalPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="invoice-totals">
                  <div><span>Subtotal</span><strong>{money(selectedInvoice.subtotal)}</strong></div>
                  <div><span>Discount</span><strong>{money(selectedInvoice.discountAmount)}</strong></div>
                  <div><span>Taxable amount</span><strong>{money(selectedInvoice.taxableAmount)}</strong></div>
                  <div><span>CGST</span><strong>{money(selectedInvoice.cgstAmount)}</strong></div>
                  <div><span>SGST</span><strong>{money(selectedInvoice.sgstAmount)}</strong></div>
                  <div><span>IGST</span><strong>{money(selectedInvoice.igstAmount)}</strong></div>
                  <div><span>Total tax</span><strong>{money(selectedInvoice.taxAmount)}</strong></div>
                  <div className="invoice-grand-total">
                    <span>Total amount</span>
                    <strong>{money(selectedInvoice.totalAmount)}</strong>
                  </div>
                  <div><span>Amount paid</span><strong>{money(selectedInvoice.amountPaid)}</strong></div>
                  <div><span>Refund amount</span><strong>{money(selectedInvoice.refundAmount)}</strong></div>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

export default PharmacyInvoiceManagement;
