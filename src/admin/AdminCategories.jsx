import { useState } from 'react';
import { useStore, updateStore, loadStoreFromAPI, loadCategoriesFromAPI } from '../store';
import { getCategories, createCategory, updateCategory, deleteCategory } from '../api/categories';

const PRESET_ICONS = [
  { label: 'Medical', icon: 'medical_services' },
  { label: 'Dental Chair', icon: 'chair' },
  { label: 'Instruments', icon: 'handyman' },
  { label: 'Biotech', icon: 'biotech' },
  { label: 'Health', icon: 'health_and_safety' },
  { label: 'Dentistry', icon: 'dentistry' },
  { label: 'Inventory', icon: 'inventory_2' },
  { label: 'Category', icon: 'category' },
  { label: 'Tools', icon: 'construction' },
  { label: 'Devices', icon: 'precision_manufacturing' },
];

const PRESET_COLORS = [
  '#E31E24', '#1A3673', '#0D9488', '#7C3AED',
  '#EA580C', '#2563EB', '#059669', '#D97706',
  '#475569', '#DB2777'
];

export default function AdminCategories() {
  const store = useStore();
  const categories = store.categories || [];
  const products = store.products || [];
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('table');
  const [expandedDescIds, setExpandedDescIds] = useState({});
  const [expandedSubIds, setExpandedSubIds] = useState({});
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toast, setToast] = useState(null);
  const [saving, setSaving] = useState(false);

  const emptyForm = {
    name: '',
    icon: 'medical_services',
    color: '#1A3673',
    description: '',
    items: [],
  };
  const [form, setForm] = useState(emptyForm);
  const [subInput, setSubInput] = useState('');
  const [formErrors, setFormErrors] = useState({});

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const openAdd = () => {
    setEditId(null);
    setForm(emptyForm);
    setSubInput('');
    setFormErrors({});
    setShowForm(true);
  };

  const openEdit = (cat) => {
    setEditId(cat.id || cat._id);
    setForm({
      name: cat.name || '',
      icon: cat.icon || 'medical_services',
      color: cat.color || '#1A3673',
      description: cat.description || '',
      items: Array.isArray(cat.items) ? [...cat.items] : [],
    });
    setSubInput('');
    setFormErrors({});
    setShowForm(true);
  };

  const handleAddSubcategory = () => {
    const trimmed = subInput.trim();
    if (!trimmed) return;
    if (form.items.includes(trimmed)) {
      showToast('Subcategory already added', 'error');
      return;
    }
    setForm(prev => ({
      ...prev,
      items: [...prev.items, trimmed]
    }));
    setSubInput('');
  };

  const handleRemoveSubcategory = (indexToRemove) => {
    setForm(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== indexToRemove)
    }));
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Category name is required';
    setFormErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validate() || saving) return;

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        icon: form.icon,
        color: form.color,
        description: form.description.trim(),
        items: form.items,
      };

      if (editId) {
        await updateCategory(editId, payload);
        showToast('Category updated successfully!', 'success');
      } else {
        await createCategory(payload);
        showToast('Category created successfully!', 'success');
      }

      setShowForm(false);
      await loadCategoriesFromAPI();
    } catch (err) {
      showToast(err.message || 'Error saving category', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteCategory(deleteTarget.id || deleteTarget._id);
      showToast(`Category "${deleteTarget.name}" deleted successfully`, 'success');
      setDeleteTarget(null);
      await loadCategoriesFromAPI();
    } catch (err) {
      showToast(err.message || 'Failed to delete category', 'error');
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadCategoriesFromAPI();
    setRefreshing(false);
    showToast('Categories synced with database', 'success');
  };

  const filteredCategories = categories.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    (c.description && c.description.toLowerCase().includes(search.toLowerCase())) ||
    (c.items && c.items.some(i => i.toLowerCase().includes(search.toLowerCase())))
  );

  const totalSubcategories = categories.reduce((acc, c) => acc + (c.items?.length || 0), 0);

  const getProductCount = (catName) =>
    products.filter(p => (p.category || '').toLowerCase() === (catName || '').toLowerCase()).length;

  const toggleDesc = (id) =>
    setExpandedDescIds(prev => ({ ...prev, [id]: !prev[id] }));

  const toggleSubs = (id) =>
    setExpandedSubIds(prev => ({ ...prev, [id]: !prev[id] }));

  // Full-page edit/create view styled consistently with the admin design system
  if (showForm) {
    return (
      <>
        <div className="admin-page-header">
          <div>
            <h1>{editId ? 'Edit Category' : 'Create New Category'}</h1>
            <p>{editId ? 'Update category name, subcategories, icon, and branding color' : 'Add a new product category and define its subcategories'}</p>
          </div>
          <button className="admin-btn admin-btn--secondary" onClick={() => setShowForm(false)}>
            <span className="material-symbols-outlined">arrow_back</span> Back to Categories
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="admin-grid-layout">
            {/* Left Column: Form Details */}
            <div>
              <div className="admin-form-card">
                <h3>Basic Information</h3>

                <div className="admin-form-group">
                  <label className="admin-form-label">
                    Category Name <span>*</span>
                  </label>
                  <input
                    type="text"
                    className={`admin-form-input ${formErrors.name ? 'admin-form-input--error' : ''}`}
                    placeholder="e.g. Implant Surgical Accessories, Endodontics"
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                  />
                  {formErrors.name && <div className="admin-form-error">{formErrors.name}</div>}
                </div>

                <div className="admin-form-group">
                  <label className="admin-form-label">Description</label>
                  <textarea
                    className="admin-form-textarea"
                    placeholder="Brief description of the dental equipment or instruments in this category..."
                    rows={3}
                    value={form.description}
                    onChange={e => setForm({ ...form, description: e.target.value })}
                  />
                </div>
              </div>

              {/* Subcategories Chip Builder */}
              <div className="admin-form-card">
                <h3>Subcategories ({form.items.length})</h3>
                <p className="admin-form-hint" style={{ marginTop: -16, marginBottom: 16 }}>
                  Subcategories appear in product dropdowns and sidebar catalog filters.
                </p>

                <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
                  <input
                    type="text"
                    className="admin-form-input"
                    placeholder="Type subcategory name (e.g. Implant drills, Torque wrenches)..."
                    value={subInput}
                    onChange={e => setSubInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubcategory();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="admin-btn admin-btn--primary"
                    onClick={handleAddSubcategory}
                  >
                    <span className="material-symbols-outlined">add</span> Add
                  </button>
                </div>

                {/* Subcategory Chips */}
                {form.items.length === 0 ? (
                  <div style={{ padding: '16px', textAlign: 'center', background: 'var(--surface-container-low)', borderRadius: 8, color: 'var(--admin-text-secondary)', fontSize: 13 }}>
                    No subcategories added yet. Type a name above and click Add or press Enter.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {form.items.map((sub, idx) => (
                      <span
                        key={idx}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '6px 12px',
                          background: 'white',
                          border: '1px solid var(--admin-border-light)',
                          borderRadius: 20,
                          fontSize: 13,
                          fontWeight: 500,
                          color: 'var(--admin-text)',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                        }}
                      >
                        {sub}
                        <button
                          type="button"
                          onClick={() => handleRemoveSubcategory(idx)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#dc2626',
                            cursor: 'pointer',
                            fontSize: 14,
                            padding: 0,
                            display: 'flex',
                            alignItems: 'center',
                            marginLeft: 2
                          }}
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Icon & Color Branding */}
            <div>
              <div className="admin-form-card">
                <h3>Visual Styling</h3>

                <div className="admin-form-group">
                  <label className="admin-form-label">Material Symbols Icon</label>
                  <input
                    type="text"
                    className="admin-form-input"
                    value={form.icon}
                    onChange={e => setForm({ ...form, icon: e.target.value })}
                    placeholder="e.g. medical_services, chair, handyman"
                  />
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                    {PRESET_ICONS.map(item => (
                      <button
                        key={item.icon}
                        type="button"
                        onClick={() => setForm({ ...form, icon: item.icon })}
                        className="admin-btn admin-btn--secondary"
                        style={{
                          height: 32,
                          padding: '0 10px',
                          fontSize: 12,
                          background: form.icon === item.icon ? 'rgba(26, 54, 115, 0.12)' : 'var(--surface-container-low)',
                          borderColor: form.icon === item.icon ? 'var(--admin-blue)' : 'transparent',
                          color: form.icon === item.icon ? 'var(--admin-blue)' : 'var(--admin-text)'
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>{item.icon}</span>
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="admin-form-group">
                  <label className="admin-form-label">Theme Color Accent</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                    <input
                      type="color"
                      value={form.color}
                      onChange={e => setForm({ ...form, color: e.target.value })}
                      style={{
                        width: 44,
                        height: 44,
                        border: 'none',
                        borderRadius: 8,
                        cursor: 'pointer',
                        padding: 0,
                        background: 'none'
                      }}
                    />
                    <input
                      type="text"
                      className="admin-form-input"
                      value={form.color}
                      onChange={e => setForm({ ...form, color: e.target.value })}
                      style={{ fontFamily: 'monospace', maxWidth: 120 }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {PRESET_COLORS.map(c => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setForm({ ...form, color: c })}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: '50%',
                          background: c,
                          border: form.color.toLowerCase() === c.toLowerCase() ? '3px solid #0f172a' : '2px solid white',
                          boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
                          cursor: 'pointer'
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* Category Card Preview */}
                <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--admin-border-light)' }}>
                  <label className="admin-form-label">Card Live Preview</label>
                  <div style={{
                    padding: 20,
                    borderRadius: 14,
                    background: 'white',
                    border: '1px solid var(--admin-border-light)',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.04)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 16
                  }}>
                    <div style={{
                      width: 52,
                      height: 52,
                      borderRadius: 12,
                      background: form.color || '#1A3673',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'white',
                      flexShrink: 0
                    }}>
                      <span className="material-symbols-outlined" style={{ fontSize: 28 }}>
                        {form.icon || 'category'}
                      </span>
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--admin-text)' }}>
                        {form.name || 'Category Name'}
                      </h4>
                      <p style={{ margin: '4px 0 0 0', fontSize: 12, color: 'var(--admin-text-secondary)' }}>
                        {form.items.length} subcategories • {form.description || 'No description provided'}
                      </p>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 12, marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--admin-border-light)' }}>
                  <button type="submit" className="admin-btn admin-btn--primary" style={{ flex: 1 }} disabled={saving}>
                    <span className="material-symbols-outlined">{saving ? 'hourglass_top' : editId ? 'save' : 'check'}</span>
                    {saving ? 'Saving...' : editId ? 'Save Changes' : 'Create Category'}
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
          <h1>Product Categories</h1>
          <p>Organize categories and subcategories synced across the website and product forms</p>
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
                transform: refreshing ? 'rotate(360deg)' : 'none'
              }}
            >
              sync
            </span>
            {refreshing ? 'Syncing...' : 'Sync'}
          </button>
          <button className="admin-btn admin-btn--primary" onClick={openAdd}>
            <span className="material-symbols-outlined">add_circle</span> New Category
          </button>
        </div>
      </div>

      <div className="admin-cat-stats">
        <div className="admin-cat-stat">
          <div className="admin-cat-stat__icon" style={{ background: 'var(--admin-accent-light)', color: 'var(--admin-accent)' }}>
            <span className="material-symbols-outlined">category</span>
          </div>
          <div>
            <div className="admin-cat-stat__value">{categories.length}</div>
            <div className="admin-cat-stat__label">Active Categories</div>
          </div>
        </div>
        <div className="admin-cat-stat">
          <div className="admin-cat-stat__icon" style={{ background: 'var(--admin-blue-light)', color: 'var(--admin-blue)' }}>
            <span className="material-symbols-outlined">account_tree</span>
          </div>
          <div>
            <div className="admin-cat-stat__value">{totalSubcategories}</div>
            <div className="admin-cat-stat__label">Total Subcategories</div>
          </div>
        </div>
        <div className="admin-cat-stat">
          <div className="admin-cat-stat__icon" style={{ background: 'var(--admin-success-light)', color: 'var(--admin-success)' }}>
            <span className="material-symbols-outlined">inventory_2</span>
          </div>
          <div>
            <div className="admin-cat-stat__value">{products.length}</div>
            <div className="admin-cat-stat__label">Catalog Products Mapped</div>
          </div>
        </div>
      </div>

      <div className="admin-table-wrap">
        <div className="admin-table-toolbar">
          <div className="admin-table-search">
            <span className="material-symbols-outlined">search</span>
            <input
              type="text"
              placeholder="Search categories & subcategories..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, color: 'var(--admin-text-secondary)', fontWeight: 500 }}>
              Showing {filteredCategories.length} of {categories.length}
            </span>
            <div className="admin-cat-view-switch">
              <button
                type="button"
                className={`admin-cat-view-btn ${viewMode === 'table' ? 'admin-cat-view-btn--active' : ''}`}
                onClick={() => setViewMode('table')}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>table_rows</span>
                Table
              </button>
              <button
                type="button"
                className={`admin-cat-view-btn ${viewMode === 'grid' ? 'admin-cat-view-btn--active' : ''}`}
                onClick={() => setViewMode('grid')}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>grid_view</span>
                Cards
              </button>
            </div>
          </div>
        </div>

        {!store.loaded && categories.length === 0 ? (
          <div className="admin-empty-state">
            <span className="material-symbols-outlined">sync</span>
            <h3>Connecting to database...</h3>
            <p>Fetching product categories and subcategories</p>
          </div>
        ) : filteredCategories.length === 0 ? (
          <div className="admin-empty-state">
            <span className="material-symbols-outlined">category</span>
            <h3>No categories found</h3>
            <p>{search ? 'Try clearing your search filter.' : 'Click below to create your first category.'}</p>
            <button className="admin-btn admin-btn--primary" onClick={openAdd}>
              <span className="material-symbols-outlined">add</span> Create Category
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="admin-cat-grid">
            {filteredCategories.map((cat) => {
              const cid = cat.id || cat._id;
              const isDescOpen = !!expandedDescIds[cid];
              const isSubsOpen = !!expandedSubIds[cid];
              const subs = cat.items || [];
              const visibleSubs = isSubsOpen ? subs : subs.slice(0, 4);
              const prodCount = getProductCount(cat.name);

              return (
                <div key={cid} className="admin-cat-card">
                  <div className="admin-cat-card__top">
                    <div className="admin-cat-cell" style={{ minWidth: 0 }}>
                      <div className="admin-cat-badge" style={{ background: cat.color || '#1A3673' }}>
                        <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                          {cat.icon || 'category'}
                        </span>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="admin-cat-title">{cat.name}</div>
                        <div className="admin-cat-meta">
                          <span className="admin-cat-slug">{cat.slug || cat.name.toLowerCase().replace(/\s+/g, '-')}</span>
                          <span className="admin-cat-count">{prodCount} items</span>
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button className="admin-btn admin-btn--icon" title="Edit Category" onClick={() => openEdit(cat)}>
                        <span className="material-symbols-outlined">edit</span>
                      </button>
                      <button className="admin-btn admin-btn--icon-danger" title="Delete Category" onClick={() => setDeleteTarget(cat)}>
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <p className={`admin-cat-desc ${!isDescOpen ? 'admin-cat-desc--clamped' : ''}`}>
                      {cat.description || 'No description added.'}
                    </p>
                    {cat.description && cat.description.length > 90 && (
                      <button type="button" className="admin-cat-more-btn" onClick={() => toggleDesc(cid)}>
                        {isDescOpen ? 'Show less' : 'Read full description'}
                      </button>
                    )}
                  </div>

                  <div>
                    {subs.length > 0 ? (
                      <div className="admin-cat-chips">
                        {visibleSubs.map((sub, i) => (
                          <span key={i} className="admin-cat-chip">{sub}</span>
                        ))}
                        {subs.length > 4 && (
                          <button type="button" className="admin-cat-chip admin-cat-chip--toggle" onClick={() => toggleSubs(cid)}>
                            {isSubsOpen ? 'Show less' : `+${subs.length - 4} more`}
                          </button>
                        )}
                      </div>
                    ) : (
                      <span style={{ color: 'var(--admin-text-muted)', fontSize: 12 }}>No subcategories</span>
                    )}
                  </div>

                  <div className="admin-cat-card__footer">
                    <span>{subs.length} subcategor{subs.length === 1 ? 'y' : 'ies'}</span>
                    <span>{prodCount} linked product{prodCount === 1 ? '' : 's'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="admin-table-container">
            <table className="admin-table admin-cat-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Subcategories ({filteredCategories.reduce((acc, c) => acc + (c.items?.length || 0), 0)})</th>
                  <th style={{ textAlign: 'right', width: 120 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCategories.map((cat) => {
                  const cid = cat.id || cat._id;
                  const isDescOpen = !!expandedDescIds[cid];
                  const isSubsOpen = !!expandedSubIds[cid];
                  const subs = cat.items || [];
                  const visibleSubs = isSubsOpen ? subs : subs.slice(0, 3);
                  const prodCount = getProductCount(cat.name);

                  return (
                    <tr key={cid}>
                      <td>
                        <div className="admin-cat-cell">
                          <div className="admin-cat-badge" style={{ background: cat.color || '#1A3673' }}>
                            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                              {cat.icon || 'category'}
                            </span>
                          </div>
                          <div>
                            <div className="admin-cat-title">{cat.name}</div>
                            <div className="admin-cat-meta">
                              <span className="admin-cat-slug">{cat.slug || cat.name.toLowerCase().replace(/\s+/g, '-')}</span>
                              <span className="admin-cat-count">{prodCount} products</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="admin-cat-desc-wrap">
                          <p className={`admin-cat-desc ${!isDescOpen ? 'admin-cat-desc--clamped' : ''}`}>
                            {cat.description || '—'}
                          </p>
                          {cat.description && cat.description.length > 90 && (
                            <button type="button" className="admin-cat-more-btn" onClick={() => toggleDesc(cid)}>
                              {isDescOpen ? 'Show less' : 'Read more'}
                            </button>
                          )}
                        </div>
                      </td>
                      <td>
                        {subs.length > 0 ? (
                          <div className="admin-cat-chips">
                            {visibleSubs.map((sub, i) => (
                              <span key={i} className="admin-cat-chip">{sub}</span>
                            ))}
                            {subs.length > 3 && (
                              <button type="button" className="admin-cat-chip admin-cat-chip--toggle" onClick={() => toggleSubs(cid)}>
                                {isSubsOpen ? 'Show less' : `+${subs.length - 3} more`}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--admin-text-muted)', fontSize: 12 }}>None</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                          <button
                            className="admin-btn admin-btn--icon"
                            title="Edit Category"
                            onClick={() => openEdit(cat)}
                          >
                            <span className="material-symbols-outlined">edit</span>
                          </button>
                          <button
                            className="admin-btn admin-btn--icon-danger"
                            title="Delete Category"
                            onClick={() => setDeleteTarget(cat)}
                          >
                            <span className="material-symbols-outlined">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="admin-modal-overlay">
          <div className="admin-modal" style={{ maxWidth: 440 }}>
            <div className="admin-modal__header">
              <h2>Delete Category</h2>
              <button className="admin-modal__close" onClick={() => setDeleteTarget(null)}>✕</button>
            </div>
            <div className="admin-modal__body" style={{ textAlign: 'center', padding: '28px 24px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--admin-danger)', marginBottom: 12 }}>
                warning
              </span>
              <p style={{ fontSize: 15, margin: 0, color: 'var(--admin-text)' }}>
                Are you sure you want to delete <strong>"{deleteTarget.name}"</strong>?
              </p>
              <p style={{ fontSize: 13, color: 'var(--admin-text-muted)', marginTop: 8 }}>
                Any subcategories in this category will also be removed. Products assigned to this category will not be deleted.
              </p>
            </div>
            <div className="admin-modal__footer">
              <button className="admin-btn admin-btn--secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button className="admin-btn admin-btn--danger" onClick={handleDelete}>
                Delete Category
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
