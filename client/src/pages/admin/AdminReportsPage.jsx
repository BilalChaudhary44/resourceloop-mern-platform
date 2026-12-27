import { useEffect, useState } from "react";
import {
  getAdminReports,
  getAdminStudent,
  recordReportContact,
  setStudentBlock,
  updateReportStatus
} from "../../services/api";
import { EmptyState, Loading, Pagination, StatusBadge } from "../../components/Ui";
import { formatDate } from "../../utils/format";

const STATUSES = ["", "pending", "reviewed", "resolved", "dismissed"];

const AdminReportsPage = ({ refreshKey, bump, notify }) => {
  const [status, setStatus] = useState("");
  const [reports, setReports] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [notes, setNotes] = useState({});
  const [investigation, setInvestigation] = useState(null);
  const [contactNote, setContactNote] = useState("");
  const [blockReason, setBlockReason] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getAdminReports({ status, page })
      .then((data) => {
        if (active) {
          setReports(data.reports);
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

  const act = async (id, nextStatus) => {
    setBusyId(id);
    try {
      const data = await updateReportStatus(id, { status: nextStatus, resolutionNote: notes[id] || "" });
      notify("success", data.message);
      setReports((items) => items.map((r) => (r._id === id ? { ...r, ...data.report } : r)));
    } catch (error) {
      notify("error", error.message);
    } finally {
      setBusyId(null);
    }
  };

  const openInvestigation = async (report) => {
    if (!report.owner?._id) {
      notify("error", "Reported user account is not available");
      return;
    }
    setInvestigation({ report, details: null, loading: true });
    setContactNote("");
    setBlockReason("");
    try {
      const details = await getAdminStudent(report.owner._id);
      setInvestigation({ report, details, loading: false });
    } catch (error) {
      notify("error", error.message);
      setInvestigation(null);
    }
  };

  const handleContact = async (method) => {
    const { report } = investigation;
    setBusyId(report._id);
    try {
      const data = await recordReportContact(report._id, { method, note: contactNote });
      setReports((items) => items.map((r) => (r._id === report._id ? { ...r, ...data.report } : r)));
      setInvestigation((current) => (current ? { ...current, report: data.report } : current));
      setContactNote("");
      notify("success", data.message);
    } catch (error) {
      notify("error", error.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleBlock = async (blocked) => {
    const { report, details } = investigation;
    const owner = details.student;
    const prompt = blocked
      ? `Block ${owner.name}? Existing sessions will be revoked and the account cannot log in. All resources, reports, reviews, and borrowing history will be preserved.`
      : `Unblock ${owner.name}? They will be able to log in again.`;
    if (!window.confirm(prompt)) return;
    setBusyId(report._id);
    try {
      const data = await setStudentBlock(owner.id, { blocked, reason: blocked ? blockReason : "" });
      notify("success", data.message);
      setInvestigation({ report, details: { ...details, student: { ...owner, ...data.user } }, loading: false });
      setReports((items) => items.map((r) => (
        r.owner?._id === owner.id ? { ...r, owner: { ...r.owner, isBlocked: data.user.isBlocked } } : r
      )));
      setBlockReason("");
      if (bump) bump();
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
            <h3>Filter Reports</h3>
            <p className="section-subtitle">Review reports by moderation status.</p>
          </div>
        </div>
        <div className="filter-row">
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            {STATUSES.map((s) => <option key={s} value={s}>{s ? s[0].toUpperCase() + s.slice(1) : "All Status"}</option>)}
          </select>
        </div>
      </div>

      {error ? <div className="content-card"><EmptyState icon="!" title="Could not load reports" description={error} /></div> : loading ? <Loading /> : reports.length === 0 ? (
        <div className="content-card"><EmptyState icon="!" title="No reports found" description="Resource reports submitted by students will appear here." /></div>
      ) : (
        <div className="content-card">
          <div className="section-heading">
            <div>
              <h3>Resource Reports</h3>
              <p className="section-subtitle">Review reported resources and record moderation actions.</p>
            </div>
            <span className="count-pill">{meta?.totalItems ?? reports.length} reports</span>
          </div>
          <ul className="activity-list">
            {reports.map((r) => (
              <li key={r._id} className="request-item admin-list-item report-item">
                <div className="request-info">
                  <div className="item-title-row">
                    <strong>{r.resource?.title || "Removed resource"}</strong>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="muted">Reason: {r.reason} · Reported {formatDate(r.createdAt)}</p>
                  {r.resource && (
                    <p className="muted">Resource: {r.resource.category || "Uncategorized"} · {r.resource.condition || "Unknown condition"} · {r.resource.availability || "unknown"}{r.resource.isArchived ? " · Archived" : ""}</p>
                  )}
                  {r.description && <p className="request-message">"{r.description}"</p>}
                  <p className="muted">Reported By: {r.reporter?.name || "Unknown"} ({r.reporter?.email || "No email"})</p>
                  <p className="muted">
                    Reported User: {r.owner?.name || "Unknown"} · ID: {r.owner?._id || "Unknown"} · Status:{" "}
                    <StatusBadge status={r.owner?.isBlocked ? "blocked" : "active"} />
                  </p>
                  <p className="muted">Email: {r.owner?.email ? <a href={`mailto:${r.owner.email}`}>{r.owner.email}</a> : "Not provided"} · Mobile: {r.owner?.phone ? <a href={`tel:${r.owner.phone}`}>{r.owner.phone}</a> : "Not provided"}</p>
                  {r.resolutionNote && <p className="muted">Resolution note: {r.resolutionNote}</p>}
                  {r.contactLog?.length > 0 && (
                    <p className="muted">
                      Clarification contact: {r.contactLog.map((entry) => `${entry.method} by ${entry.by?.name || "Admin"} on ${formatDate(entry.at)}${entry.note ? ` (${entry.note})` : ""}`).join("; ")}
                    </p>
                  )}
                  {r.status === "pending" && (
                    <label className="field report-note-field">
                      <span>Resolution note (optional)</span>
                      <input value={notes[r._id] || ""} onChange={(e) => setNotes({ ...notes, [r._id]: e.target.value })} maxLength={500} placeholder="Add a note for this action" />
                    </label>
                  )}
                </div>
                <div className="card-actions report-actions">
                  <button type="button" className="secondary-button" onClick={() => openInvestigation(r)}>Investigate User</button>
                  {r.status === "pending" && (
                    <>
                      <button type="button" className="secondary-button" disabled={busyId === r._id} onClick={() => act(r._id, "reviewed")}>Mark Reviewed</button>
                      <button type="button" className="primary-button dark-button" disabled={busyId === r._id} onClick={() => act(r._id, "resolved")}>Resolve</button>
                      <button type="button" className="danger-button" disabled={busyId === r._id} onClick={() => act(r._id, "dismissed")}>Dismiss</button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <Pagination meta={meta} onPageChange={setPage} />
        </div>
      )}

      {investigation && (
        <div className="modal-backdrop" onClick={() => setInvestigation(null)}>
          <div className="modal admin-modal" onClick={(event) => event.stopPropagation()}>
            <div className="section-heading">
              <div>
                <h3>User Investigation</h3>
                <p className="section-subtitle">Reported user profile, history, and admin decision controls.</p>
              </div>
              <button type="button" className="link-button" onClick={() => setInvestigation(null)}>Close</button>
            </div>

            {investigation.loading ? <Loading /> : investigation.details && (
              <>
                <div className="detail-meta-row">
                  <strong>{investigation.details.student.name}</strong>
                  <StatusBadge status={investigation.details.student.isBlocked ? "blocked" : "active"} />
                </div>
                <div className="detail-grid">
                  <p><strong>Full name:</strong> {investigation.details.student.name}</p>
                  <p><strong>User ID:</strong> {investigation.details.student.id}</p>
                  <p><strong>Email:</strong> {investigation.details.student.email ? <a href={`mailto:${investigation.details.student.email}`}>{investigation.details.student.email}</a> : "Not provided"}</p>
                  <p><strong>Mobile:</strong> {investigation.details.student.phone ? <a href={`tel:${investigation.details.student.phone}`}>{investigation.details.student.phone}</a> : "Not provided"}</p>
                  <p><strong>University:</strong> {investigation.details.student.university || "Not provided"}</p>
                  <p><strong>Registered:</strong> {formatDate(investigation.details.student.createdAt)}</p>
                </div>
                {investigation.details.student.bio && <p className="muted">Bio: {investigation.details.student.bio}</p>}
                {investigation.details.student.isBlocked && <p className="muted">Block reason: {investigation.details.student.blockReason || "Not provided"} · Blocked {formatDate(investigation.details.student.blockedAt)}</p>}

                <div className="detail-section">
                  <h4>Contact for Clarification</h4>
                  <div className="card-actions">
                    {investigation.details.student.email && (
                      <a className="secondary-button" href={`mailto:${investigation.details.student.email}?subject=ResourceLoop%20report%20clarification`}>Email User</a>
                    )}
                    {investigation.details.student.phone && (
                      <a className="secondary-button" href={`tel:${investigation.details.student.phone}`}>Call User</a>
                    )}
                  </div>
                  <label className="field report-note-field">
                    <span>Clarification note (optional)</span>
                    <input value={contactNote} onChange={(e) => setContactNote(e.target.value)} maxLength={500} placeholder="Record why clarification was requested" />
                  </label>
                  <div className="card-actions">
                    <button type="button" className="secondary-button" disabled={busyId === investigation.report._id} onClick={() => handleContact("email")}>
                      {busyId === investigation.report._id ? "Saving..." : "Record Email Contact"}
                    </button>
                    {investigation.details.student.phone && (
                      <button type="button" className="secondary-button" disabled={busyId === investigation.report._id} onClick={() => handleContact("phone")}>
                        Record Call Contact
                      </button>
                    )}
                  </div>
                </div>

                <div className="detail-section">
                  <h4>Listed Resources ({investigation.details.resources.length})</h4>
                  {investigation.details.resources.length === 0 ? <p className="muted">No listed resources.</p> : (
                    <ul className="activity-list">
                      {investigation.details.resources.map((item) => (
                        <li key={item._id} className="activity-item">
                          <span>{item.title} · {item.category}{item.isArchived ? " · Archived" : ""}</span>
                          <StatusBadge status={item.isArchived ? "archived" : item.availability} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="detail-section">
                  <h4>Borrowing & Transaction History ({investigation.details.borrowings.length})</h4>
                  {investigation.details.borrowings.length === 0 ? <p className="muted">No borrowing history.</p> : (
                    <ul className="activity-list">
                      {investigation.details.borrowings.map((item) => (
                        <li key={item._id} className="activity-item">
                          <span>{item.resource?.title || "Resource"} · {formatDate(item.createdAt)}</span>
                          <StatusBadge status={item.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="detail-section">
                  <h4>Previous Reports Against User ({investigation.details.reportsAgainst?.length || 0})</h4>
                  {!investigation.details.reportsAgainst?.length ? <p className="muted">No previous reports against this user.</p> : (
                    <ul className="activity-list">
                      {investigation.details.reportsAgainst.map((item) => (
                        <li key={item._id} className="activity-item">
                          <span>{item.resource?.title || "Resource"} · {item.reason} · {formatDate(item.createdAt)}</span>
                          <StatusBadge status={item.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="detail-section">
                  <h4>Admin Decision</h4>
                  <p className="muted">Reports never block users automatically. Decide whether to dismiss this report, request clarification, or block the account.</p>
                  {!investigation.details.student.isBlocked && (
                    <label className="field report-note-field">
                      <span>Block reason (optional)</span>
                      <input value={blockReason} onChange={(e) => setBlockReason(e.target.value)} maxLength={500} placeholder="Record the reason for blocking" />
                    </label>
                  )}
                  <div className="card-actions">
                    <button type="button" className="secondary-button" disabled={busyId === investigation.report._id} onClick={() => act(investigation.report._id, "dismissed")}>
                      Dismiss Report
                    </button>
                    <button
                      type="button"
                      className={investigation.details.student.isBlocked ? "primary-button" : "danger-button"}
                      disabled={busyId === investigation.report._id}
                      onClick={() => handleBlock(!investigation.details.student.isBlocked)}
                    >
                      {busyId === investigation.report._id ? "Processing..." : investigation.details.student.isBlocked ? "Unblock User" : "Block User"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminReportsPage;
