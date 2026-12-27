import { useEffect, useState } from "react";
import {
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from "../services/api";
import { EmptyState, Loading } from "../components/Ui";
import { formatDateTime } from "../utils/format";

const typeLabels = {
  borrow_request: "Borrow request",
  borrow_accepted: "Request accepted",
  borrow_rejected: "Request rejected",
  resource_returned: "Resource returned",
  review_received: "Review received",
  handover_confirmed: "Item received",
  return_requested: "Return requested",
  return_confirmed: "Return confirmed"
};

const NotificationsPage = ({ refreshKey, bump, notify }) => {
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    getNotifications()
      .then((data) => {
        if (!active) return;
        setItems(data.notifications);
        setUnreadCount(data.unreadCount);
      })
      .catch((error) => {
        if (active) notify("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [refreshKey, notify]);

  const handleRead = async (id) => {
    try {
      await markNotificationRead(id);
      bump();
    } catch (error) {
      notify("error", error.message);
    }
  };

  const handleReadAll = async () => {
    try {
      await markAllNotificationsRead();
      bump();
    } catch (error) {
      notify("error", error.message);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteNotification(id);
      bump();
    } catch (error) {
      notify("error", error.message);
    }
  };

  if (loading) return <Loading />;

  return (
    <div className="admin-page">
      <div className="content-card">
        <div className="section-heading">
          <div>
            <h3>Notifications</h3>
            <p className="section-subtitle">{unreadCount} unread updates</p>
          </div>
        {items.length > 0 && (
          <button type="button" className="secondary-button" onClick={handleReadAll} disabled={unreadCount === 0}>
            Mark all as read
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState icon="◯" title="No notifications" description="Updates about your borrow activity and reviews will appear here." />
      ) : (
        <ul className="activity-list">
          {items.map((item) => (
            <li key={item._id} className={`activity-item notification-item ${item.read ? "" : "notification-unread"}`}>
              <div>
                <p>
                  <strong>{typeLabels[item.type] || "Notification"}:</strong> {item.message}
                </p>
                <span className="muted">{item.resource?.title ? `${item.resource.title} · ` : ""}{formatDateTime(item.createdAt)}</span>
              </div>
              <div className="card-actions">
                {!item.read && (
                  <button type="button" className="link-button" onClick={() => handleRead(item._id)}>
                    Mark read
                  </button>
                )}
                <button type="button" className="danger-link" onClick={() => handleDelete(item._id)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      </div>
    </div>
  );
};

export default NotificationsPage;

