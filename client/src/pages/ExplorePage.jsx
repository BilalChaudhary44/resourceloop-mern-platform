import { useEffect, useState } from "react";
import { API_BASE_URL, createBorrowRequest, createReport, getResourceById, getResources } from "../services/api";
import { EmptyState, Loading, StatusBadge } from "../components/Ui";
import { formatDate } from "../utils/format";
import { FILTER_CATEGORIES } from "../utils/categories";

const REASONS = ["Inappropriate content", "Misleading information", "Spam or duplicate", "Damaged or unsafe item", "Other"];
const initialFilters = { q: "", category: "", availability: "available", condition: "", sort: "newest" };
const imageSrc = (image) => (image ? `${API_BASE_URL}${image}` : "");

const ExplorePage = ({ user, refreshKey, bump, notify }) => {
  const [filters, setFilters] = useState(initialFilters);
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [borrowTarget, setBorrowTarget] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [message, setMessage] = useState("");
  const [report, setReport] = useState({ reason: REASONS[0], description: "" });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getResources(filters)
      .then((data) => { if (active) setResources(data.resources); })
      .catch((error) => { if (active) notify("error", error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, refreshKey, notify]);

  const handleFilterChange = (event) => setFilters({ ...filters, [event.target.name]: event.target.value });
  const isOwner = (resource) => resource.owner?._id === user.id || resource.owner === user.id;

  const openDetails = async (resource) => {
    try { setDetail((await getResourceById(resource._id)).resource); } catch (error) { notify("error", error.message); }
  };
  const openBorrow = (resource) => { setBorrowTarget(resource); setMessage(""); };
  const openReport = (resource) => { setReportTarget(resource); setReport({ reason: REASONS[0], description: "" }); };

  const handleBorrow = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const data = await createBorrowRequest({ resourceId: borrowTarget._id, message });
      notify("success", data.message);
      setBorrowTarget(null);
      bump();
    } catch (error) { notify("error", error.message); } finally { setSubmitting(false); }
  };

  const handleReport = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const data = await createReport({ resourceId: reportTarget._id, ...report });
      notify("success", data.message);
      setReportTarget(null);
    } catch (error) { notify("error", error.message); } finally { setSubmitting(false); }
  };

  return (
    <div className="admin-page">
      <div className="explore-toolbar">
        <div className="explore-toolbar-top">
          <div>
            <h2>Discover shared resources</h2>
            <p className="muted">Find books, notes, tools and more from students across your campus.</p>
          </div>
          <span className="explore-count">{loading ? "Loading..." : `${resources.length} ${resources.length === 1 ? "item" : "items"}`}</span>
        </div>
        <div className="explore-controls">
          <label className="explore-field explore-search-field">
            <span>Search</span>
            <input type="search" name="q" value={filters.q} onChange={handleFilterChange} placeholder="Search by title..." />
          </label>
          <label className="explore-field">
            <span>Category</span>
            <select name="category" value={filters.category} onChange={handleFilterChange}>
              <option value="">All Categories</option>
              {FILTER_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <label className="explore-field">
            <span>Condition</span>
            <select name="condition" value={filters.condition} onChange={handleFilterChange}>
              <option value="">Any Condition</option>
              {["New", "Like New", "Good", "Fair"].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="explore-field">
            <span>Status</span>
            <select name="availability" value={filters.availability} onChange={handleFilterChange}>
              <option value="">All Status</option>
              <option value="available">Available</option>
              <option value="borrowed">Borrowed</option>
            </select>
          </label>
          <label className="explore-field">
            <span>Sort by</span>
            <select name="sort" value={filters.sort} onChange={handleFilterChange}>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="az">Title A-Z</option>
            </select>
          </label>
          <button type="button" className="secondary-button explore-reset" onClick={() => setFilters(initialFilters)}>Reset</button>
        </div>
      </div>

      {loading ? <Loading /> : resources.length === 0 ? (
        <div className="content-card"><EmptyState icon="?" title="No resources found" description="Try changing your search or filters." /></div>
      ) : (
        <div className="resource-grid">
          {resources.map((resource) => (
            <article key={resource._id} className="content-card resource-card">
              {resource.image && <img className="resource-image" src={imageSrc(resource.image)} alt={resource.title} loading="lazy" />}
              <div className="section-heading">
                <span className="category-tag">{resource.category}</span>
                <StatusBadge status={resource.availability} />
              </div>
              <h3 className="resource-title">{resource.title}</h3>
              <p className="resource-description">{resource.description}</p>
              <p className="muted resource-meta">Condition: {resource.condition} · Added {formatDate(resource.createdAt)}</p>
              <p className="muted resource-meta">Owner: {resource.owner?.name || "Student"} ({resource.owner?.university})</p>
              <div className="card-actions">
                <button type="button" className="secondary-button" onClick={() => openDetails(resource)}>View Details</button>
                {isOwner(resource) ? <span className="muted">Your listing</span> : resource.availability === "available" ? (
                  <button type="button" className="primary-button dark-button" onClick={() => openBorrow(resource)}>Request to Borrow</button>
                ) : <span className="muted">Currently borrowed</span>}
                {!isOwner(resource) && <button type="button" className="link-button danger-link" onClick={() => openReport(resource)}>Report</button>}
              </div>
            </article>
          ))}
        </div>
      )}

      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="section-heading"><h3>{detail.title}</h3><button type="button" className="link-button" onClick={() => setDetail(null)}>Close</button></div>
            {detail.image && <img className="resource-image detail-image" src={imageSrc(detail.image)} alt={detail.title} />}
            <p className="category-tag">{detail.category}</p>
            <StatusBadge status={detail.availability} />
            <p className="resource-description detail-description">{detail.description}</p>
            <p><strong>Condition:</strong> {detail.condition}</p>
            <p><strong>Owner:</strong> {detail.owner?.name} - {detail.owner?.university}</p>
            <p><strong>Listed on:</strong> {formatDate(detail.createdAt)}</p>
            <div className="card-actions">
              {!isOwner(detail) && detail.availability === "available" && <button type="button" className="primary-button dark-button" onClick={() => { setDetail(null); openBorrow(detail); }}>Request to Borrow</button>}
              {!isOwner(detail) && <button type="button" className="secondary-button" onClick={() => { setDetail(null); openReport(detail); }}>Report Resource</button>}
            </div>
          </div>
        </div>
      )}

      {borrowTarget && (
        <div className="modal-backdrop" onClick={() => setBorrowTarget(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="section-heading"><h3>Request to Borrow</h3><button type="button" className="link-button" onClick={() => setBorrowTarget(null)}>Close</button></div>
            <p className="resource-meta">Resource: <strong>{borrowTarget.title}</strong></p>
            <form onSubmit={handleBorrow} className="form">
              <label className="field"><span>Message (optional)</span><textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={500} placeholder="Tell the owner why you need this resource" /></label>
              <div className="form-actions">
                <button type="submit" className="primary-button dark-button" disabled={submitting}>{submitting ? "Sending..." : "Send Request"}</button>
                <button type="button" className="secondary-button" onClick={() => setBorrowTarget(null)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reportTarget && (
        <div className="modal-backdrop" onClick={() => setReportTarget(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="section-heading"><h3>Report Resource</h3><button type="button" className="link-button" onClick={() => setReportTarget(null)}>Close</button></div>
            <p className="resource-meta">Resource: <strong>{reportTarget.title}</strong></p>
            <form onSubmit={handleReport} className="form">
              <label className="field"><span>Reason</span>
                <select value={report.reason} onChange={(e) => setReport({ ...report, reason: e.target.value })}>
                  {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </label>
              <label className="field"><span>Description {report.reason === "Other" ? "(required)" : "(optional)"}</span>
                <textarea value={report.description} onChange={(e) => setReport({ ...report, description: e.target.value })} rows={3} maxLength={1000} placeholder="Describe the issue" />
              </label>
              <div className="form-actions">
                <button type="submit" className="danger-button" disabled={submitting}>{submitting ? "Submitting..." : "Submit Report"}</button>
                <button type="button" className="secondary-button" onClick={() => setReportTarget(null)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExplorePage;
