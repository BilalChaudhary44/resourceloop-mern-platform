import { lazy, Suspense, useCallback, useState } from "react";

const AdminDashboardPage = lazy(() => import("../pages/admin/AdminDashboardPage"));
const AdminStudentsPage = lazy(() => import("../pages/admin/AdminStudentsPage"));
const AdminResourcesPage = lazy(() => import("../pages/admin/AdminResourcesPage"));
const AdminBorrowingsPage = lazy(() => import("../pages/admin/AdminBorrowingsPage"));
const AdminReviewsPage = lazy(() => import("../pages/admin/AdminReviewsPage"));
const AdminReportsPage = lazy(() => import("../pages/admin/AdminReportsPage"));

const ADMIN_NAV = [
  { id: "dashboard", label: "Dashboard", title: "Admin Dashboard", subtitle: "Overview of platform activity and key metrics." },
  { id: "students", label: "Students", title: "Students", subtitle: "Manage and review registered student accounts." },
  { id: "resources", label: "Resources", title: "Resources", subtitle: "Review listings and moderate shared resources." },
  { id: "borrowings", label: "Borrowings", title: "Borrowings", subtitle: "Track borrow requests across the platform." },
  { id: "reviews", label: "Reviews", title: "Reviews", subtitle: "Monitor feedback and remove inappropriate reviews." },
  { id: "reports", label: "Reports", title: "Reports", subtitle: "Handle resource reports submitted by students." }
];

const AdminPanel = ({ user, notify, onLogout }) => {
  const [page, setPage] = useState("dashboard");
  const [refreshKey, setRefreshKey] = useState(0);

  const bump = useCallback(() => {
    setRefreshKey((value) => value + 1);
  }, []);

  const activeNav = ADMIN_NAV.find((item) => item.id === page) || ADMIN_NAV[0];

  return (
    <div className="app admin-app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">R</div>
          <div>
            <h2>ResourceLoop</h2>
            <span className="admin-role-tag">ADMIN PANEL</span>
          </div>
        </div>

        <p className="menu-label">ADMINISTRATION</p>

        <nav className="navigation">
          {ADMIN_NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-link ${page === item.id ? "active" : ""}`}
              onClick={() => setPage(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="user-avatar">{user.avatar ? <img src={user.avatar} alt="" /> : user.name.charAt(0).toUpperCase()}</div>
          <div>
            <strong>{user.name}</strong>
            <p>Administrator</p>
          </div>
        </div>
        <button type="button" className="logout-button" onClick={onLogout}>
          Logout
        </button>
      </aside>

      <main className="main-content">
        <header className="topbar admin-topbar">
          <div>
            <p className="topbar-eyebrow">ResourceLoop Admin</p>
            <h1>{activeNav.title}</h1>
            <p>{activeNav.subtitle}</p>
          </div>
          <div className="topbar-profile">
            <span className="topbar-profile-name">{user.name}</span>
            <span className="topbar-profile-role">Admin</span>
          </div>
        </header>

        <Suspense fallback={<div className="loading-screen">Loading...</div>}>
          {page === "dashboard" && <AdminDashboardPage refreshKey={refreshKey} notify={notify} />}
          {page === "students" && <AdminStudentsPage refreshKey={refreshKey} notify={notify} />}
          {page === "resources" && <AdminResourcesPage refreshKey={refreshKey} bump={bump} notify={notify} />}
          {page === "borrowings" && <AdminBorrowingsPage refreshKey={refreshKey} notify={notify} />}
          {page === "reviews" && <AdminReviewsPage refreshKey={refreshKey} bump={bump} notify={notify} />}
          {page === "reports" && <AdminReportsPage refreshKey={refreshKey} bump={bump} notify={notify} />}
        </Suspense>
      </main>
    </div>
  );
};

export default AdminPanel;
