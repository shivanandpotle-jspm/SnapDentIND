import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useStore, updateStore } from '../store';
import Papa from 'papaparse';
import { createProduct, updateProduct, deleteProduct, bulkUploadProducts, bulkUpdateProducts } from '../api/products';
import { upload } from '../api/client';
import { loadStoreFromAPI } from '../store';
import { formatINR } from '../utils/format';

export default function AdminProducts() {
  const store = useStore();
  const products = store.products;
  const categoryTree = store.categories;
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toast, setToast] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [productList, setProductList] = useState(products);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkHsn, setBulkHsn] = useState('');
  const [bulkGst, setBulkGst] = useState('');

  useEffect(() => {
    // Force refresh the store from API to ensure we have the latest vendor products
    loadStoreFromAPI();
  }, []);

  useEffect(() => {
    setProductList(products);
  }, [products]);

  // Form state
  const emptyForm = {
    name: '', category: '', subcategory: '', price: '', discountPrice: '',
    description: '', material: '', sku: '', hsnCode: '', gstRate: '0', stock: '50', status: 'Active',
    badge: '', featured: false, visible: true, image: '', images: []
  };
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    let list = [...productList];
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(p =>
        p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
      );
    }
    if (catFilter !== 'All') {
      list = list.filter(p => p.category === catFilter);
    }
    return list;
  }, [search, catFilter, productList]);

  const openAdd = () => {
    setEditId(null);
    setForm({ ...emptyForm, sku: `SKU-${Math.random().toString(36).substring(2, 8).toUpperCase()}`, images: [] });
    setFormErrors({});
    setShowForm(true);
  };

  const openEdit = (p) => {
    setEditId(p.id);
    const pImages = (p.images && p.images.length > 0)
      ? p.images.map(img => (typeof img === 'string' ? img : img.url)).filter(Boolean)
      : (p.image ? [p.image] : []);

    setForm({
      name: p.name || '', category: p.category || '', subcategory: p.subcategory || '',
      price: String(p.originalPrice ?? p.price ?? ''),
      discountPrice: p.discountPrice ? String(p.discountPrice) : '',
      description: p.description || '',
      material: p.material || '', sku: p.sku || `SKU-${p.id}`, hsnCode: p.hsnCode || '', gstRate: String(p.gstRate ?? 0), stock: String(p.stock ?? 50),
      status: p.inStock === false ? 'Out of Stock' : 'Active', badge: p.badge || '',
      featured: Boolean(p.isFeatured ?? p.badge), visible: p.visible !== false,
      image: pImages[0] || p.image || '',
      images: pImages,
    });
    setFormErrors({});
    setShowForm(true);
  };

  const validateForm = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Product name is required';
    if (!form.category) e.category = 'Category is required';
    const parsedPrice = Number(form.price);
    if (form.price === '' || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      e.price = 'Valid price greater than 0 is required';
    }
    if (form.discountPrice !== '') {
      const parsedDiscount = Number(form.discountPrice);
      if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0) {
        e.discountPrice = 'Valid discount price is required';
      }
    }
    if (!form.description.trim()) e.description = 'Description is required';
    setFormErrors(e);
    if (Object.keys(e).length > 0) {
      showToast(Object.values(e)[0], 'error');
      return false;
    }
    return true;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validateForm() || saving) return;

    setSaving(true);
    const prodPrice = Number(form.price);
    const prodDiscountPrice = form.discountPrice !== '' ? Number(form.discountPrice) : null;
    const prodStock = form.stock === '' ? 50 : Math.max(0, Number(form.stock) || 0);
    const prodImages = (form.images && form.images.length > 0)
      ? form.images.map(url => ({ url }))
      : (form.image ? [{ url: form.image }] : [{ url: `https://placehold.co/400x400/f8fafc/1A3673?text=${encodeURIComponent(form.name)}` }]);
    const primaryImage = prodImages[0]?.url || form.image || '';

    const payload = {
      name: form.name.trim(),
      category: form.category,
      subcategory: form.subcategory,
      price: prodPrice,
      discountPrice: prodDiscountPrice,
      description: form.description.trim(),
      material: form.material,
      hsnCode: String(form.hsnCode || '').trim().toUpperCase(),
      gstRate: Number(form.gstRate) || 0,
      stock: prodStock,
      inStock: form.status === 'Active' && prodStock > 0,
      isVisible: form.visible,
      badge: form.badge || '',
      isFeatured: form.featured,
      image: primaryImage,
      images: prodImages,
    };

    try {
      if (editId) {
        await updateProduct(editId, payload);
        showToast('Product updated successfully!', 'success');
      } else {
        await createProduct(payload);
        showToast('Product added successfully!', 'success');
      }
      setShowForm(false);
      await loadStoreFromAPI();
    } catch (err) {
      showToast((editId ? 'Failed to update product: ' : 'Failed to add product: ') + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteProduct(deleteTarget.id);
      showToast(`Product "${deleteTarget.name}" deleted`, 'success');
      await loadStoreFromAPI();
    } catch (err) {
      showToast('Failed to delete product: ' + err.message, 'error');
    }
    setDeleteTarget(null);
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsUploading(true);
    try {
      const uploadedUrls = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('image', file);
        const data = await upload('/upload', formData);
        if (data && data.url) {
          uploadedUrls.push(data.url);
        }
      }

      if (uploadedUrls.length > 0) {
        setForm(prev => {
          const currentImages = prev.images || [];
          const updated = [...currentImages, ...uploadedUrls];
          return {
            ...prev,
            images: updated,
            image: updated[0] || '',
          };
        });
        showToast(`Uploaded ${uploadedUrls.length} image${uploadedUrls.length > 1 ? 's' : ''} successfully!`, 'success');
      } else {
        showToast('Image upload failed', 'error');
      }
    } catch (err) {
      showToast('Error uploading image: ' + err.message, 'error');
    } finally {
      setIsUploading(false);
      if (e.target) e.target.value = '';
    }
  };

  const removeImageAt = (indexToRemove) => {
    setForm(prev => {
      const currentImages = prev.images || [];
      const updated = currentImages.filter((_, idx) => idx !== indexToRemove);
      return {
        ...prev,
        images: updated,
        image: updated[0] || '',
      };
    });
  };

  const setAsCoverImage = (indexToCover) => {
    setForm(prev => {
      const currentImages = prev.images || [];
      const target = currentImages[indexToCover];
      const rest = currentImages.filter((_, idx) => idx !== indexToCover);
      const reordered = [target, ...rest];
      return {
        ...prev,
        images: reordered,
        image: target,
      };
    });
    showToast('Cover photo updated', 'success');
  };

  const showToast = (msg, type) => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleBulkUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          setIsUploading(true);
          const data = await bulkUploadProducts(results.data);
          
          if (data.success) {
            showToast(`Successfully uploaded ${data.count} products! Refreshing...`, 'success');
            // Optimistically reload to see changes (or we could fetch again)
            setTimeout(() => window.location.reload(), 1500);
          }
        } catch (err) {
          showToast('Failed to bulk upload products.', 'error');
        } finally {
          setIsUploading(false);
          e.target.value = null; // reset input
        }
      },
      error: () => showToast('Error parsing CSV file', 'error')
    });
  };

  const downloadTemplate = () => {
    const csvContent = 'name,category,subcategory,price,discountPrice,description,material,sku,hsnCode,gstRate,stock,badge\nSample Drill,Restorative Dentistry,Burs,1200,,A high quality drill,Stainless Steel,SKU-DRILL-01,90184900,12,50,New\n';
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'SnapDent_Products_Template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportCatalogCsv = () => {
    const source = filtered.length > 0 && (search || catFilter !== 'All') ? filtered : productList;
    if (!source || source.length === 0) {
      showToast('No products to export', 'error');
      return;
    }

    const rows = source.map(p => ({
      id: p.id,
      sku: p.sku || '',
      name: p.name || '',
      category: p.category || '',
      subcategory: p.subcategory || '',
      price: p.originalPrice ?? p.price ?? 0,
      discountPrice: p.originalPrice && p.price !== p.originalPrice ? p.price : '',
      stock: p.stock ?? 50,
      material: p.material || '',
      hsnCode: p.hsnCode || '',
      gstRate: p.gstRate ?? 0,
    }));

    const csv = Papa.unparse(rows);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `SnapDent_Catalog_${source.length}_Products.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Exported ${source.length} products! Edit hsnCode & gstRate in Excel/Sheets, then use Bulk Update CSV.`, 'success');
  };

  const handleBulkUpdateCsv = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        try {
          const rows = (results.data || []).filter(r => r && (r.id || r._id || r.sku));
          if (rows.length === 0) {
            showToast('CSV must contain an "id" or "sku" column from Export CSV.', 'error');
            return;
          }

          setIsUploading(true);
          let totalMatched = 0;
          let totalModified = 0;
          let totalSkipped = 0;

          // Send in chunks of up to 500 rows so ~400 products update in a single batch
          const CHUNK_SIZE = 500;
          for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
            const chunk = rows.slice(i, i + CHUNK_SIZE);
            const res = await bulkUpdateProducts(chunk);
            totalMatched += res.matchedCount || 0;
            totalModified += res.modifiedCount || 0;
            totalSkipped += res.skippedCount || 0;
          }

          await loadStoreFromAPI();
          showToast(
            `Bulk Update complete: ${totalModified} updated (${totalMatched} matched${totalSkipped ? `, ${totalSkipped} skipped` : ''})`,
            'success'
          );
        } catch (err) {
          showToast(err.message || 'Failed to bulk update products.', 'error');
        } finally {
          setIsUploading(false);
          e.target.value = null;
        }
      },
      error: () => showToast('Error parsing CSV file', 'error'),
    });
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filtered.map(p => String(p.id));
    const allSelected = visibleIds.length > 0 && visibleIds.every(id => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds(prev => prev.filter(id => !visibleIds.includes(id)));
    } else {
      setSelectedIds(prev => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleSelectOne = (id) => {
    const key = String(id);
    setSelectedIds(prev => (prev.includes(key) ? prev.filter(x => x !== key) : [...prev, key]));
  };

  const handleApplyBulkSelection = async () => {
    if (selectedIds.length === 0) return;
    const cleanHsn = bulkHsn.trim().toUpperCase();
    const hasHsn = cleanHsn !== '';
    const hasGst = bulkGst !== '';

    if (!hasHsn && !hasGst) {
      showToast('Enter an HSN code or GST % to apply.', 'error');
      return;
    }

    setIsUploading(true);
    try {
      const updates = selectedIds.map(id => ({
        id,
        ...(hasHsn ? { hsnCode: cleanHsn } : {}),
        ...(hasGst ? { gstRate: Number(bulkGst) } : {}),
      }));
      const res = await bulkUpdateProducts(updates);
      await loadStoreFromAPI();
      setSelectedIds([]);
      setBulkHsn('');
      setBulkGst('');
      showToast(`Updated ${res.modifiedCount || selectedIds.length} selected products!`, 'success');
    } catch (err) {
      showToast(err.message || 'Bulk update failed', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const catOptions = categoryTree.map(c => c.name);
  const subOptions = categoryTree.find(c => c.name === form.category)?.items || [];

  // Product Form
  if (showForm) {
    return (
      <>
        <div className="admin-page-header">
          <div>
            <h1>{editId ? 'Edit Product' : 'Add New Product'}</h1>
            <p>{editId ? 'Update product details below' : 'Fill in the product information'}</p>
          </div>
          <button className="admin-btn admin-btn--secondary" onClick={() => setShowForm(false)}>
            <span className="material-symbols-outlined">arrow_back</span> Back to List
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="admin-grid-layout">
            <div>
              <div className="admin-form-card">
                <h3>Basic Information</h3>
                <div className="admin-form-group">
                  <label className="admin-form-label">Product Name <span>*</span></label>
                  <input className={`admin-form-input ${formErrors.name ? 'admin-form-input--error' : ''}`} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. NiTi Rotary File System" />
                  {formErrors.name && <div className="admin-form-error">{formErrors.name}</div>}
                </div>
                <div className="admin-form-row">
                  <div className="admin-form-group">
                    <label className="admin-form-label">Category <span>*</span></label>
                    <select className={`admin-form-select ${formErrors.category ? 'admin-form-input--error' : ''}`} value={form.category} onChange={e => setForm({ ...form, category: e.target.value, subcategory: '' })}>
                      <option value="">Select category</option>
                      {catOptions.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    {formErrors.category && <div className="admin-form-error">{formErrors.category}</div>}
                  </div>
                  <div className="admin-form-group">
                    <label className="admin-form-label">Subcategory</label>
                    <select className="admin-form-select" value={form.subcategory} onChange={e => setForm({ ...form, subcategory: e.target.value })}>
                      <option value="">Select subcategory</option>
                      {subOptions.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </div>
                <div className="admin-form-group">
                  <label className="admin-form-label">Description <span>*</span></label>
                  <textarea className={`admin-form-textarea ${formErrors.description ? 'admin-form-input--error' : ''}`} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Product description..." />
                  {formErrors.description && <div className="admin-form-error">{formErrors.description}</div>}
                </div>
                <div className="admin-form-group">
                  <label className="admin-form-label">Material</label>
                  <input className="admin-form-input" value={form.material} onChange={e => setForm({ ...form, material: e.target.value })} placeholder="e.g. Stainless Steel" />
                </div>
              </div>

              <div className="admin-form-card">
                <h3>Pricing & Inventory</h3>
                <div className="admin-form-row">
                  <div className="admin-form-group">
                    <label className="admin-form-label">Price (₹) <span>*</span></label>
                    <input className={`admin-form-input ${formErrors.price ? 'admin-form-input--error' : ''}`} type="number" step="any" min="0" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} placeholder="0.00" />
                    {formErrors.price && <div className="admin-form-error">{formErrors.price}</div>}
                  </div>
                  <div className="admin-form-group">
                    <label className="admin-form-label">Discount Price (₹)</label>
                    <input className={`admin-form-input ${formErrors.discountPrice ? 'admin-form-input--error' : ''}`} type="number" step="any" min="0" value={form.discountPrice} onChange={e => setForm({ ...form, discountPrice: e.target.value })} placeholder="Leave empty if none" />
                    {formErrors.discountPrice && <div className="admin-form-error">{formErrors.discountPrice}</div>}
                    <div className="admin-form-hint">Optional — shows as sale price</div>
                  </div>
                </div>
                <div className="admin-form-row">
                  <div className="admin-form-group">
                    <label className="admin-form-label">SKU</label>
                    <input className="admin-form-input" value={form.sku} onChange={e => setForm({ ...form, sku: e.target.value })} placeholder="SKU-001" />
                  </div>
                  <div className="admin-form-group">
                    <label className="admin-form-label">Stock Quantity</label>
                    <input className="admin-form-input" type="number" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} placeholder="0" />
                  </div>
                </div>
                <div className="admin-form-row">
                  <div className="admin-form-group">
                    <label className="admin-form-label">HSN / ACS Code</label>
                    <input
                      className="admin-form-input"
                      value={form.hsnCode}
                      onChange={e => setForm({ ...form, hsnCode: e.target.value.toUpperCase() })}
                      placeholder="e.g. 30064000 or 90184900"
                    />
                    <div className="admin-form-hint">Printed on GST Tax Invoice</div>
                  </div>
                  <div className="admin-form-group">
                    <label className="admin-form-label">GST Rate (%)</label>
                    <select
                      className="admin-form-select"
                      value={form.gstRate}
                      onChange={e => setForm({ ...form, gstRate: e.target.value })}
                    >
                      <option value="0">0% (Exempt)</option>
                      <option value="5">5% (2.5% CGST + 2.5% SGST / 5% IGST)</option>
                      <option value="12">12% (6% CGST + 6% SGST / 12% IGST)</option>
                      <option value="18">18% (9% CGST + 9% SGST / 18% IGST)</option>
                      <option value="28">28% (14% CGST + 14% SGST / 28% IGST)</option>
                      {!['0', '5', '12', '18', '28'].includes(String(form.gstRate)) && (
                        <option value={form.gstRate}>{form.gstRate}% (Custom)</option>
                      )}
                    </select>
                    <div className="admin-form-hint">Applied as CGST+SGST or IGST at billing</div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="admin-form-card">
                <h3>Status & Visibility</h3>
                <div className="admin-form-group">
                  <label className="admin-form-label">Product Status</label>
                  <select className="admin-form-select" value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Out of Stock">Out of Stock</option>
                  </select>
                </div>
                <div className="admin-form-group">
                  <label className="admin-form-label">Badge</label>
                  <select className="admin-form-select" value={form.badge} onChange={e => setForm({ ...form, badge: e.target.value })}>
                    <option value="">None</option>
                    <option value="New">New</option>
                    <option value="Popular">Popular</option>
                    <option value="Bestseller">Bestseller</option>
                    <option value="Premium">Premium</option>
                    <option value="Top Rated">Top Rated</option>
                  </select>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
                  <label className="admin-form-label" style={{ margin: 0 }}>Featured Product</label>
                  <button type="button" className={`admin-toggle ${form.featured ? 'admin-toggle--on' : ''}`} onClick={() => setForm({ ...form, featured: !form.featured })} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0' }}>
                  <label className="admin-form-label" style={{ margin: 0 }}>Visible in Shop</label>
                  <button type="button" className={`admin-toggle ${form.visible ? 'admin-toggle--on' : ''}`} onClick={() => setForm({ ...form, visible: !form.visible })} />
                </div>
              </div>

              <div className="admin-form-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <h3 style={{ margin: 0 }}>Product Photos ({form.images?.length || (form.image ? 1 : 0)})</h3>
                  {form.images?.length > 1 && (
                    <span style={{ fontSize: 11, color: 'var(--primary)', fontWeight: 600 }}>
                      First photo is Cover
                    </span>
                  )}
                </div>

                <div className="admin-form-group">
                  <input 
                    type="file" 
                    id="productImageUpload"
                    accept="image/*"
                    multiple
                    onChange={handleImageUpload} 
                    disabled={isUploading}
                    style={{ display: 'none' }}
                  />
                  <label htmlFor="productImageUpload" style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                    padding: form.images?.length > 0 ? '20px 16px' : '32px 16px',
                    border: '2px dashed var(--admin-border)', borderRadius: '12px',
                    cursor: isUploading ? 'not-allowed' : 'pointer', background: '#f8fafc',
                    transition: 'all 0.2s', textAlign: 'center'
                  }}>
                    <span className="material-symbols-outlined" style={{ fontSize: 32, color: isUploading ? 'var(--primary)' : 'var(--admin-text-light)', marginBottom: 8 }}>
                      {isUploading ? 'sync' : 'add_photo_alternate'}
                    </span>
                    <span style={{ fontWeight: 600, color: 'var(--admin-text)', marginBottom: 4, fontSize: 14 }}>
                      {isUploading ? 'Uploading to Cloudinary...' : form.images?.length > 0 ? '+ Add More Photos' : 'Click to upload photos'}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--admin-text-light)' }}>
                      Select one or multiple photos (PNG, JPG, WEBP)
                    </span>
                  </label>
                </div>

                {/* Uploaded Photos Grid */}
                {form.images && form.images.length > 0 && (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(105px, 1fr))',
                    gap: 12,
                    marginTop: 16
                  }}>
                    {form.images.map((imgUrl, idx) => (
                      <div key={idx} style={{
                        position: 'relative',
                        borderRadius: 8,
                        border: idx === 0 ? '2px solid var(--primary)' : '1px solid var(--admin-border)',
                        overflow: 'hidden',
                        background: '#f8fafc',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
                      }}>
                        <img 
                          src={imgUrl} 
                          alt={`Photo ${idx + 1}`} 
                          style={{ width: '100%', height: 95, objectFit: 'contain', display: 'block', background: 'white' }} 
                        />
                        {idx === 0 ? (
                          <span style={{
                            position: 'absolute', top: 4, left: 4,
                            background: 'var(--primary)', color: 'white',
                            fontSize: 10, fontWeight: 700, padding: '2px 6px',
                            borderRadius: 4, textTransform: 'uppercase', letterSpacing: 0.5
                          }}>
                            Cover
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setAsCoverImage(idx)}
                            title="Set as Main Cover Photo"
                            style={{
                              position: 'absolute', top: 4, left: 4,
                              background: 'rgba(15, 23, 42, 0.75)', color: 'white',
                              border: 'none', borderRadius: 4, fontSize: 10,
                              padding: '2px 6px', cursor: 'pointer', fontWeight: 600
                            }}
                          >
                            Make Cover
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => removeImageAt(idx)}
                          title="Remove Photo"
                          style={{
                            position: 'absolute', top: 4, right: 4,
                            width: 24, height: 24, borderRadius: '50%',
                            background: 'rgba(239, 68, 68, 0.9)', color: 'white',
                            border: 'none', display: 'flex', alignItems: 'center',
                            justifyContent: 'center', cursor: 'pointer', padding: 0
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 15 }}>close</span>
                        </button>

                        <div style={{
                          padding: '4px 6px', fontSize: 11, color: '#64748b',
                          textAlign: 'center', background: '#f1f5f9', borderTop: '1px solid #e2e8f0'
                        }}>
                          Photo {idx + 1}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {form.images && form.images.length > 0 && (
                  <button 
                    type="button" 
                    className="admin-btn admin-btn--secondary" 
                    style={{ marginTop: 14, width: '100%', fontSize: 13 }}
                    onClick={() => setForm(prev => ({ ...prev, images: [], image: '' }))}
                  >
                    Remove All Photos
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button type="submit" className="admin-btn admin-btn--primary" style={{ flex: 1 }} disabled={saving}>
                  <span className="material-symbols-outlined">{saving ? 'sync' : editId ? 'save' : 'add'}</span>
                  {saving ? 'Saving...' : editId ? 'Update Product' : 'Add Product'}
                </button>
                <button type="button" className="admin-btn admin-btn--secondary" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
              </div>
            </div>
          </div>
        </form>
        {toast && createPortal(
          <div className={`admin-toast admin-toast--${toast.type}`}><span className="material-symbols-outlined">check_circle</span>{toast.msg}</div>,
          document.body
        )}
      </>
    );
  }

  // Product List View
  return (
    <>
      <div className="admin-page-header">
        <div>
          <h1>Products</h1>
          <p>Manage your product catalog</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="admin-btn admin-btn--secondary"
            onClick={handleExportCatalogCsv}
            disabled={isUploading}
            title="Export existing products CSV to fill HSN & GST in Excel/Sheets"
          >
            <span className="material-symbols-outlined">table_view</span> Export CSV
          </button>

          <input
            type="file"
            accept=".csv"
            id="csvBulkUpdate"
            style={{ display: 'none' }}
            onChange={handleBulkUpdateCsv}
            disabled={isUploading}
          />
          <label
            htmlFor="csvBulkUpdate"
            className="admin-btn admin-btn--secondary"
            style={{ margin: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, borderColor: 'var(--admin-accent)', color: 'var(--admin-accent)' }}
            title="Upload edited CSV (with id/sku, hsnCode, gstRate) to bulk-update existing products"
          >
            <span className="material-symbols-outlined">sync_alt</span>
            {isUploading ? 'Updating...' : 'Bulk Update CSV'}
          </label>

          <button 
            className="admin-btn admin-btn--secondary" 
            onClick={downloadTemplate}
            title="Download CSV Template for new products"
          >
            <span className="material-symbols-outlined">download</span> Template
          </button>
          
          <input 
            type="file" 
            accept=".csv" 
            id="csvUpload" 
            style={{ display: 'none' }} 
            onChange={handleBulkUpload} 
            disabled={isUploading}
          />
          <label htmlFor="csvUpload" className="admin-btn admin-btn--secondary" style={{ margin: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="material-symbols-outlined">upload_file</span> 
            {isUploading ? 'Uploading...' : 'Bulk Create CSV'}
          </label>

          <button className="admin-btn admin-btn--primary" onClick={openAdd}>
            <span className="material-symbols-outlined">add</span> Add Product
          </button>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="admin-form-card" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, padding: '12px 18px', borderColor: 'var(--admin-accent)', background: '#f8fafc' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
            {selectedIds.length} product{selectedIds.length > 1 ? 's' : ''} selected
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="text"
              className="admin-form-input"
              style={{ width: 170, height: 36, fontSize: 13 }}
              placeholder="HSN Code (optional)"
              value={bulkHsn}
              onChange={e => setBulkHsn(e.target.value.toUpperCase())}
            />
            <select
              className="admin-form-select"
              style={{ width: 145, height: 36, fontSize: 13 }}
              value={bulkGst}
              onChange={e => setBulkGst(e.target.value)}
            >
              <option value="">Keep GST %</option>
              <option value="0">0% GST</option>
              <option value="5">5% GST</option>
              <option value="12">12% GST</option>
              <option value="18">18% GST</option>
              <option value="28">28% GST</option>
            </select>
            <button type="button" className="admin-btn admin-btn--primary admin-btn--sm" onClick={handleApplyBulkSelection} disabled={isUploading}>
              Apply to Selected
            </button>
            <button type="button" className="admin-btn admin-btn--secondary admin-btn--sm" onClick={() => setSelectedIds([])}>
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="admin-table-wrap">
        <div className="admin-table-toolbar">
          <div className="admin-table-search">
            <span className="material-symbols-outlined">search</span>
            <input placeholder="Search products..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <select className="admin-form-select" style={{ width: 'auto', height: 36, fontSize: 13 }} value={catFilter} onChange={e => setCatFilter(e.target.value)}>
              <option value="All">All Categories</option>
              {catOptions.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <span style={{ fontSize: 13, color: '#64748b' }}>{filtered.length} products</span>
          </div>
        </div>
        <div className="admin-table-container">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: 36 }}>
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && filtered.every(p => selectedIds.includes(String(p.id)))}
                    onChange={toggleSelectAllVisible}
                    title="Select all visible products"
                  />
                </th>
                <th>Product</th>
                <th>Category</th>
                <th>HSN / GST</th>
                <th>Price</th>
                <th>Vendor</th>
                <th>Stock</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={9}>
                  <div className="admin-empty-state">
                    <span className="material-symbols-outlined">search_off</span>
                    <h3>No products found</h3>
                    <p>Try a different search or filter</p>
                  </div>
                </td></tr>
              ) : filtered.map(p => (
                <tr key={p.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(String(p.id))}
                      onChange={() => toggleSelectOne(p.id)}
                    />
                  </td>
                  <td>
                    <div className="admin-product-cell">
                      <img src={p.image} alt={p.name} className="admin-product-thumb" />
                      <div>
                        <div className="admin-product-cell__name">{p.name}</div>
                        <div className="admin-product-cell__sku">{p.sku || `SKU-${p.id}`}</div>
                      </div>
                    </div>
                  </td>
                  <td>{p.category}</td>
                  <td>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#0f172a' }}>{p.hsnCode || '—'}</div>
                    <div style={{ fontSize: 11, color: p.gstRate > 0 ? '#15803d' : '#94a3b8' }}>
                      {p.gstRate > 0 ? `${p.gstRate}% GST` : '0% GST'}
                    </div>
                  </td>
                  <td style={{ fontWeight: 600 }}>{formatINR(p.price)}</td>
                  <td>
                    {p.vendor ? (
                      <span style={{ fontSize: 13, background: 'var(--admin-bg)', padding: '2px 8px', borderRadius: 4 }}>
                        {p.vendor.companyName || p.vendor.name}
                      </span>
                    ) : (
                      <span style={{ fontSize: 13, background: 'var(--admin-accent-light)', color: 'var(--admin-accent)', padding: '2px 8px', borderRadius: 4 }}>
                        Admin
                      </span>
                    )}
                  </td>
                  <td>{p.stock ?? 50}</td>
                  <td>
                    <span className={`admin-badge ${p.inStock ? 'admin-badge--active' : 'admin-badge--danger'}`}>
                      {p.inStock ? 'Active' : 'Out of Stock'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <button className="admin-btn admin-btn--icon" title="Edit" onClick={() => openEdit(p)}>
                        <span className="material-symbols-outlined">edit</span>
                      </button>
                      <button className="admin-btn admin-btn--icon-danger" title="Delete" onClick={() => setDeleteTarget(p)}>
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && createPortal(
        <div className="admin-modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="admin-modal" onClick={e => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h3>Delete Product</h3>
              <button className="admin-btn admin-btn--icon" onClick={() => setDeleteTarget(null)}>
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="admin-modal__body">
              <p style={{ fontSize: 14, color: '#64748b' }}>
                Are you sure you want to delete <strong>"{deleteTarget.name}"</strong>? This action cannot be undone.
              </p>
            </div>
            <div className="admin-modal__footer">
              <button className="admin-btn admin-btn--secondary" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button className="admin-btn admin-btn--danger" onClick={handleDelete}>
                <span className="material-symbols-outlined">delete</span> Delete
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {toast && createPortal(
        <div className={`admin-toast admin-toast--${toast.type}`}><span className="material-symbols-outlined">check_circle</span>{toast.msg}</div>,
        document.body
      )}
    </>
  );
}
