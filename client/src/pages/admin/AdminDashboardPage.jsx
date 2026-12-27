import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getAdminAnalytics, getAdminStats } from "../../services/api";
import { EmptyState, Loading } from "../../components/Ui";

const STAT_CARDS = [
  { key: "totalStudents", label: "Registered Students", caption: "Total student accounts" },
  { key: "totalResources", label: "Total Resources", caption: "All listed resources" },
  { key: "availableResources", label: "Available Resources", caption: "Ready to borrow" },
  { key: "unavailableResources", label: "Unavailable Resources", caption: "Currently in use" },
  { key: "archivedResources", label: "Archived Resources", caption: "History preserved" },
  { key: "pendingRequests", label: "Pending Requests", caption: "Awaiting owner action" },
  { key: "activeBorrowings", label: "Active Borrowings", caption: "Approved and ongoing" },
  { key: "completedBorrowings", label: "Completed Borrowings", caption: "Successfully returned" },
  { key: "totalReviews", label: "Total Reviews", caption: "Feedback submitted" }
];
const COLORS = ["#065f46", "#10b981", "#f59e0b", "#ef4444", "#3b82f6", "#64748b"];
const prettyLabel = (value) =>
  String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());

const AdminDashboardPage = ({ refreshKey, notify }) => {
  const [stats, setStats] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([getAdminStats(), getAdminAnalytics()])
      .then(([statsData, analyticsData]) => {
        if (!active) return;
        setStats(statsData.stats);
        setAnalytics(analyticsData.analytics);
      })
      .catch((error) => { if (active) notify("error", error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey, notify]);

  if (loading) return <Loading />;
  const isEmpty = stats && STAT_CARDS.every((card) => stats[card.key] === 0);
  const availability = (analytics?.availability || []).filter((item) => item.value > 0);
  const statusDistribution = (analytics?.statusDistribution || []).filter((item) => item.count > 0);

  return (
    <div className="admin-page">
      {isEmpty && (
        <div className="content-card admin-note-card">
          <EmptyState icon="-" title="No platform activity yet" description="Dashboard metrics will appear as students start using ResourceLoop." />
        </div>
      )}

      <section className="stats-grid admin-stats-grid">
        {STAT_CARDS.map((card) => (
          <div key={card.key} className="stat-card admin-stat-card">
            <span>{card.label}</span>
            <h2>{stats?.[card.key] ?? 0}</h2>
            <p>{card.caption}</p>
          </div>
        ))}
      </section>

      {analytics && (
        <div className="chart-grid">
          <div className="content-card chart-card">
            <div className="section-heading"><div><h3>Monthly Registrations</h3><p className="section-subtitle">New student accounts over the last 6 months</p></div></div>
            <div className="chart-wrap"><ResponsiveContainer><LineChart data={analytics.monthlyRegistrations} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" /><XAxis dataKey="month" interval="preserveStartEnd" tickMargin={8} tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={34} tick={{ fontSize: 11 }} /><Tooltip /><Line type="monotone" dataKey="count" stroke="#065f46" strokeWidth={2.5} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
          </div>
          <div className="content-card chart-card">
            <div className="section-heading"><div><h3>Monthly Borrowing Activity</h3><p className="section-subtitle">Borrow requests created in the last 6 months</p></div></div>
            <div className="chart-wrap"><ResponsiveContainer><BarChart data={analytics.monthlyBorrowing} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" /><XAxis dataKey="month" interval="preserveStartEnd" tickMargin={8} tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={34} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="count" fill="#10b981" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer></div>
          </div>
          <div className="content-card chart-card">
            <div className="section-heading"><div><h3>Resource Categories</h3><p className="section-subtitle">Most common resource categories</p></div></div>
            <div className="chart-wrap"><ResponsiveContainer><BarChart data={analytics.popularCategories} layout="vertical" margin={{ top: 8, right: 16, bottom: 4, left: 4 }}><CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" /><XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} /><YAxis type="category" dataKey="category" width={140} tickFormatter={prettyLabel} tick={{ fontSize: 11 }} /><Tooltip formatter={(value, name) => [value, prettyLabel(name)]} /><Bar dataKey="count" fill="#0f766e" radius={[0,6,6,0]} /></BarChart></ResponsiveContainer></div>
          </div>
          <div className="content-card chart-card">
            <div className="section-heading"><div><h3>Resource Availability</h3><p className="section-subtitle">Current availability across all resources</p></div></div>
            <div className="chart-wrap"><ResponsiveContainer><PieChart margin={{ top: 8, right: 8, bottom: 4, left: 8 }}><Pie data={availability} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>{availability.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(value, name) => [value, prettyLabel(name)]} /><Legend iconType="circle" formatter={prettyLabel} wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></div>
          </div>
          <div className="content-card chart-card">
            <div className="section-heading"><div><h3>Request Status Breakdown</h3><p className="section-subtitle">Distribution of all borrow request statuses</p></div></div>
            <div className="chart-wrap"><ResponsiveContainer><PieChart margin={{ top: 8, right: 8, bottom: 4, left: 8 }}><Pie data={statusDistribution} dataKey="count" nameKey="status" innerRadius={55} outerRadius={90} paddingAngle={3}>{statusDistribution.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(value, name) => [value, prettyLabel(name)]} /><Legend iconType="circle" formatter={prettyLabel} wrapperStyle={{ fontSize: 12 }} /></PieChart></ResponsiveContainer></div>
          </div>
          <div className="content-card chart-card">
            <div className="section-heading"><div><h3>Most Requested Resources</h3><p className="section-subtitle">Top resources by request and completion count</p></div></div>
            {analytics.utilization.length === 0 ? <EmptyState icon="-" title="No borrowing activity yet" description="Resource usage data will appear here once requests are made." /> : (
              <div className="chart-wrap"><ResponsiveContainer><BarChart data={analytics.utilization}><CartesianGrid strokeDasharray="3 3" stroke="#e5ece8" /><XAxis dataKey="title" hide /><YAxis allowDecimals={false} tick={{ fontSize: 12 }} /><Tooltip /><Legend /><Bar dataKey="requestCount" fill="#065f46" name="Requests" radius={[4,4,0,0]} /><Bar dataKey="completedCount" fill="#10b981" name="Completed" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboardPage;
