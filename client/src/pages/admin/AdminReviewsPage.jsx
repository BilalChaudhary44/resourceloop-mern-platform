import { useEffect, useState } from "react";
import { deleteAdminReview, getAdminReviews } from "../../services/api";
import { EmptyState, Loading, Pagination, StatusBadge } from "../../components/Ui";
import { formatDate } from "../../utils/format";

const AdminReviewsPage = ({ refreshKey, bump, notify }) => {
  const [reviews, setReviews] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getAdminReviews({ page })
      .then((data) => {
        if (active) {
          setReviews(data.reviews);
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
  }, [page, refreshKey, notify]);

  const handleDelete = async (review) => {
    if (!window.confirm(`Remove the review by ${review.reviewer?.name || "this user"}?`)) return;
    setBusyId(review._id);
    try {
      const data = await deleteAdminReview(review._id);
      notify("success", data.message);
      bump();
    } catch (error) {
      notify("error", error.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-page">
      {error ? <div className="content-card"><EmptyState icon="!" title="Could not load reviews" description={error} /></div> : loading ? <Loading /> : reviews.length === 0 ? (
        <div className="content-card">
          <EmptyState icon="R" title="No reviews yet" description="Reviews submitted after completed borrowings will appear here." />
        </div>
      ) : (
        <div className="content-card">
          <div className="section-heading">
            <div>
              <h3>All Reviews</h3>
              <p className="section-subtitle">Monitor feedback and remove inappropriate content.</p>
            </div>
            <span className="count-pill">{meta?.totalItems ?? reviews.length} reviews</span>
          </div>
          <ul className="activity-list">
            {reviews.map((review) => (
              <li key={review._id} className="request-item admin-list-item">
                <div className="request-info">
                  <div className="item-title-row">
                    <strong>{review.reviewer?.name || "Unknown"} → {review.reviewee?.name || "Unknown"}</strong>
                    <span className="rating">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
                  </div>
                  <p className="muted">{review.resource?.title || "Removed resource"} · {formatDate(review.createdAt)} · Exchange {review.request?.status || "returned"}</p>
                  <p className="request-message">"{review.comment}"</p>
                </div>
                <div className="card-actions">
                  <StatusBadge status={review.request?.status || "returned"} />
                  <button type="button" className="danger-button" disabled={busyId === review._id} onClick={() => handleDelete(review)}>
                    {busyId === review._id ? "Removing..." : "Remove"}
                  </button>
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

export default AdminReviewsPage;
