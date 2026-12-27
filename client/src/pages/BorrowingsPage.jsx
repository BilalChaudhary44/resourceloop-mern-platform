import { useEffect, useState } from "react";
import { confirmReceived, getMyBorrowings, getOutgoingRequests, requestReturn } from "../services/api";
import { EmptyState, Loading, StatusBadge } from "../components/Ui";
import { formatDateTime } from "../utils/format";

const statusHelp = {
  approved: "Confirm when you receive the item",
  active: "Request return when you hand it back",
  return_pending: "Waiting for owner to confirm return",
  returned: "Completed"
};

const dates = (item) => [
  ["Approved", item.approvedAt],
  ["Handover", item.receivedAt],
  ["Return asked", item.returnRequestedAt],
  ["Returned", item.returnedAt || item.completedAt]
].filter(([, value]) => value);

const BorrowingCard = ({ item, busyId, runAction, onNavigate, history = false }) => (
  <li className="borrowing-card">
    {item.resource?.image && (
      <img
        className="borrowing-thumb"
        src={`${import.meta.env.VITE_API_URL}${item.resource.image}`}
        alt=""
        loading="lazy"
      />
    )}
    <div className="borrowing-body">
      <div className="borrowing-head">
        <strong className="borrowing-title">{item.resource?.title || "Removed resource"}</strong>
        <StatusBadge status={item.status} />
      </div>
      <p className="borrowing-sub">
        Owner: {item.owner?.name || "Student"}
        {item.owner?.university ? ` · ${item.owner.university}` : ""}
      </p>
      <p className="borrowing-hint">{statusHelp[item.status]}</p>
      {dates(item).length > 0 && (
        <div className="borrowing-dates">
          {dates(item).map(([label, value]) => (
            <span key={label} className="borrowing-date">{label}: {formatDateTime(value)}</span>
          ))}
        </div>
      )}
    </div>
    <div className="borrowing-action">
      {!history && item.status === "approved" && (
        <button
          type="button"
          className="primary-button dark-button"
          disabled={busyId === item._id}
          onClick={() => runAction(item._id, confirmReceived, "Confirm you physically received this item?")}
        >
          {busyId === item._id ? "Updating..." : "Confirm Received"}
        </button>
      )}
      {!history && item.status === "active" && (
        <button
          type="button"
          className="primary-button dark-button"
          disabled={busyId === item._id}
          onClick={() => runAction(item._id, requestReturn, "Request return for this item? The owner will need to confirm physical return.")}
        >
          {busyId === item._id ? "Updating..." : "Request Return"}
        </button>
      )}
      {!history && item.status === "return_pending" && <span className="borrowing-wait">Awaiting owner</span>}
      {history && (
        <button type="button" className="secondary-button" onClick={() => onNavigate("reviews", { requestId: item._id })}>
          Write Review
        </button>
      )}
    </div>
  </li>
);

const BorrowingsPage = ({ refreshKey, bump, notify, onNavigate }) => {
  const [active, setActive] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let activeFetch = true;
    setLoading(true);

    Promise.all([getMyBorrowings(), getOutgoingRequests()])
      .then(([borrowings, outgoing]) => {
        if (!activeFetch) return;
        setActive(borrowings.requests);
        setHistory(outgoing.requests.filter((item) => item.status === "returned"));
      })
      .catch((error) => {
        if (activeFetch) notify("error", error.message);
      })
      .finally(() => {
        if (activeFetch) setLoading(false);
      });

    return () => { activeFetch = false; };
  }, [refreshKey, notify]);

  const runAction = async (id, action, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusyId(id);
    try {
      const data = await action(id);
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
      <div className="page-header-row">
        <div>
          <h2>My Borrowings</h2>
          <p className="muted">Resources you requested, received, and returned.</p>
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <>
          <div className="content-card">
            <div className="section-heading">
              <div>
                <h3>Current Borrowings</h3>
                <p className="section-subtitle">Items you are borrowing right now.</p>
              </div>
              <span className="count-pill">{active.length} items</span>
            </div>
            {active.length === 0 ? (
              <EmptyState
                icon="◈"
                title="No current borrowings"
                description="Approved and active borrowings will appear here."
              />
            ) : (
              <ul className="borrowing-list">
                {active.map((item) => (
                  <BorrowingCard key={item._id} item={item} busyId={busyId} runAction={runAction} />
                ))}
              </ul>
            )}
          </div>

          <div className="content-card">
            <div className="section-heading">
              <div>
                <h3>Returned History</h3>
                <p className="section-subtitle">Completed exchanges you can review.</p>
              </div>
              <span className="count-pill">{history.length} completed</span>
            </div>
            {history.length === 0 ? (
              <EmptyState
                icon="◈"
                title="No completed borrowings yet"
                description="Returned resources will appear here and can be reviewed."
              />
            ) : (
              <ul className="borrowing-list">
                {history.map((item) => (
                  <BorrowingCard key={item._id} item={item} busyId={busyId} history onNavigate={onNavigate} />
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default BorrowingsPage;
