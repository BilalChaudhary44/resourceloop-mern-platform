import { useEffect, useState } from "react";
import { getAdminBorrowings } from "../../services/api";
import { EmptyState, Loading, Pagination, StatusBadge } from "../../components/Ui";
import { formatDate } from "../../utils/format";

const STATUSES = [
  { value: "", label: "All Status" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Awaiting Handover" },
  { value: "active", label: "Active" },
  { value: "return_pending", label: "Return Pending" },
  { value: "rejected", label: "Rejected" },
  { value: "returned", label: "Completed" }
];

const AdminBorrowingsPage = ({ refreshKey, notify }) => {
  const [status, setStatus] = useState("");
  const [requests, setRequests] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getAdminBorrowings({ status, page })
      .then((data) => {
        if (active) {
          setRequests(data.requests);
          setMeta(data);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message);
          notify("error", err.message);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, page, refreshKey, notify]);

  return (
    <div className="admin-page">
      <div className="content-card filter-card">
        <div className="section-heading filter-heading">
          <div>
            <h3>Filter Borrowings</h3>
            <p className="section-subtitle">View borrow requests by their current status.</p>
          </div>
        </div>
        <div className="filter-row">
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            {STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </div>
      </div>

      {error ? <div className="content-card"><EmptyState icon="!" title="Could not load borrowings" description={error} /></div> : loading ? <Loading /> : requests.length === 0 ? (
        <div className="content-card">
          <EmptyState icon="B" title="No borrow requests found" description="Borrow requests will appear here as students use the platform." />
        </div>
      ) : (
        <div className="content-card">
          <div className="section-heading">
            <div>
              <h3>Borrow Requests</h3>
              <p className="section-subtitle">Read-only history of all borrowing activity.</p>
            </div>
            <span className="count-pill">{meta?.totalItems ?? requests.length} requests</span>
          </div>
          <ul className="activity-list">
            {requests.map((item) => (
              <li key={item._id} className="request-item admin-list-item">
                <div className="request-info">
                  <div className="item-title-row">
                    <strong>{item.resource?.title || "Removed resource"}</strong>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="muted">Requester: {item.borrower?.name || "Unknown"} · Owner: {item.owner?.name || "Unknown"}</p>
                  {item.message && <p className="request-message">"{item.message}"</p>}
                  <span className="muted">Requested {formatDate(item.createdAt)}{item.completedAt ? ` · Returned ${formatDate(item.completedAt)}` : ""}</span>
                </div>
              </li>
            ))}
          </ul>
          <Pagination meta={meta} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
};

export default AdminBorrowingsPage;
