export const Loading = () => <p className="loading">Loading...</p>;

export const EmptyState = ({ icon = "◈", title, description }) => (
  <div className="empty-state">
    <div className="empty-icon">{icon}</div>
    <h3>{title}</h3>
    <p>{description}</p>
  </div>
);

const labels = {
  approved: "Awaiting Handover",
  active: "Active",
  return_pending: "Return Pending",
  returned: "Completed",
  pending: "Pending",
  rejected: "Rejected",
  archived: "Archived",
  blocked: "Blocked"
};

export const StatusBadge = ({ status }) => (
  <span className={`status-badge status-${status}`}>{labels[status] || status}</span>
);

export const Pagination = ({ meta, onPageChange }) => {
  if (!meta || meta.totalPages <= 1) return null;
  const { currentPage, totalPages, totalItems, limit } = meta;
  const from = (currentPage - 1) * limit + 1;
  const to = Math.min(currentPage * limit, totalItems);

  return (
    <div className="pagination-bar">
      <span className="muted">Showing {from}–{to} of {totalItems}</span>
      <div className="pagination-actions">
        <button type="button" className="secondary-button" disabled={currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}>Previous</button>
        <span className="muted">Page {currentPage} of {totalPages}</span>
        <button type="button" className="secondary-button" disabled={currentPage >= totalPages} onClick={() => onPageChange(currentPage + 1)}>Next</button>
      </div>
    </div>
  );
};
