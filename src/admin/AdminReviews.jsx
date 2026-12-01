import { useState, useEffect } from 'react';
import { useStore, updateStore, loadTestimonialsFromAPI } from '../store';
import { getTestimonials, createTestimonial, updateTestimonial, deleteTestimonial } from '../api/testimonials';
import { upload } from '../api/client';

const computeInitials = (name = '') => {
  const cleaned = name.replace(/^Dr\.?\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return 'DR';
};

export default function AdminReviews() {
  const store = useStore();
  const testimonials = store.testimonials || [];
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toast, setToast] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const emptyForm = {
    name: '',
    role: '',
    initials: '',
    avatar: '',
    quote: '',
    rating: 5,
    color: 'secondary',
    featured: false,
    status: 'Active',
    order: 0,
  };

  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});

  useEffect(() => {
    getTestimonials()
      .then(res => {
        if (Array.isArray(res?.testimonials)) {
          updateStore('testimonials', res.testimonials);
        }
      })
      .catch(() => {});
  }, []);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const openAdd = () => {
    setEditId(null);
    setForm(emptyForm);
    setFormErrors({});
    setShowForm(true);
  };

  const openEdit = (t) => {
    setEditId(t.id || t._id);
    setForm({
      name: t.name || '',
      role: t.role || '',
      initials: t.initials || '',
      avatar: t.avatar || '',
      quote: t.quote || '',
      rating: t.rating || 5,
      color: t.color || 'secondary',
      featured: Boolean(t.featured),
      status: t.status || 'Active',
      order: t.order || 0,
    });
    setFormErrors({});
    setShowForm(true);
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Doctor name is required';
    if (!form.role.trim()) e.role = 'Designation or clinic is required';
    if (!form.quote.trim()) e.quote = 'Review quote is required';
    setFormErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    const formData = new FormData();
    formData.append('image', file);

    try {
      const data = await upload('/upload', formData);
      if (data && data.url) {
        setForm(prev => ({ ...prev, avatar: data.url }));
        showToast('Doctor photo uploaded successfully!', 'success');
      } else {
        showToast(data?.error || 'Upload failed', 'error');
      }
    } catch (err) {
      showToast('Photo upload failed: ' + err.message, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validate() || saving) return;

    setSaving(true);
    const payload = {
      ...form,
      name: form.name.trim(),
      role: form.role.trim(),
      initials: (form.initials || computeInitials(form.name)).trim().toUpperCase(),
      quote: form.quote.trim(),
      rating: Number(form.rating) || 5,
      order: Number(form.order) || 0,
    };

    try {
      if (editId) {
        const { testimonial } = await updateTestimonial(editId, payload);
        const updated = testimonials.map(t => ((t.id || t._id) === editId ? testimonial : t));
        updateStore('testimonials', updated);
        showToast('Doctor review updated successfully!', 'success');
      } else {
        const { testimonial } = await createTestimonial(payload);
        const updated = [testimonial, ...testimonials];
        updateStore('testimonials', updated);
        showToast('Doctor review published successfully!', 'success');
      }
      setShowForm(false);
      await loadTestimonialsFromAPI();
    } catch (err) {
      showToast(err.message || 'Error saving doctor review', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (item) => {
    const id = item.id || item._id;
    try {
      const newStatus = item.status === 'Active' ? 'Disabled' : 'Active';
      const { testimonial } = await updateTestimonial(id, { status: newStatus });
      const updated = testimonials.map(t => ((t.id || t._id) === id ? testimonial : t));
      updateStore('testimonials', updated);
      showToast(`Review marked as ${newStatus}`, 'success');
    } catch (err) {
      showToast(err.message || 'Error updating status', 'error');
    }
  };

  const toggleFeatured = async (item) => {
    const id = item.id || item._id;
    try {
      const newFeatured = !item.featured;
      const { testimonial } = await updateTestimonial(id, {
        featured: newFeatured,
        color: newFeatured ? 'primary' : (item.color === 'primary' ? 'secondary' : item.color),
      });
      const updated = testimonials.map(t => ((t.id || t._id) === id ? testimonial : t));
      updateStore('testimonials', updated);
      showToast(newFeatured ? 'Highlighted as Featured Card' : 'Removed Featured highlight', 'success');
    } catch (err) {
      showToast(err.message || 'Error updating featured state', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id || deleteTarget._id;
    try {
      await deleteTestimonial(id);
      const updated = testimonials.filter(t => (t.id || t._id) !== id);
      updateStore('testimonials', updated);
      showToast('Doctor review deleted successfully', 'success');
      setDeleteTarget(null);
      await loadTestimonialsFromAPI();
    } catch (err) {
      showToast(err.message || 'Failed to delete review', 'error');
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadTestimonialsFromAPI();
    setRefreshing(false);
    showToast('Doctor reviews synced with database', 'success');
  };

  const previewInitials = (form.initials || computeInitials(form.name || 'Dr. Name')).toUpperCase();

  if (showForm) {
    return (
      <>
        <div className="admin-page-header">
          <div>
            <h1>{editId ? 'Edit Doctor Review' : 'Add Doctor Review'}</h1>
            <p>{editId ? 'Update doctor details, quote, or display settings' : 'Add a real practitioner review for the "Trusted by Professionals" homepage section'}</p>
          </div>
          <button className="admin-btn admin-btn--secondary" onClick={() => setShowForm(false)}>
            <span className="material-symbols-outlined">arrow_back</span> Back to Reviews
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="admin-grid-layout">
            {/* Left Column: Doctor & Review Details */}
            <div>
              <div className="admin-form-card">
                <h3>Doctor & Clinic Details</h3>
                <div className="admin-form-row">
                  <div className="admin-form-group">
                    <label className="admin-form-label">
                      Doctor Name <span>*</span>
                    </label>
                    <input
                      type="text"
                      className={`admin-form-input ${formErrors.name ? 'admin-form-input--error' : ''}`}
                      placeholder="e.g. Dr. Rajesh Deshmukh"
                      value={form.name}
                      onChange={e => setForm({ ...form, name: e.target.value })}
                    />
                    {formErrors.name && <div className="admin-form-error">{formErrors.name}</div>}
                  </div>
                  <div className="admin-form-group">
                    <label className="admin-form-label">
                      Specialty / Clinic <span>*</span>
                    </label>
                    <input
                      type="text"
                      className={`admin-form-input ${formErrors.role ? 'admin-form-input--error' : ''}`}
                      placeholder="e.g. Implantologist, Dental Care Clinic"
                      value={form.role}
                      onChange={e => setForm({ ...form, role: e.target.value })}
                    />
                    {formErrors.role && <div className="admin-form-error">{formErrors.role}</div>}
                  </div>
                </div>

                <div className="admin-form-group">
                  <label className="admin-form-label">
                    Review / Testimonial Quote <span>*</span>
                  </label>
                  <textarea
                    className={`admin-form-textarea ${formErrors.quote ? 'admin-form-input--error' : ''}`}
                    placeholder="Write the doctor's review about SnapDent products and service..."
                    rows={4}
                    value={form.quote}
                    onChange={e => setForm({ ...form, quote: e.target.value })}
                  />
                  {formErrors.quote && <div className="admin-form-error">{formErrors.quote}</div>}
                </div>

                <div className="admin-form-group">
                  <label className="admin-form-label">Rating</label>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {[1, 2, 3, 4, 5].map(star => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setForm({ ...form, rating: star })}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: 2,
                          cursor: 'pointer',
                          color: star <= form.rating ? '#f59e0b' : '#cbd5e1',
                          display: 'flex',
                          alignItems: 'center',
                        }}
                        title={`${star} Star${star > 1 ? 's' : ''}`}
                      >
                        <span
                          className="material-symbols-outlined"
                          style={{
                            fontSize: 28,
                            fontVariationSettings: `'FILL' ${star <= form.rating ? 1 : 0}`,
                          }}
                        >
                          star
                        </span>
                      </button>
                    ))}
                    <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--admin-text-secondary)', marginLeft: 8 }}>
                      {form.rating} / 5
                    </span>
                  </div>
                </div>
              </div>

              <div className="admin-form-card">
                <h3>Appearance & Visibility</h3>
                <div className="admin-form-row">
                  <div className="admin-form-group">
                    <label className="admin-form-label">Initials (Fallback Avatar)</label>
                    <input
                      type="text"
                      className="admin-form-input"
                      placeholder={`Auto (${computeInitials(form.name || 'Dr')})`}
                      maxLength={4}
                      value={form.initials}
                      onChange={e => setForm({ ...form, initials: e.target.value.toUpperCase() })}
                    />
                    <div className="admin-form-hint">Shown if no photo is uploaded</div>
                  </div>

                  <div className="admin-form-group">
                    <label className="admin-form-label">Badge Color</label>
                    <select
                      className="admin-form-select"
                      value={form.color}
                      onChange={e => setForm({ ...form, color: e.target.value })}
                    >
                      <option value="secondary">Blue Tint (Default)</option>
                      <option value="primary">Light / Featured</option>
                      <option value="tertiary">Teal Accent</option>
                    </select>
                  </div>
                </div>

                <div className="admin-form-row">
                  <div className="admin-form-group">
                    <label className="admin-form-label">Status</label>
                    <select
                      className="admin-form-select"
                      value={form.status}
                      onChange={e => setForm({ ...form, status: e.target.value })}
                    >
                      <option value="Active">Active (Visible on Homepage)</option>
                      <option value="Disabled">Disabled (Hidden)</option>
                    </select>
                  </div>

                  <div className="admin-form-group">
                    <label className="admin-form-label">Display Order</label>
                    <input
                      type="number"
                      className="admin-form-input"
                      placeholder="0"
                      value={form.order}
                      onChange={e => setForm({ ...form, order: Number(e.target.value) || 0 })}
                    />
                    <div className="admin-form-hint">Lower numbers appear first</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, borderTop: '1px solid var(--admin-border-light)' }}>
                  <div>
                    <label className="admin-form-label" style={{ margin: 0 }}>Highlight as Featured Card</label>
                    <div style={{ fontSize: 12, color: 'var(--admin-text-muted)' }}>
                      Renders this review with SnapDent&apos;s dark navy card highlight
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`admin-toggle ${form.featured ? 'admin-toggle--on' : ''}`}
                    onClick={() => setForm({
                      ...form,
                      featured: !form.featured,
                      color: !form.featured ? 'primary' : 'secondary',
                    })}
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Optional Photo Upload & Live Preview */}
            <div>
              <div className="admin-form-card">
                <h3>Doctor Photo (Optional)</h3>
                <div className="admin-form-group">
                  <label
                    className="admin-btn admin-btn--secondary"
                    style={{
                      width: '100%',
                      justifyContent: 'center',
                      cursor: isUploading ? 'not-allowed' : 'pointer',
                      height: 46,
                      marginBottom: 10,
                    }}
                  >
                    <span className="material-symbols-outlined">cloud_upload</span>
                    {isUploading ? 'Uploading Photo...' : 'Upload Doctor Photo (Cloudinary)'}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={handleAvatarUpload}
                      disabled={isUploading}
                    />
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="url"
                      className="admin-form-input"
                      placeholder="Or paste photo URL (leave empty to use initials)"
                      value={form.avatar}
                      onChange={e => setForm({ ...form, avatar: e.target.value })}
                    />
                    {form.avatar && (
                      <button
                        type="button"
                        className="admin-btn admin-btn--secondary"
                        onClick={() => setForm({ ...form, avatar: '' })}
                        title="Remove photo"
                      >
                        <span className="material-symbols-outlined">close</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="admin-form-card">
                <h3>Live Homepage Preview</h3>
                <div style={{
                  background: form.featured ? '#1A3673' : '#ffffff',
                  color: form.featured ? '#ffffff' : '#0f172a',
                  padding: 24,
                  borderRadius: 16,
                  border: form.featured ? '1px solid #1A3673' : '1px solid var(--admin-border-light)',
                  boxShadow: '0 6px 20px rgba(0,0,0,0.06)',
                  position: 'relative',
                }}>
                  <span
                    className="material-symbols-outlined"
                    style={{ position: 'absolute', top: 18, right: 18, fontSize: 36, opacity: 0.15 }}
                  >
                    format_quote
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
                    {form.avatar ? (
                      <img
                        src={form.avatar}
                        alt={form.name || 'Doctor'}
                        style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', border: '2px solid rgba(255,255,255,0.4)' }}
                      />
                    ) : (
                      <div style={{
                        width: 48,
                        height: 48,
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: 16,
                        background: form.featured ? '#ffffff' : form.color === 'tertiary' ? '#ccfbf1' : '#dbeafe',
                        color: form.featured ? '#1A3673' : form.color === 'tertiary' ? '#0f766e' : '#1e40af',
                        flexShrink: 0,
                      }}>
                        {previewInitials}
                      </div>
                    )}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 16 }}>
                        {form.name || 'Dr. Doctor Name'}
                      </div>
                      <div style={{ fontSize: 13, opacity: 0.78 }}>
                        {form.role || 'Specialty / Clinic'}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 2, marginBottom: 10, color: '#f59e0b' }}>
                    {[...Array(5)].map((_, idx) => (
                      <span
                        key={idx}
                        className="material-symbols-outlined"
                        style={{ fontSize: 16, fontVariationSettings: `'FILL' ${idx < form.rating ? 1 : 0}` }}
                      >
                        star
                      </span>
                    ))}
                  </div>
                  <p style={{
                    margin: 0,
                    fontStyle: 'italic',
                    lineHeight: 1.6,
                    fontSize: 14,
                    opacity: form.featured ? 0.95 : 0.8,
                  }}>
                    &ldquo;{form.quote || 'Clinical precision and reliable delivery make SnapDent our trusted supplier.'}&rdquo;
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 12, marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--admin-border-light)' }}>
                  <button type="submit" className="admin-btn admin-btn--primary" style={{ flex: 1 }} disabled={saving}>
                    <span className="material-symbols-outlined">{saving ? 'sync' : editId ? 'save' : 'publish'}</span>
                    {saving ? 'Saving...' : editId ? 'Save Changes' : 'Publish Review'}
                  </button>
                  <button type="button" className="admin-btn admin-btn--secondary" onClick={() => setShowForm(false)} disabled={saving}>
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>

        {toast && (
          <div className={`admin-toast admin-toast--${toast.type}`}>
            <span className="material-symbols-outlined">
              {toast.type === 'error' ? 'error' : 'check_circle'}
            </span>
            {toast.msg}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <div className="admin-page-header">
        <div>
          <h1>Doctor Reviews</h1>
          <p>Manage verified doctor testimonials displayed on the homepage</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            className="admin-btn admin-btn--secondary"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Sync with database"
          >
            <span
              className="material-symbols-outlined"
              style={{
                fontSize: 18,
                transition: 'transform 0.5s ease',
                transform: refreshing ? 'rotate(360deg)' : 'none',
              }}
            >
              sync
            </span>
            {refreshing ? 'Syncing...' : 'Sync'}
          </button>
          <button className="admin-btn admin-btn--primary" onClick={openAdd}>
            <span className="material-symbols-outlined">rate_review</span> Add Doctor Review
          </button>
        </div>
      </div>

      <div className="admin-table-wrap">
        <div className="admin-table-toolbar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3>All Doctor Reviews ({testimonials.length})</h3>
        </div>

        {testimonials.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center', color: 'var(--admin-text-secondary)' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 56, color: '#cbd5e1', marginBottom: 12 }}>
              reviews
            </span>
            <h3 style={{ margin: '0 0 6px 0', fontSize: 18, color: 'var(--admin-text)' }}>No Doctor Reviews Added Yet</h3>
            <p style={{ margin: '0 0 20px 0', fontSize: 14 }}>
              Add authentic reviews from dental professionals to display in the &ldquo;Trusted by Professionals&rdquo; section on your homepage.
            </p>
            <button className="admin-btn admin-btn--primary" onClick={openAdd}>
              <span className="material-symbols-outlined">add</span> Add First Doctor Review
            </button>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
            gap: 24,
            padding: 24,
          }}>
            {testimonials.map(item => {
              const id = item.id || item._id;
              return (
                <div
                  key={id}
                  className="admin-form-card"
                  style={{
                    padding: 22,
                    margin: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 14,
                    border: item.featured ? '2px solid #1A3673' : '1px solid var(--admin-border-light)',
                    background: item.featured ? '#f8fafc' : 'white',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      {item.avatar ? (
                        <img
                          src={item.avatar}
                          alt={item.name}
                          style={{ width: 46, height: 46, borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--admin-border)' }}
                        />
                      ) : (
                        <div style={{
                          width: 46,
                          height: 46,
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: 15,
                          background: item.featured ? '#1A3673' : item.color === 'tertiary' ? '#ccfbf1' : '#dbeafe',
                          color: item.featured ? '#ffffff' : item.color === 'tertiary' ? '#0f766e' : '#1e40af',
                          flexShrink: 0,
                        }}>
                          {item.initials || computeInitials(item.name)}
                        </div>
                      )}
                      <div>
                        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--admin-text)', border: 'none', padding: 0 }}>
                          {item.name}
                        </h3>
                        <p style={{ margin: 0, fontSize: 13, color: 'var(--admin-text-secondary)' }}>
                          {item.role}
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      {item.featured && (
                        <span className="admin-badge" style={{ background: '#1A3673', color: 'white' }}>Featured</span>
                      )}
                      <span className={`admin-badge ${item.status === 'Active' ? 'admin-badge--success' : 'admin-badge--secondary'}`}>
                        {item.status || 'Active'}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', gap: 2, color: '#f59e0b' }}>
                      {[...Array(5)].map((_, idx) => (
                        <span
                          key={idx}
                          className="material-symbols-outlined"
                          style={{ fontSize: 17, fontVariationSettings: `'FILL' ${idx < (item.rating || 5) ? 1 : 0}` }}
                        >
                          star
                        </span>
                      ))}
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--admin-text-muted)' }}>Order: {item.order || 0}</span>
                  </div>

                  <p style={{
                    margin: 0,
                    fontSize: 14,
                    lineHeight: 1.6,
                    color: 'var(--admin-text-secondary)',
                    fontStyle: 'italic',
                    flex: 1,
                  }}>
                    &ldquo;{item.quote}&rdquo;
                  </p>

                  <div style={{ display: 'flex', gap: 8, paddingTop: 12, borderTop: '1px solid var(--admin-border-light)' }}>
                    <button
                      className="admin-btn admin-btn--secondary admin-btn--sm"
                      onClick={() => toggleStatus(item)}
                      title={item.status === 'Active' ? 'Hide from homepage' : 'Show on homepage'}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                        {item.status === 'Active' ? 'visibility_off' : 'visibility'}
                      </span>
                      {item.status === 'Active' ? 'Hide' : 'Show'}
                    </button>
                    <button
                      className="admin-btn admin-btn--secondary admin-btn--sm"
                      onClick={() => toggleFeatured(item)}
                      title="Toggle featured highlight"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 17, color: item.featured ? '#1A3673' : 'inherit' }}>
                        workspace_premium
                      </span>
                    </button>
                    <button
                      className="admin-btn admin-btn--secondary admin-btn--sm"
                      style={{ flex: 1 }}
                      onClick={() => openEdit(item)}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 17 }}>edit</span> Edit
                    </button>
                    <button
                      className="admin-btn admin-btn--danger admin-btn--sm"
                      onClick={() => setDeleteTarget(item)}
                      title="Delete review"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 17 }}>delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {deleteTarget && (
        <div className="admin-modal-overlay">
          <div className="admin-modal" style={{ maxWidth: 440 }}>
            <div className="admin-modal__header">
              <h2>Confirm Deletion</h2>
              <button className="admin-modal__close" onClick={() => setDeleteTarget(null)}>✕</button>
            </div>
            <div className="admin-modal__body" style={{ textAlign: 'center', padding: '28px 24px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--admin-danger)', marginBottom: 12 }}>
                warning
              </span>
              <p style={{ fontSize: 15, margin: 0, color: 'var(--admin-text)' }}>
                Are you sure you want to delete the review by <strong>{deleteTarget.name}</strong>?
              </p>
              <p style={{ fontSize: 13, color: 'var(--admin-text-muted)', marginTop: 8 }}>
                It will immediately be removed from the homepage.
              </p>
            </div>
            <div className="admin-modal__footer">
              <button className="admin-btn admin-btn--secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button className="admin-btn admin-btn--danger" onClick={handleDelete}>
                Delete Review
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`admin-toast admin-toast--${toast.type}`}>
          <span className="material-symbols-outlined">
            {toast.type === 'error' ? 'error' : 'check_circle'}
          </span>
          {toast.msg}
        </div>
      )}
    </>
  );
}
