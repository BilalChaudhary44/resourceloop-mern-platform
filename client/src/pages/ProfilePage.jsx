import { useEffect, useState } from "react";
import { changePassword, getProfile, updateProfile } from "../services/api";
import { EmptyState, Loading, StatusBadge } from "../components/Ui";
import { formatDate } from "../utils/format";

const readAvatar = (file) => new Promise((resolve, reject) => {
  if (!file) return resolve("");
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error("Use a PNG, JPEG, or WebP image"));
  if (file.size > 1.5 * 1024 * 1024) return reject(new Error("Image must be under 1.5 MB"));
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error("Could not read image"));
  reader.readAsDataURL(file);
});

const ProfilePage = ({ user, refreshKey, bump, notify, onUserUpdate }) => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [form, setForm] = useState({ name: "", bio: "", phone: "", avatar: "" });
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });

  useEffect(() => {
    let active = true;
    setLoading(true);
    getProfile()
      .then((data) => {
        if (!active) return;
        setProfile(data);
        setForm({
          name: data.user.name || "",
          bio: data.user.bio || "",
          phone: data.user.phone || "",
          avatar: data.user.avatar || ""
        });
      })
      .catch((error) => { if (active) notify("error", error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshKey, notify]);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onAvatar = async (e) => {
    try {
      const avatar = await readAvatar(e.target.files?.[0]);
      setForm((f) => ({ ...f, avatar }));
    } catch (error) {
      notify("error", error.message);
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const data = await updateProfile(form);
      notify("success", data.message);
      onUserUpdate((u) => ({ ...u, ...data.user }));
      bump();
    } catch (error) {
      notify("error", error.message);
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setSavingPw(true);
    try {
      const data = await changePassword(pw);
      notify("success", data.message);
      setPw({ currentPassword: "", newPassword: "" });
    } catch (error) {
      notify("error", error.message);
    } finally {
      setSavingPw(false);
    }
  };

  if (loading) return <Loading />;
  if (!profile) return <div className="content-card"><EmptyState icon="?" title="Profile unavailable" description="Could not load your profile." /></div>;

  return (
    <div className="admin-page">
      <div className="content-card form-card">
        <div className="section-heading">
          <div>
            <h3>Profile Details</h3>
            <p className="section-subtitle">{user.email}</p>
          </div>
        </div>
        <form onSubmit={saveProfile} className="form">
          <div className="profile-avatar-row">
            <div className="profile-avatar-lg">
              {form.avatar ? <img src={form.avatar} alt="" /> : (form.name || "U").charAt(0).toUpperCase()}
            </div>
            <label className="secondary-button profile-upload">
              Change photo
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onAvatar} hidden />
            </label>
            {form.avatar && <button type="button" className="link-button" onClick={() => setForm((f) => ({ ...f, avatar: "" }))}>Remove</button>}
          </div>
          <label className="field"><span>Name</span><input name="name" value={form.name} onChange={onChange} maxLength={80} required /></label>
          <label className="field"><span>Phone (optional)</span><input name="phone" value={form.phone} onChange={onChange} maxLength={30} /></label>
          <label className="field"><span>Bio (optional)</span><textarea name="bio" value={form.bio} onChange={onChange} maxLength={300} rows={3} /></label>
          <div className="form-actions">
            <button type="submit" className="primary-button dark-button" disabled={saving}>{saving ? "Saving..." : "Save Profile"}</button>
          </div>
        </form>
      </div>

      <div className="content-card form-card">
        <div className="section-heading">
          <div>
            <h3>Change Password</h3>
            <p className="section-subtitle">Use a strong password you do not share elsewhere.</p>
          </div>
        </div>
        <form onSubmit={savePassword} className="form">
          <label className="field"><span>Current password</span><input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></label>
          <label className="field"><span>New password</span><input type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} minLength={6} maxLength={128} required /></label>
          <div className="form-actions">
            <button type="submit" className="primary-button dark-button" disabled={savingPw}>{savingPw ? "Updating..." : "Update Password"}</button>
          </div>
        </form>
      </div>

      <div className="content-card">
        <div className="section-heading">
          <div>
            <h3>My Listed Resources</h3>
            <p className="section-subtitle">Items you have shared with the community.</p>
          </div>
          <span className="count-pill">{profile.resources.length} items</span>
        </div>
        {profile.resources.length === 0 ? <EmptyState icon="[]" title="No listings" description="Resources you list will appear here." /> : (
          <ul className="activity-list">
            {profile.resources.map((r) => (
              <li key={r._id} className="activity-item">
                <div><p><strong>{r.title}</strong></p><span className="muted">{r.category} · {formatDate(r.createdAt)}</span></div>
                <StatusBadge status={r.availability} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="content-card">
        <div className="section-heading">
          <div>
            <h3>Borrowing History</h3>
            <p className="section-subtitle">All borrow requests and returned items.</p>
          </div>
          <span className="count-pill">{profile.borrowings.length} requests</span>
        </div>
        {profile.borrowings.length === 0 ? <EmptyState icon="~" title="No borrowings" description="Your borrow requests and history will appear here." /> : (
          <ul className="activity-list">
            {profile.borrowings.map((b) => (
              <li key={b._id} className="activity-item">
                <div><p><strong>{b.resource?.title || "Removed resource"}</strong></p><span className="muted">Owner: {b.owner?.name || "Unknown"} · {formatDate(b.createdAt)}</span></div>
                <StatusBadge status={b.status} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default ProfilePage;
