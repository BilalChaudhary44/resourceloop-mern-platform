import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import "./App.css";
import {
  TOKEN_KEY,
  checkBackend,
  clearToken,
  getMe,
  getToken,
  getUnreadNotificationCount,
  logoutUser
} from "./services/api";
import AuthPage from "./components/AuthPage";
import AdminPanel from "./components/AdminPanel";
import { isAuthLinkMode, parseAuthLink } from "./utils/authLink";
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const ExplorePage = lazy(() => import("./pages/ExplorePage"));
const ListingsPage = lazy(() => import("./pages/ListingsPage"));
const RequestsPage = lazy(() => import("./pages/RequestsPage"));
const BorrowingsPage = lazy(() => import("./pages/BorrowingsPage"));
const ReviewsPage = lazy(() => import("./pages/ReviewsPage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", title: "Dashboard", subtitle: "Welcome to your ResourceLoop workspace." },
  { id: "explore", label: "Explore Items", title: "Explore Items", subtitle: "Find resources shared by students." },
  { id: "listings", label: "My Listings", title: "My Listings", subtitle: "Manage the resources you listed." },
  { id: "requests", label: "Borrow Requests", title: "Borrow Requests", subtitle: "Handle incoming and outgoing requests." },
  { id: "borrowings", label: "My Borrowings", title: "My Borrowings", subtitle: "Track resources you borrowed." },
  { id: "reviews", label: "Reviews", title: "Reviews", subtitle: "Feedback from completed exchanges." },
  { id: "notifications", label: "Notifications", title: "Notifications", subtitle: "Updates about your requests, returns and reviews." },
  { id: "profile", label: "Profile", title: "My Profile", subtitle: "Manage your account and view your activity." }
];

