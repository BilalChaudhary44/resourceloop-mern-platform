import { useEffect, useState } from "react";
import { createReview, getCompletedBorrowings, getReviews } from "../services/api";
import { EmptyState, Loading } from "../components/Ui";
import { formatDate } from "../utils/format";

const RATING_LABELS = ["", "Poor", "Fair", "Good", "Very Good", "Excellent"];

const Stars = ({ value }) => (
  <span className="review-stars" aria-label={`${value} out of 5 stars`}>
    {"★".repeat(value).split("").map((_, i) => <span key={`on-${i}`} className="star-on">★</span>)}
    {"☆".repeat(5 - value).split("").map((_, i) => <span key={`off-${i}`} className="star-off">☆</span>)}
  </span>
);

const average = (items) => {
  if (!items.length) return "—";
  return (items.reduce((sum, item) => sum + item.rating, 0) / items.length).toFixed(1);
};

const ReviewCard = ({ review, label }) => (
  <li className="review-card">
    <div className="review-avatar">{review.reviewer?.name?.charAt(0).toUpperCase() || "?"}</div>
    <div className="review-body">
      <div className="review-head">
        <div>
          <strong>{review.reviewer?.name || "Student"}</strong>
          <span className="review-role">{label}</span>
        </div>
        <Stars value={review.rating} />
      </div>
      <p className="review-resource">{review.resource?.title || "Removed resource"}</p>
      <p className="review-comment">"{review.comment}"</p>
      <span className="review-date">{formatDate(review.createdAt)}</span>
    </div>
  </li>
);

const ReviewsPage = ({ refreshKey, bump, notify, prefillRequestId }) => {
  const [written, setWritten] = useState([]);
  const [received, setReceived] = useState([]);
  const [eligible, setEligible] = useState([]);
  const [form, setForm] = useState({ requestId: "", rating: 5, comment: "" });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all([getReviews(), getCompletedBorrowings()])
      .then(([reviewsData, completedData]) => {
        if (!active) return;
        setWritten(reviewsData.written);
        setReceived(reviewsData.received);
        setEligible(completedData.requests);
        setForm((current) => ({
          ...current,
          requestId: prefillRequestId || current.requestId || completedData.requests[0]?._id || ""
        }));
      })
      .catch((error) => {
        if (active) notify("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [refreshKey, prefillRequestId, notify]);

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);

    try {
      const data = await createReview({
        requestId: form.requestId,
        rating: Number(form.rating),
        comment: form.comment
      });
      notify("success", data.message);
      setForm({ requestId: "", rating: 5, comment: "" });
      bump();
    } catch (error) {
      notify("error", error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-page">
      <div className="page-header-row">
        <div>
          <h2>Reviews</h2>
          <p className="muted">Feedback shared after completed borrowings.</p>
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <>
          <section className="stats-grid review-stats-grid">
            <div className="stat-card">
              <span>Reviews Received</span>
              <h2>{received.length}</h2>
              <p>Feedback from other students</p>
            </div>
            <div className="stat-card">
              <span>Reviews Written</span>
              <h2>{written.length}</h2>
              <p>Feedback you shared</p>
            </div>
            <div className="stat-card">
              <span>Average Rating</span>
              <h2>{average([...received, ...written])}</h2>
              <p>Across all your reviews</p>
            </div>
          </section>

          <div className="content-card form-card review-compose">
            <div className="section-heading">
              <div>
                <h3>Write a Review</h3>
                <p className="section-subtitle">Share your experience with a completed exchange.</p>
              </div>
              <span className="review-badge">Completed borrowings only</span>
            </div>
            {eligible.length === 0 ? (
              <EmptyState
                icon="★"
                title="Nothing to review yet"
                description="Once you return a borrowed resource, you can leave feedback here."
              />
            ) : (
              <form onSubmit={handleSubmit} className="form">
                <div className="review-form-row">
                  <label className="field">
                    <span>Completed Exchange</span>
                    <select name="requestId" value={form.requestId} onChange={handleChange} required>
                      <option value="">Select a completed borrowing</option>
                      {eligible.map((item) => (
                        <option key={item._id} value={item._id}>
                          {item.resource?.title || "Removed resource"} — owner {item.owner?.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="field">
                    <span>Rating</span>
                    <div className="star-picker">
                      {[1, 2, 3, 4, 5].map((value) => (
                        <button
                          key={value}
                          type="button"
                          className={`star-button ${value <= form.rating ? "star-selected" : ""}`}
                          aria-label={`${value} star${value > 1 ? "s" : ""}`}
                          onClick={() => setForm({ ...form, rating: value })}
                        >
                          ★
                        </button>
                      ))}
                      <span className="star-picker-label">{RATING_LABELS[form.rating]}</span>
                    </div>
                  </div>
                </div>

                <label className="field">
                  <span>Feedback</span>
                  <textarea
                    name="comment"
                    value={form.comment}
                    onChange={handleChange}
                    rows={3}
                    maxLength={1000}
                    placeholder="Share your experience with this exchange"
                    required
                  />
                </label>

                <div className="review-form-actions">
                  <button type="submit" className="primary-button dark-button" disabled={submitting}>
                    {submitting ? "Submitting..." : "Submit Review"}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="content-grid">
            <div className="content-card">
              <div className="section-heading">
                <div>
                  <h3>Reviews About You</h3>
                  <p className="section-subtitle">Average {average(received)} from other students.</p>
                </div>
                <span className="count-pill">{received.length} received</span>
              </div>
              {received.length === 0 ? (
                <EmptyState icon="★" title="No reviews received" description="Reviews from borrowers will appear here." />
              ) : (
                <ul className="review-list">
                  {received.map((review) => <ReviewCard key={review._id} review={review} label="From" />)}
                </ul>
              )}
            </div>

            <div className="content-card">
              <div className="section-heading">
                <div>
                  <h3>Reviews You Wrote</h3>
                  <p className="section-subtitle">Average {average(written)} across your feedback.</p>
                </div>
                <span className="count-pill">{written.length} written</span>
              </div>
              {written.length === 0 ? (
                <EmptyState icon="✎" title="No reviews written" description="Your submitted feedback will appear here." />
              ) : (
                <ul className="review-list">
                  {written.map((review) => <ReviewCard key={review._id} review={review} label="For" />)}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ReviewsPage;
