import { useEffect, useState } from "react";
import { getAdminStudent, getAdminStudents } from "../../services/api";
import { EmptyState, Loading, Pagination, StatusBadge } from "../../components/Ui";
import { formatDate } from "../../utils/format";

const AdminStudentsPage = ({ refreshKey, notify }) => {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [students, setStudents] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [details, setDetails] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getAdminStudents({ q: search, page })
      .then((data) => {
        if (active) {
          setStudents(data.students);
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
  }, [search, page, refreshKey, notify]);

  const handleSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setSearch(query.trim());
  };

  const openDetails = async (student) => {
    try {
      const data = await getAdminStudent(student.id);
      setDetails(data);
    } catch (error) {
      notify("error", error.message);
    }
  };

  return (
    <div className="admin-page">
      <form onSubmit={handleSearch} className="content-card admin-search-card">
        <div className="admin-search-field">
          <label htmlFor="admin-student-search">Search Students</label>
          <div className="admin-search-control">
            <svg className="admin-search-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.8" />
              <path d="m13.5 13.5 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <input id="admin-student-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or email..." />
          </div>
        </div>
        <div className="admin-search-actions">
          <button type="submit" className="primary-button dark-button admin-search-submit">Search</button>
          <button type="button" className="secondary-button admin-search-reset" onClick={() => { setQuery(""); setSearch(""); setPage(1); }} disabled={!query && !search}>Reset</button>
        </div>
      </form>

      {error ? <div className="content-card"><EmptyState icon="!" title="Could not load students" description={error} /></div> : loading ? <Loading /> : students.length === 0 ? (
        <div className="content-card">
          <EmptyState icon="S" title="No students found" description="Registered students will appear here." />
        </div>
      ) : (
        <div className="content-card">
          <div className="section-heading">
            <div>
              <h3>Registered Students</h3>
              <p className="section-subtitle">View student profiles and their platform activity.</p>
            </div>
            <span className="count-pill">{meta?.totalItems ?? students.length} students</span>
          </div>
          <ul className="activity-list">
            {students.map((student) => (
              <li key={student.id} className="request-item admin-list-item">
                <div className="request-info">
                  <strong>{student.name}</strong>
                  <p className="muted">{student.email} · {student.university || "University not provided"}</p>
                  <p className="muted">Joined {formatDate(student.createdAt)} · {student.resourcesListed} resources · {student.activeBorrowings} active · {student.completedBorrowings} completed</p>
                </div>
                <div className="card-actions">
                  <button type="button" className="secondary-button" onClick={() => openDetails(student)}>View Details</button>
                </div>
              </li>
            ))}
          </ul>
          <Pagination meta={meta} onPageChange={setPage} />
        </div>
      )}

      {details && (
        <div className="modal-backdrop" onClick={() => setDetails(null)}>
          <div className="modal admin-modal" onClick={(event) => event.stopPropagation()}>
            <div className="section-heading">
              <div>
                <h3>{details.student.name}</h3>
                <p className="section-subtitle">{details.student.email} · {details.student.university || "University not provided"}</p>
              </div>
              <button type="button" className="link-button" onClick={() => setDetails(null)}>Close</button>
            </div>
            <p className="muted">Registered: {formatDate(details.student.createdAt)}</p>

            <div className="detail-section">
              <h4>Listed Resources ({details.resources.length})</h4>
              {details.resources.length === 0 ? <p className="muted">No resources listed.</p> : (
                <ul className="activity-list">
                  {details.resources.map((resource) => (
                    <li key={resource._id} className="activity-item">
                      <div>
                        <p>{resource.title}</p>
                        <span className="muted">{resource.category} · {formatDate(resource.createdAt)}</span>
                      </div>
                      <StatusBadge status={resource.availability} />
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="detail-section">
              <h4>Borrowing Activity ({details.borrowings.length})</h4>
              {details.borrowings.length === 0 ? <p className="muted">No borrowing activity.</p> : (
                <ul className="activity-list">
                  {details.borrowings.map((item) => (
                    <li key={item._id} className="activity-item">
                      <div>
                        <p>{item.resource?.title || "Removed resource"}</p>
                        <span className="muted">{item.borrower?.name} → {item.owner?.name} · {formatDate(item.createdAt)}</span>
                      </div>
                      <StatusBadge status={item.status} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminStudentsPage;
