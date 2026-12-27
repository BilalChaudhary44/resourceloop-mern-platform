import { useEffect, useState } from "react";
import { deleteResource, getMyResources } from "../services/api";
import ResourceForm from "../components/ResourceForm";
import { EmptyState, Loading, StatusBadge } from "../components/Ui";
import { formatDate } from "../utils/format";

const ListingsPage = ({ refreshKey, bump, openAddSignal, notify }) => {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);

    getMyResources()
      .then((data) => {
        if (active) setResources(data.resources);
      })
      .catch((error) => {
        if (active) notify("error", error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [refreshKey, notify]);

  useEffect(() => {
    if (openAddSignal > 0) {
      setEditing(null);
      setShowForm(true);
    }
  }, [openAddSignal]);

  const openAdd = () => {
    setEditing(null);
    setShowForm(true);
  };

  const openEdit = (resource) => {
    setEditing(resource);
    setShowForm(true);
  };

  const handleSaved = () => {
    setShowForm(false);
    setEditing(null);
    bump();
  };

  const handleDelete = async (resource) => {
    if (!window.confirm(`Delete "${resource.title}"?`)) return;

    try {
      const data = await deleteResource(resource._id);
      notify("success", data.message);
      bump();
    } catch (error) {
      notify("error", error.message);
    }
  };

  return (
    <div className="admin-page">
      <div className="page-header-row">
        <div>
          <h2>My Listings</h2>
          <p className="muted">Manage the resources you have shared.</p>
        </div>
        <button type="button" className="primary-button dark-button" onClick={openAdd}>
          + Add New Item
        </button>
      </div>

      {showForm && (
        <div className="content-card form-card">
          <div className="section-heading">
            <div>
              <h3>{editing ? "Edit Resource" : "Add New Resource"}</h3>
              <p className="section-subtitle">{editing ? "Update the details of this listing." : "Share a new resource with your campus community."}</p>
            </div>
            <button type="button" className="link-button" onClick={() => setShowForm(false)}>Close</button>
          </div>
          <ResourceForm
            resource={editing}
            onSaved={handleSaved}
            onCancel={() => setShowForm(false)}
            notify={notify}
          />
        </div>
      )}

      {loading ? (
        <Loading />
      ) : resources.length === 0 ? (
        <div className="content-card">
          <EmptyState
            icon="+"
            title="No resources listed"
            description="Add your first item to start sharing with students."
          />
        </div>
      ) : (
        <>
          <div className="section-heading">
            <div>
              <h3>Your Listings</h3>
              <p className="section-subtitle">Resources currently shared by you.</p>
            </div>
            <span className="count-pill">{resources.length} items</span>
          </div>
          <div className="resource-grid">
            {resources.map((resource) => (
              <article key={resource._id} className="content-card resource-card">
                <div className="section-heading">
                  <span className="category-tag">{resource.category}</span>
                  <StatusBadge status={resource.availability} />
                </div>
              <h3 className="resource-title">{resource.title}</h3>
              <p className="resource-description">{resource.description}</p>
              <p className="muted resource-meta">
                Condition: {resource.condition} · Added {formatDate(resource.createdAt)}
              </p>
                <div className="card-actions">
                  <button type="button" className="secondary-button" onClick={() => openEdit(resource)}>Edit</button>
                  <button type="button" className="danger-button" onClick={() => handleDelete(resource)}>Delete</button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default ListingsPage;