function App() {
  const [backendStatus, setBackendStatus] = useState("Checking...");
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(getToken()));
  const [page, setPage] = useState("dashboard");
  const [refreshKey, setRefreshKey] = useState(0);
  const [openAddSignal, setOpenAddSignal] = useState(0);
  const [prefillRequestId, setPrefillRequestId] = useState("");
  const [toast, setToast] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const authVersionRef = useRef(0);

  const notify = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  const bump = useCallback(() => {
    setRefreshKey((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;

    const syncAuth = () => {
      const version = ++authVersionRef.current;
      if (!getToken()) {
        setUser(null);
        setAuthLoading(false);
        return;
      }

      getMe()
        .then((data) => {
          if (active && authVersionRef.current === version) setUser(data.user);
        })
        .catch(() => {
          if (active && authVersionRef.current === version) {
            clearToken();
            setUser(null);
          }
        })
        .finally(() => {
          if (active && authVersionRef.current === version) setAuthLoading(false);
        });
    };

    checkBackend()
      .then((data) => setBackendStatus(data.message))
      .catch(() => setBackendStatus("Backend Disconnected"));

    syncAuth();

    const onStorage = (event) => {
      if (event.key === TOKEN_KEY) syncAuth();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let active = true;
    if (!user || user.role === "admin") {
      setUnreadCount(0);
      return () => { active = false; };
    }

    getUnreadNotificationCount()
      .then((data) => {
        if (active) setUnreadCount(data.unreadCount || 0);
      })
      .catch(() => {
        if (active) setUnreadCount(0);
      });

    return () => { active = false; };
  }, [user, refreshKey]);

  const navigate = (nextPage, options = {}) => {
    setPage(nextPage);
    if (options.openAdd) setOpenAddSignal((value) => value + 1);
    if (options.requestId !== undefined) setPrefillRequestId(options.requestId);
  };

  const handleAuthenticated = (loggedInUser) => {
    authVersionRef.current += 1;
    setUser(loggedInUser);
    setPage("dashboard");
    bump();
  };

  const handleLogout = async () => {
    authVersionRef.current += 1;
    try {
      const data = await logoutUser();
      notify("success", data.message);
    } catch (error) {
      notify("error", error.message);
    } finally {
      clearToken();
      setUser(null);
      setPage("dashboard");
    }
  };

  const toastElement = toast && (
    <div className={`toast toast-${toast.type}`}>
      <span>{toast.message}</span>
      <button type="button" onClick={() => setToast(null)}>✕</button>
    </div>
  );

  const authLink = parseAuthLink(window.location.search);
  const isAuthLinkActive = isAuthLinkMode(authLink.mode);

  if (authLoading && !isAuthLinkActive) {
    return <div className="loading-screen">Loading ResourceLoop...</div>;
  }

  if (!user || isAuthLinkActive) {
    return (
      <>
        {toastElement}
        <AuthPage
          onAuthenticated={handleAuthenticated}
          onAuthLinkComplete={bump}
          notify={notify}
          backendStatus={backendStatus}
        />
      </>
    );
  }

  if (user.role === "admin") {
    return (
      <>
        {toastElement}
        <AdminPanel user={user} notify={notify} onLogout={handleLogout} />
      </>
    );
  }

  const activeNav = NAV_ITEMS.find((item) => item.id === page) || NAV_ITEMS[0];

  return (
    <div className="app admin-app">
      {toastElement}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">R</div>
          <h2>ResourceLoop</h2>
        </div>

        <p className="menu-label">MAIN MENU</p>

          <nav className="navigation">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`nav-link ${page === item.id ? "active" : ""}`}
                onClick={() => navigate(item.id)}
              >
                <span>{item.label}</span>
                {item.id === "notifications" && unreadCount > 0 && <span className="nav-badge">{unreadCount}</span>}
              </button>
            ))}
          </nav>

        <div className="sidebar-bottom">
          <div className="user-avatar">
            {user.avatar ? <img src={user.avatar} alt="" /> : user.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <strong>{user.name}</strong>
            <p>{user.university}</p>
          </div>
        </div>
        <button type="button" className="logout-button" onClick={handleLogout}>
          Logout
        </button>
      </aside>

      <main className="main-content">
        <header className="topbar admin-topbar">
          <div>
            <p className="topbar-eyebrow">Student Workspace</p>
            <h1>{activeNav.title}</h1>
            <p>{activeNav.subtitle}</p>
          </div>
          <div className="topbar-profile">
            <span className="topbar-profile-name">{user.name}</span>
            <span className="topbar-profile-role">Student</span>
          </div>
        </header>

        <Suspense fallback={<div className="loading-screen">Loading...</div>}>
        {page === "dashboard" && (
          <DashboardPage
            user={user}
            refreshKey={refreshKey}
            onNavigate={navigate}
            notify={notify}
          />
        )}
        {page === "explore" && (
          <ExplorePage
            user={user}
            refreshKey={refreshKey}
            bump={bump}
            notify={notify}
          />
        )}
        {page === "listings" && (
          <ListingsPage
            refreshKey={refreshKey}
            bump={bump}
            openAddSignal={openAddSignal}
            notify={notify}
          />
        )}
        {page === "requests" && (
          <RequestsPage refreshKey={refreshKey} bump={bump} notify={notify} />
        )}
        {page === "borrowings" && (
          <BorrowingsPage
            refreshKey={refreshKey}
            bump={bump}
            notify={notify}
            onNavigate={navigate}
          />
        )}
          {page === "reviews" && (
            <ReviewsPage
              refreshKey={refreshKey}
              bump={bump}
              notify={notify}
              prefillRequestId={prefillRequestId}
            />
          )}
          {page === "notifications" && (
            <NotificationsPage refreshKey={refreshKey} bump={bump} notify={notify} />
          )}
          {page === "profile" && (
            <ProfilePage
              user={user}
              refreshKey={refreshKey}
              bump={bump}
              notify={notify}
              onUserUpdate={setUser}
            />
          )}
        </Suspense>
      </main>
    </div>
  );
}

export default App;
