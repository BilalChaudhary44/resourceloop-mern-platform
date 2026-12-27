import { useEffect, useState } from "react";
import { deleteAdminResource, getAdminResources, unarchiveAdminResource } from "../../services/api";
import { EmptyState, Loading, Pagination, StatusBadge } from "../../components/Ui";
import { formatDate } from "../../utils/format";
import { FILTER_CATEGORIES } from "../../utils/categories";
const initialFilters = { q: "", category: "", availability: "" };

const AdminResourcesPage = ({ refreshKey, bump, notify }) => {
  const [filters, setFilters] = useState(initialFilters);
  const [resources, setResources] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getAdminResources({ ...filters, page })
      .then((data) => {
        if (active) {
          setResources(data.resources);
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
  }, [filters, page, refreshKey, notify]);

  const handleFilterChange = (event) => {
    setPage(1);
    setFilters({ ...filters, [event.target.name]: event.target.value });
  };

  const handleDelete = async (resource) => {
    if (!window.confirm(`Archive "${resource.title}"? Its borrowing history, reviews, and reports will be preserved.`)) return;
    setBusyId(resource._id);
    try {
      const data = await deleteAdminResource(resource._id);
      notify("success", data.message);
      setDetail(null);
      bump();
    } catch (error) {
      notify("error", error.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleUnarchive = async (resource) => {
    if (!window.confirm(`Unarchive "${resource.title}"? It will appear in Student Explore with its original availability.`)) return;
    setBusyId(resource._id);
    try {
      const data = await unarchiveAdminResource(resource._id);
      notify("success", data.message);
      setDetail(null);
      bump();
    } catch (error) {
      notify("error", error.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-page">
      <div className="content-card filter-card">
        <div className="section-heading filter-heading">
          <div>
            <h3>Filter Resources</h3>
            <p className="section-subtitle">Search and narrow down listed resources.</p>
          </div>
        </div>
        <div className="filter-row">
          <input type="search" name="q" value={filters.q} onChange={handleFilterChange} placeholder="Search by title..." />
          <select name="category" value={filters.category} onChange={handleFilterChange}>
            <option value="">All Categories</option>
            {FILTER_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <select name="availability" value={filters.availability} onChange={handleFilterChange}>
            <option value="">All Status</option>
            <option value="available">Available</option>
            <option value="borrowed">Borrowed</option>
            <option value="archived">Archived</option>
          </select>
          <button type="button" className="secondary-button" onClick={() => { setFilters(initialFilters); setPage(1); }}>Reset</button>
        </div>
      </div>

      {error ? <div className="content-card"><EmptyState icon="!" title="Could not load resources" description={error} /></div> : loading ? <Loading /> : resources.length === 0 ? (
        <div className="content-card">
          <EmptyState icon="[]" title="No resources found" description="Try adjusting the search or filters." />
        </div>
      ) : (
        <div className="content-card">
          <div className="section-heading">
            <div>
              <h3>All Resources</h3>
              <p className="section-subtitle">Review listings and remove items that violate platform rules.</p>
            </div>
            <span className="count-pill">{meta?.totalItems ?? resources.length} items</span>
          </div>
          <ul className="activity-list">
            {resources.map((resource) => (
              <li key={resource._id} className="request-item admin-list-item">
                <div className="request-info">
                  <div className="item-title-row">
                    <strong>{resource.title}</strong>
                    <StatusBadge status={resource.isArchived ? "archived" : resource.availability} />
                  </div>
                  <p className="muted">{resource.category} · {resource.condition} · Listed {formatDate(resource.createdAt)}</p>
                  <p className="muted">Owner: {resource.owner?.name} · {resource.owner?.university || "University not provided"}</p>
                </div>
                <div className="card-actions">
                  <button type="button" className="secondary-button" onClick={() => setDetail(resource)}>View Details</button>
                  {resource.isArchived ? (
                    <button type="button" className="primary-button" disabled={busyId === resource._id} onClick={() => handleUnarchive(resource)}>
                      {busyId === resource._id ? "Unarchiving..." : "Unarchive"}
                    </button>
                  ) : (
                    <button type="button" className="danger-button" disabled={busyId === resource._id} onClick={() => handleDelete(resource)}>
                      {busyId === resource._id ? "Archiving..." : "Archive"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <Pagination meta={meta} onPageChange={setPage} />
        </div>
      )}

      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="section-heading">
              <div>
                <h3>{detail.title}</h3>
                <p className="section-subtitle">Resource details and owner information.</p>
              </div>
              <button type="button" className="link-button" onClick={() => setDetail(null)}>Close</button>
            </div>
            <div className="detail-meta-row">
              <span className="category-tag">{detail.category}</span>
              <StatusBadge status={detail.isArchived ? "archived" : detail.availability} />
            </div>
            <p className="resource-description detail-description">{detail.description}</p>
            <div className="detail-grid">
              <p><strong>Condition:</strong> {detail.condition}</p>
              <p><strong>Listed on:</strong> {formatDate(detail.createdAt)}</p>
              <p><strong>Owner:</strong> {detail.owner?.name}</p>
              <p><strong>Email:</strong> {detail.owner?.email}</p>
            </div>
            <div className="card-actions">
              {detail.isArchived ? (
                <button type="button" className="primary-button" disabled={busyId === detail._id} onClick={() => handleUnarchive(detail)}>
                  {busyId === detail._id ? "Unarchiving..." : "Unarchive Listing"}
                </button>
              ) : (
                <button type="button" className="danger-button" disabled={busyId === detail._id} onClick={() => handleDelete(detail)}>
                  {busyId === detail._id ? "Archiving..." : "Archive Listing"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminResourcesPage;
