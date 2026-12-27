import { useEffect, useState } from "react";
import { getDashboard, getMyResources } from "../services/api";
import { EmptyState, Loading, StatusBadge } from "../components/Ui";

const DashboardPage = ({ user, refreshKey, onNavigate, notify }) => {
  const [data, setData] = useState(null);
  const [myResources, setMyResources] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all([getDashboard(), getMyResources()])
      .then(([dashboard, listings]) => {
        if (!active) return;
        setData(dashboard);
        setMyResources(listings.resources);
      })
      .catch((error) => {
        if (active) notify("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [refreshKey, notify]);

  if (loading) return <Loading />;

  const stats = data?.stats || {};
  const activity = data?.recentActivity || [];

  return (
    <div className="admin-page">
      <section className="welcome-section">
        <div>
          <h2>Hi {user.name.split(" ")[0]}, share resources and help each other.</h2>
          <p>Borrow and lend books, notes and tools within your university community.</p>
        </div>
        <button className="primary-button" onClick={() => onNavigate("listings", { openAdd: true })}>
          + Add New Item
        </button>
      </section>

      <section className="stats-grid">
        <div className="stat-card">
          <span>Total Resources</span>
          <h2>{stats.totalResources ?? 0}</h2>
          <p>Resources listed by students</p>
        </div>
        <div className="stat-card">
          <span>Available Resources</span>
          <h2>{stats.availableResources ?? 0}</h2>
          <p>Ready to borrow right now</p>
        </div>
        <div className="stat-card">
          <span>Pending Requests</span>
          <h2>{stats.pendingRequests ?? 0}</h2>
          <p>Awaiting your response</p>
        </div>
        <div className="stat-card">
          <span>Active Borrowings</span>
          <h2>{stats.activeBorrowings ?? 0}</h2>
          <p>Items you currently have</p>
        </div>
      </section>

      <section className="content-grid">
        <div className="content-card">
          <div className="section-heading">
            <div>
              <h3>Recent Activity</h3>
              <p className="section-subtitle">Your latest borrowing and lending updates.</p>
            </div>
            <span className="count-pill">{activity.length} updates</span>
          </div>
          {activity.length === 0 ? (
            <EmptyState icon="-" title="No activity yet" description="Your real borrowing and lending activity will appear here." />
          ) : (
            <ul className="dashboard-list">
              {activity.map((item, index) => (
                <li key={`${item.type}-${item.message}-${index}`} className="dashboard-row">
                  <span className="dashboard-row-icon">{item.status === "pending" ? "!" : "•"}</span>
                  <div className="dashboard-row-body">
                    <p>{item.message}</p>
                    <span className="muted">{new Date(item.date).toLocaleString()}</span>
                  </div>
                  <StatusBadge status={item.status} />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="content-card">
          <div className="section-heading">
            <div>
              <h3>My Resources</h3>
              <p className="section-subtitle">A quick look at what you have listed.</p>
            </div>
            <button type="button" className="link-button" onClick={() => onNavigate("listings")}>View all</button>
          </div>
          {myResources.length === 0 ? (
            <EmptyState icon="+" title="No resources listed" description="Add your first item to start sharing with students." />
          ) : (
            <ul className="dashboard-list">
              {myResources.slice(0, 5).map((resource) => (
                <li key={resource._id} className="dashboard-row">
                  <span className="dashboard-row-icon">{resource.category.charAt(0)}</span>
                  <div className="dashboard-row-body">
                    <p>{resource.title}</p>
                    <span className="muted">{resource.category} · {resource.condition}</span>
                  </div>
                  <StatusBadge status={resource.availability} />
                </li>
              ))}
            </ul>
          )}
          {myResources.length > 5 && (
            <button type="button" className="link-button dashboard-more" onClick={() => onNavigate("listings")}>
              +{myResources.length - 5} more listings
            </button>
          )}
        </div>
      </section>

      <section className="content-card dashboard-account">
        <div className="dashboard-account-avatar">
          {user.avatar ? <img src={user.avatar} alt="" /> : user.name.charAt(0).toUpperCase()}
        </div>
        <div className="dashboard-account-info">
          <div className="dashboard-account-head">
            <h3>{user.name}</h3>
            <span className="category-tag">Student</span>
          </div>
          <div className="dashboard-account-meta">
            <span>{user.email}</span>
            <span>{user.university}</span>
          </div>
        </div>
        <button type="button" className="secondary-button" onClick={() => onNavigate("profile")}>
          Edit Profile
        </button>
      </section>
    </div>
  );
};

export default DashboardPage;
