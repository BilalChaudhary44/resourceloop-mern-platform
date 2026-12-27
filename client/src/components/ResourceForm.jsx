import { useEffect, useState } from "react";
import { createResource, updateResource } from "../services/api";
import { CATEGORIES, FILTER_CATEGORIES, LEGACY_CATEGORIES } from "../utils/categories";

const CONDITIONS = ["New", "Like New", "Good", "Fair"];

const emptyForm = { title: "", description: "", category: "Books", condition: "Good" };

const ResourceForm = ({ resource, onSaved, onCancel, notify }) => {
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setForm(resource
      ? {
          title: resource.title,
          description: resource.description,
          category: resource.category,
          condition: resource.condition
        }
      : emptyForm);
  }, [resource]);

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);

    try {
      const data = resource
        ? await updateResource(resource._id, form)
        : await createResource(form);
      notify("success", data.message);
      onSaved();
    } catch (error) {
      notify("error", error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="form">
      <label className="field">
        <span>Title</span>
        <input
          type="text"
          name="title"
          value={form.title}
          onChange={handleChange}
          placeholder="e.g. Data Structures Textbook"
          required
          maxLength={120}
        />
      </label>

      <label className="field">
        <span>Description</span>
        <textarea
          name="description"
          value={form.description}
          onChange={handleChange}
          placeholder="Describe the resource and how it can be used"
          rows={4}
          required
          maxLength={2000}
        />
      </label>

      <div className="form-row">
        <label className="field">
          <span>Category</span>
          <select name="category" value={form.category} onChange={handleChange}>
            {(resource && LEGACY_CATEGORIES.includes(resource.category) ? FILTER_CATEGORIES : CATEGORIES).map((category) => (
              <option key={category} value={category}>{category}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Condition</span>
          <select name="condition" value={form.condition} onChange={handleChange}>
            {CONDITIONS.map((condition) => (
              <option key={condition} value={condition}>{condition}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="form-actions">
        <button type="submit" className="primary-button dark-button" disabled={submitting}>
          {submitting ? "Saving..." : resource ? "Save Changes" : "Add Resource"}
        </button>
        <button type="button" className="secondary-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
};

export default ResourceForm;
