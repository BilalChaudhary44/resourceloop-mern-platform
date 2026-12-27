import { useEffect, useState } from "react";
import {
  acceptRequest,
  confirmReturn,
  getIncomingRequests,
  getOutgoingRequests,
  rejectRequest
} from "../services/api";
import { EmptyState, Loading, StatusBadge } from "../components/Ui";
import { formatDateTime } from "../utils/format";

const statusHelp = {
  pending: "Waiting for owner decision.",
  approved: "Approved. Waiting for borrower to confirm handover.",
  active: "Item handed over. Borrowing is active.",
  return_pending: "Borrower requested return. Waiting for owner confirmation.",
  returned: "Borrowing completed.",
  rejected: "Request rejected."
};

const line = (label, value) => (value ? <div>{label}: {formatDateTime(value)}</div> : null);

const RequestList = ({ requests, direction, onAction, busyId }) => (
  requests.length === 0 ? (
    <EmptyState
      icon="◈"
      title={`No ${direction} requests`}
      description={`Borrow requests you ${direction} will appear here.`}
    />
  ) : (
    <ul className="activity-list">
      {requests.map((item) => (
        <li key={item._id} className="request-item">
          <div className="request-info">
            <div className="section-heading">
              <strong>{item.resource?.title || "Removed resource"}</strong>
              <StatusBadge status={item.status} />
            </div>
            <p className="muted">
              {direction === "incoming" ? "Requested by" : "Owner"}:{" "}
              {direction === "incoming" ? item.borrower?.name : item.owner?.name}
            </p>
            {item.message && <p className="request-message">"{item.message}"</p>}
            <p className="muted">{statusHelp[item.status]}</p>
            <div className="muted">
              {line("Requested", item.createdAt)}
              {line("Approved", item.approvedAt)}
              {line("Handover confirmed", item.receivedAt)}
              {line("Return requested", item.returnRequestedAt)}
              {line("Return confirmed", item.returnedAt || item.completedAt)}
            </div>
          </div>
          {direction === "incoming" && item.status === "pending" && (
            <div className="card-actions">
              <button
                type="button"
                className="primary-button dark-button"
                disabled={busyId === item._id}
                onClick={() => onAction(acceptRequest, item._id, "Approve this request? The item will be reserved for handover.")}
              >
                Accept
              </button>
              <button
                type="button"
                className="secondary-button"
                disabled={busyId === item._id}
                onClick={() => onAction(rejectRequest, item._id, "Reject this request?")}
              >
                Reject
              </button>
            </div>
          )}
          {direction === "incoming" && item.status === "return_pending" && (
            <div className="card-actions">
              <button
                type="button"
                className="primary-button dark-button"
                disabled={busyId === item._id}
                onClick={() => onAction(confirmReturn, item._id, "Confirm you physically received this item back?")}
              >
                {busyId === item._id ? "Updating..." : "Confirm Return Received"}
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
);

const RequestsPage = ({ refreshKey, bump, notify }) => {
  const [tab, setTab] = useState("incoming");
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all([getIncomingRequests(), getOutgoingRequests()])
      .then(([incomingData, outgoingData]) => {
        if (!active) return;
        setIncoming(incomingData.requests);
        setOutgoing(outgoingData.requests);
      })
      .catch((error) => {
        if (active) notify("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [refreshKey, notify]);

  const handleAction = async (action, id, confirmText) => {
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
          <h2>Borrow Requests</h2>
          <p className="muted">Review requests for your items and track the ones you sent.</p>
        </div>
      </div>

      <div className="auth-tabs page-tabs">
        <button
          type="button"
          className={tab === "incoming" ? "active" : ""}
          onClick={() => setTab("incoming")}
        >
          Incoming ({incoming.length})
        </button>
        <button
          type="button"
          className={tab === "outgoing" ? "active" : ""}
          onClick={() => setTab("outgoing")}
        >
          Outgoing ({outgoing.length})
        </button>
      </div>

      {loading ? (
        <Loading />
      ) : (
        <div className="content-card">
          <div className="section-heading">
            <div>
              <h3>{tab === "incoming" ? "Incoming Requests" : "Outgoing Requests"}</h3>
              <p className="section-subtitle">
                {tab === "incoming"
                  ? "Students who asked to borrow your resources."
                  : "Requests you sent to other students."}
              </p>
            </div>
            <span className="count-pill">{(tab === "incoming" ? incoming : outgoing).length} requests</span>
          </div>
          <RequestList
            requests={tab === "incoming" ? incoming : outgoing}
            direction={tab}
            onAction={handleAction}
            busyId={busyId}
          />
        </div>
      )}
    </div>
  );
};

export default RequestsPage;
