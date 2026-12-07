import { useCallback, useEffect, useMemo, useState } from 'react';
import DashboardNavbar from '../../components/DashboardNavbar/DashboardNavbar';
import { apiFetch, resolveAssetUrl } from '../../lib/api';
import './Menu.css';

function toDecimalString(value, decimals = 2) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return null;
  }
  return num.toFixed(decimals);
}

const MODIFIER_TYPES = [
  { value: 'choice', label: 'Pilihan (choice)' },
  { value: 'boolean', label: 'Ya / Tidak (boolean)' },
  { value: 'text', label: 'Teks Bebas (text)' },
];

export default function Menu() {
  const [activeTab, setActiveTab] = useState('products'); // 'products' | 'modifiers'

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [modifiers, setModifiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Search & Category filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua');

  // Product edit/create state
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    code: '',
    name: '',
    category_id: '',
    price: '',
    active: true,
    imageFile: null,
    imagePreview: null,
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState({
    code: '',
    name: '',
    category_id: '',
    price: '',
    active: true,
    imageFile: null,
    imagePreview: null,
  });
  const [creating, setCreating] = useState(false);

  // Recipe Modal state
  const [recipeModalProduct, setRecipeModalProduct] = useState(null);
  const [recipeRows, setRecipeRows] = useState([]);
  const [recipeVersion, setRecipeVersion] = useState(null);
  const [loadingRecipe, setLoadingRecipe] = useState(false);
  const [savingRecipe, setSavingRecipe] = useState(false);
  const [recipeError, setRecipeError] = useState('');

  // Assign Modifiers to Product Modal state
  const [modifierModalProduct, setModifierModalProduct] = useState(null);
  const [selectedModifierIds, setSelectedModifierIds] = useState([]);
  const [savingProductModifiers, setSavingProductModifiers] = useState(false);
  const [productModifierError, setProductModifierError] = useState('');

  // Modifier CRUD state
  const [showCreateModifierForm, setShowCreateModifierForm] = useState(false);
  const [createModifierForm, setCreateModifierForm] = useState({
    code: '',
    name: '',
    type: 'choice',
    value: '',
    active: true,
  });
  const [creatingModifier, setCreatingModifier] = useState(false);

  const [editingModifierId, setEditingModifierId] = useState(null);
  const [editModifierForm, setEditModifierForm] = useState({
    code: '',
    name: '',
    type: 'choice',
    value: '',
    active: true,
  });
  const [savingModifierEdit, setSavingModifierEdit] = useState(false);

  const fetchMenuData = useCallback(async () => {
    const [productsRes, categoriesRes, ingredientsRes, modifiersRes] = await Promise.all([
      apiFetch('/api/products?include_inactive=1'),
      apiFetch('/api/categories'),
      apiFetch('/api/admin/ingredients'),
      apiFetch('/api/admin/modifiers'),
    ]);

    const [productsPayload, categoriesPayload, ingredientsPayload, modifiersPayload] = await Promise.all([
      productsRes.json(),
      categoriesRes.json(),
      ingredientsRes.json(),
      modifiersRes.json(),
    ]);

    return {
      products: Array.isArray(productsPayload.data) ? productsPayload.data : [],
      categories: Array.isArray(categoriesPayload.data) ? categoriesPayload.data : [],
      ingredients: Array.isArray(ingredientsPayload.data) ? ingredientsPayload.data : [],
      modifiers: Array.isArray(modifiersPayload.data) ? modifiersPayload.data : [],
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchMenuData()
      .then((result) => {
        if (!cancelled) {
          setProducts(result.products);
          setCategories(result.categories);
          setIngredients(result.ingredients);
          setModifiers(result.modifiers);
          setCreateForm((prev) => ({
            ...prev,
            category_id: prev.category_id || (result.categories[0] ? String(result.categories[0].id) : ''),
          }));
          setError('');
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message || 'Gagal memuat daftar menu, bahan baku, dan modifier.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fetchMenuData]);

  // --- PRODUCT HANDLERS ---
  const handleSelectImageFile = (file, setter) => {
    if (!file) {
      setter((prev) => ({ ...prev, imageFile: null, imagePreview: null }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setter((prev) => ({
        ...prev,
        imageFile: file,
        imagePreview: typeof reader.result === 'string' ? reader.result : null,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleEditClick = (product) => {
    setFeedback('');
    setError('');
    setEditingId(product.id);
    setEditForm({
      code: product.code || '',
      name: product.name || '',
      category_id: product.category?.id ? String(product.category.id) : '',
      price: String(Number(product.price || 0)),
      active: Boolean(product.active),
      imageFile: null,
      imagePreview: product.image_url ? resolveAssetUrl(product.image_url) : null,
    });
  };

  const handleSaveEdit = async () => {
    const decimalPrice = toDecimalString(editForm.price, 2);
    if (!editForm.code.trim() || !editForm.name.trim() || !editForm.category_id || decimalPrice === null) {
      setError('Pastikan kode, nama, kategori, dan harga valid.');
      return;
    }

    setSavingEdit(true);
    setError('');
    setFeedback('');

    try {
      let response;
      if (editForm.imageFile) {
        const formData = new FormData();
        formData.append('_method', 'PATCH');
        formData.append('code', editForm.code.trim());
        formData.append('name', editForm.name.trim());
        formData.append('category_id', String(Number(editForm.category_id)));
        formData.append('price', decimalPrice);
        formData.append('active', editForm.active ? '1' : '0');
        formData.append('image', editForm.imageFile);

        response = await apiFetch(`/api/admin/products/${editingId}`, {
          method: 'POST',
          body: formData,
        });
      } else {
        response = await apiFetch(`/api/admin/products/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            code: editForm.code.trim(),
            name: editForm.name.trim(),
            category_id: Number(editForm.category_id),
            price: decimalPrice,
            active: Boolean(editForm.active),
          }),
        });
      }

      const payload = await response.json();
      const updated = payload.data;

      setProducts((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
      setEditingId(null);
      setFeedback('Menu berhasil diperbarui!');
    } catch (requestError) {
      setError(requestError.message || 'Gagal menyimpan perubahan menu.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    const decimalPrice = toDecimalString(createForm.price, 2);

    if (!createForm.code.trim() || !createForm.name.trim() || !createForm.category_id || decimalPrice === null) {
      setError('Lengkapi kode SKU, nama produk, kategori, dan harga yang valid.');
      return;
    }

    setCreating(true);
    setError('');
    setFeedback('');

    try {
      let response;
      if (createForm.imageFile) {
        const formData = new FormData();
        formData.append('code', createForm.code.trim());
        formData.append('name', createForm.name.trim());
        formData.append('category_id', String(Number(createForm.category_id)));
        formData.append('price', decimalPrice);
        formData.append('active', createForm.active ? '1' : '0');
        formData.append('image', createForm.imageFile);

        response = await apiFetch('/api/admin/products', {
          method: 'POST',
          body: formData,
        });
      } else {
        response = await apiFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify({
            code: createForm.code.trim(),
            name: createForm.name.trim(),
            category_id: Number(createForm.category_id),
            price: decimalPrice,
            active: Boolean(createForm.active),
          }),
        });
      }

      const payload = await response.json();
      const created = payload.data;

      setProducts((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setCreateForm({
        code: '',
        name: '',
        category_id: categories[0] ? String(categories[0].id) : '',
        price: '',
        active: true,
        imageFile: null,
        imagePreview: null,
      });
      setShowCreateForm(false);
      setFeedback('Produk baru berhasil ditambahkan!');
    } catch (requestError) {
      setError(requestError.message || 'Gagal menambahkan produk baru.');
    } finally {
      setCreating(false);
    }
  };

  // --- RECIPE MODAL HANDLERS ---
  const handleOpenRecipeModal = async (product) => {
    setRecipeModalProduct(product);
    setRecipeError('');
    setRecipeRows([]);
    setRecipeVersion(product.active_recipe?.version || null);
    setLoadingRecipe(true);

    try {
      const response = await apiFetch(`/api/admin/products/${product.id}/recipe`);
      const payload = await response.json();
      const recipe = payload.data;

      if (recipe && Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0) {
        setRecipeVersion(recipe.version);
        setRecipeRows(
          recipe.ingredients.map((item) => ({
            ingredient_id: String(item.ingredient_id),
            quantity: String(Number(item.quantity)),
          })),
        );
      } else {
        setRecipeRows([
          {
            ingredient_id: ingredients[0] ? String(ingredients[0].id) : '',
            quantity: '',
          },
        ]);
      }
    } catch (requestError) {
      setRecipeError(requestError.message || 'Gagal memuat resep aktif produk.');
    } finally {
      setLoadingRecipe(false);
    }
  };

  const handleAddRecipeRow = () => {
    const usedIds = new Set(recipeRows.map((row) => row.ingredient_id));
    const availableIngredient = ingredients.find((ing) => !usedIds.has(String(ing.id)));
    setRecipeRows((prev) => [
      ...prev,
      {
        ingredient_id: availableIngredient ? String(availableIngredient.id) : '',
        quantity: '',
      },
    ]);
  };

  const handleUpdateRecipeRow = (index, field, value) => {
    setRecipeRows((prev) => prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)));
  };

  const handleRemoveRecipeRow = (index) => {
    setRecipeRows((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveRecipe = async (e) => {
    e.preventDefault();
    if (!recipeModalProduct) return;

    if (recipeRows.length === 0) {
      setRecipeError('Minimal harus ada 1 bahan baku dalam resep.');
      return;
    }

    const formattedIngredients = [];
    const seenIds = new Set();

    for (const row of recipeRows) {
      const ingredientId = Number(row.ingredient_id);
      const qtyNum = Number(row.quantity);
      if (!ingredientId || !Number.isFinite(qtyNum) || qtyNum <= 0) {
        setRecipeError('Setiap baris harus memilih bahan baku dan takaran lebih dari 0.');
        return;
      }
      if (seenIds.has(ingredientId)) {
        setRecipeError('Bahan baku tidak boleh duplikat di dalam resep yang sama.');
        return;
      }
      seenIds.add(ingredientId);
      formattedIngredients.push({
        ingredient_id: ingredientId,
        quantity: qtyNum.toFixed(3),
      });
    }

    setSavingRecipe(true);
    setRecipeError('');

    try {
      const response = await apiFetch(`/api/admin/products/${recipeModalProduct.id}/recipes`, {
        method: 'POST',
        body: JSON.stringify({ ingredients: formattedIngredients }),
      });

      const payload = await response.json();
      const savedRecipe = payload.data;

      setProducts((prev) =>
        prev.map((p) =>
          p.id === recipeModalProduct.id
            ? { ...p, active_recipe: { id: savedRecipe.id, version: savedRecipe.version } }
            : p,
        ),
      );
      setFeedback(`Resep ${recipeModalProduct.name} berhasil disimpan (versi v${savedRecipe.version}).`);
      setRecipeModalProduct(null);
    } catch (requestError) {
      setRecipeError(requestError.message || 'Gagal menyimpan resep produk.');
    } finally {
      setSavingRecipe(false);
    }
  };

  // --- ASSIGN MODIFIERS MODAL HANDLERS ---
  const handleOpenProductModifierModal = (product) => {
    setModifierModalProduct(product);
    setProductModifierError('');
    setSelectedModifierIds(
      Array.isArray(product.modifiers) ? product.modifiers.map((m) => Number(m.id)) : [],
    );
  };

  const handleToggleProductModifier = (modifierId) => {
    setSelectedModifierIds((prev) =>
      prev.includes(modifierId) ? prev.filter((id) => id !== modifierId) : [...prev, modifierId],
    );
  };

  const handleSaveProductModifiers = async (e) => {
    e.preventDefault();
    if (!modifierModalProduct) return;

    setSavingProductModifiers(true);
    setProductModifierError('');

    try {
      const response = await apiFetch(`/api/admin/products/${modifierModalProduct.id}/modifiers`, {
        method: 'PUT',
        body: JSON.stringify({ modifier_ids: selectedModifierIds }),
      });

      const payload = await response.json();
      const updatedModifiers = Array.isArray(payload.data) ? payload.data : [];

      setProducts((prev) =>
        prev.map((p) =>
          p.id === modifierModalProduct.id ? { ...p, modifiers: updatedModifiers } : p,
        ),
      );
      setFeedback(`Modifier untuk ${modifierModalProduct.name} berhasil diperbarui.`);
      setModifierModalProduct(null);
    } catch (requestError) {
      setProductModifierError(requestError.message || 'Gagal menautkan modifier ke produk.');
    } finally {
      setSavingProductModifiers(false);
    }
  };

  // --- MODIFIER CRUD HANDLERS ---
  const handleCreateModifier = async (e) => {
    e.preventDefault();
    if (!createModifierForm.code.trim() || !createModifierForm.name.trim() || !createModifierForm.value.trim()) {
      setError('Kode, nama, tipe, dan nilai modifier wajib diisi.');
      return;
    }

    setCreatingModifier(true);
    setError('');
    setFeedback('');

    try {
      const response = await apiFetch('/api/admin/modifiers', {
        method: 'POST',
        body: JSON.stringify({
          code: createModifierForm.code.trim(),
          name: createModifierForm.name.trim(),
          type: createModifierForm.type,
          value: createModifierForm.value.trim(),
          active: Boolean(createModifierForm.active),
        }),
      });

      const payload = await response.json();
      const created = payload.data;

      setModifiers((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setCreateModifierForm({
        code: '',
        name: '',
        type: 'choice',
        value: '',
        active: true,
      });
      setShowCreateModifierForm(false);
      setFeedback('Modifier baru berhasil ditambahkan.');
    } catch (requestError) {
      setError(requestError.message || 'Gagal menambahkan modifier.');
    } finally {
      setCreatingModifier(false);
    }
  };

  const handleStartEditModifier = (modifier) => {
    setError('');
    setFeedback('');
    setEditingModifierId(modifier.id);
    setEditModifierForm({
      code: modifier.code || '',
      name: modifier.name || '',
      type: modifier.type || 'choice',
      value: modifier.value || '',
      active: Boolean(modifier.active),
    });
  };

  const handleSaveModifierEdit = async () => {
    if (!editModifierForm.code.trim() || !editModifierForm.name.trim() || !editModifierForm.value.trim()) {
      setError('Kode, nama, tipe, dan nilai modifier wajib diisi.');
      return;
    }

    setSavingModifierEdit(true);
    setError('');
    setFeedback('');

    try {
      const response = await apiFetch(`/api/admin/modifiers/${editingModifierId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          code: editModifierForm.code.trim(),
          name: editModifierForm.name.trim(),
          type: editModifierForm.type,
          value: editModifierForm.value.trim(),
          active: Boolean(editModifierForm.active),
        }),
      });

      const payload = await response.json();
      const updated = payload.data;

      setModifiers((prev) => prev.map((m) => (m.id === editingModifierId ? updated : m)));
      setProducts((prev) =>
        prev.map((product) => ({
          ...product,
          modifiers: (product.modifiers || [])
            .map((m) => (m.id === updated.id ? updated : m))
            .filter((m) => m.active !== false),
        })),
      );
      setEditingModifierId(null);
      setFeedback('Modifier berhasil diperbarui.');
    } catch (requestError) {
      setError(requestError.message || 'Gagal memperbarui modifier.');
    } finally {
      setSavingModifierEdit(false);
    }
  };

  const activeModifiers = modifiers.filter((m) => m.active);
  const activeProductsCount = useMemo(
    () => products.filter((p) => p.active).length,
    [products],
  );
  const productsWithRecipeCount = useMemo(
    () => products.filter((p) => Boolean(p.active_recipe)).length,
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCategory =
        categoryFilter === 'Semua' || String(p.category?.id) === String(categoryFilter);
      const matchQuery =
        !q ||
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.code || '').toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [products, categoryFilter, searchQuery]);

  const filteredModifiers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return modifiers;
    return modifiers.filter(
      (m) =>
        String(m.name || '').toLowerCase().includes(q) ||
        String(m.code || '').toLowerCase().includes(q) ||
        String(m.value || '').toLowerCase().includes(q),
    );
  }, [modifiers, searchQuery]);

  return (
    <div className="menu-page">
      <DashboardNavbar storeName="Cabang Utama Toko" />

      <main className="menu-main">
        <div className="menu-container">
          {/* Top Header */}
          <div className="menu-header-section">
            <div>
              <h1 className="menu-page-title">Kelola Menu, Resep &amp; Modifier</h1>
              <p className="menu-page-subtitle">
                Atur katalog sajian, takaran pemotongan stok otomatis, dan opsi tambahan di terminal Kasir.
              </p>
            </div>

            <div className="menu-header-actions">
              <div className="menu-tab-switch">
                <button
                  type="button"
                  className={`menu-tab-btn ${activeTab === 'products' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveTab('products');
                    setError('');
                  }}
                >
                  Produk &amp; Resep ({products.length})
                </button>
                <button
                  type="button"
                  className={`menu-tab-btn ${activeTab === 'modifiers' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveTab('modifiers');
                    setError('');
                  }}
                >
                  Kelola Modifier ({modifiers.length})
                </button>
              </div>

              {activeTab === 'products' ? (
                <button
                  type="button"
                  className="btn-menu-primary"
                  onClick={() => {
                    setShowCreateForm((prev) => !prev);
                    setError('');
                    setFeedback('');
                  }}
                >
                  {showCreateForm ? 'Tutup Form' : '+ Tambah Produk'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-menu-primary"
                  onClick={() => {
                    setShowCreateModifierForm((prev) => !prev);
                    setError('');
                    setFeedback('');
                  }}
                >
                  {showCreateModifierForm ? 'Tutup Form' : '+ Tambah Modifier'}
                </button>
              )}
            </div>
          </div>

          {/* 3 Summary KPI Cards */}
          <div className="menu-kpi-grid">
            <div className="menu-kpi-card">
              <span className="menu-kpi-label">Produk Aktif di Kasir</span>
              <strong className="menu-kpi-val">{loading ? '...' : `${activeProductsCount} Menu`}</strong>
              <span className="menu-kpi-sub">Total {products.length} item dalam katalog</span>
            </div>

            <div className="menu-kpi-card">
              <span className="menu-kpi-label">Resep Bahan Terhubung</span>
              <strong className="menu-kpi-val accent">
                {loading ? '...' : `${productsWithRecipeCount} / ${products.length} Menu`}
              </strong>
              <span className="menu-kpi-sub">Otomatis memotong stok gudang saat terjual</span>
            </div>

            <div className="menu-kpi-card">
              <span className="menu-kpi-label">Opsi Modifier Aktif</span>
              <strong className="menu-kpi-val good">{loading ? '...' : `${activeModifiers.length} Opsi`}</strong>
              <span className="menu-kpi-sub">Level es, takaran gula, atau catatan khusus</span>
            </div>
          </div>

          {error && (
            <div role="alert" className="menu-feedback menu-feedback-error">
              {error}
            </div>
          )}

          {feedback && (
            <div role="status" className="menu-feedback menu-feedback-success">
              {feedback}
            </div>
          )}

          {/* TAB 1: PRODUK & RESEP */}
          {activeTab === 'products' && (
            <>
              {showCreateForm && (
                <div className="menu-panel-card" style={{ marginBottom: '22px' }}>
                  <div className="menu-panel-header">
                    <div>
                      <h3>Tambah Produk Baru</h3>
                      <span className="menu-panel-sub">Produk aktif akan langsung tampil di layar Kasir</span>
                    </div>
                  </div>
                  <div className="menu-panel-body">
                    <form onSubmit={handleCreateProduct} className="menu-create-grid">
                      <div>
                        <label>Kode SKU</label>
                        <input
                          type="text"
                          className="edit-input"
                          value={createForm.code}
                          onChange={(e) => setCreateForm({ ...createForm, code: e.target.value })}
                          placeholder="MENU-LATTE-01"
                          required
                        />
                      </div>
                      <div>
                        <label>Nama Produk</label>
                        <input
                          type="text"
                          className="edit-input"
                          value={createForm.name}
                          onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                          placeholder="Nama menu"
                          required
                        />
                      </div>
                      <div>
                        <label>Kategori</label>
                        <select
                          className="edit-input"
                          value={createForm.category_id}
                          onChange={(e) => setCreateForm({ ...createForm, category_id: e.target.value })}
                          required
                        >
                          <option value="">-- Pilih Kategori --</option>
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.id}>{cat.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label>Harga (Rp)</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          className="edit-input"
                          value={createForm.price}
                          onChange={(e) => setCreateForm({ ...createForm, price: e.target.value })}
                          placeholder="25000"
                          required
                        />
                      </div>
                      <div>
                        <label>Status</label>
                        <select
                          className="edit-input"
                          value={createForm.active ? 'Aktif' : 'Nonaktif'}
                          onChange={(e) => setCreateForm({ ...createForm, active: e.target.value === 'Aktif' })}
                        >
                          <option value="Aktif">Aktif</option>
                          <option value="Nonaktif">Nonaktif</option>
                        </select>
                      </div>
                      <div>
                        <label>Foto Produk (JPG/PNG/WebP)</label>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="edit-input"
                          onChange={(e) => handleSelectImageFile(e.target.files?.[0] || null, setCreateForm)}
                        />
                      </div>
                      {createForm.imagePreview && (
                        <div className="menu-preview-box">
                          <img
                            src={createForm.imagePreview}
                            alt="Pratinjau produk baru"
                            className="menu-product-thumb"
                          />
                          <span>Pratinjau</span>
                        </div>
                      )}
                      <div>
                        <button type="submit" className="btn-menu-primary" disabled={creating} style={{ width: '100%' }}>
                          {creating ? 'Menyimpan...' : 'Simpan Produk'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              <div className="menu-panel-card">
                <div className="menu-panel-header">
                  <div>
                    <h3>Daftar Katalog Produk</h3>
                    <span className="menu-panel-sub">Kelola harga, resep pemotongan stok, dan modifier per item</span>
                  </div>
                  <span className="menu-panel-badge">{filteredProducts.length} Item</span>
                </div>

                <div className="menu-panel-body">
                  {/* Search & Category Filter Toolbar */}
                  <div className="menu-toolbar">
                    <input
                      type="text"
                      className="menu-search-input"
                      placeholder="Cari nama produk atau kode SKU..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    <div className="menu-filter-pills">
                      <button
                        type="button"
                        className={`menu-filter-btn ${categoryFilter === 'Semua' ? 'active' : ''}`}
                        onClick={() => setCategoryFilter('Semua')}
                      >
                        Semua
                      </button>
                      {categories.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          className={`menu-filter-btn ${String(categoryFilter) === String(cat.id) ? 'active' : ''}`}
                          onClick={() => setCategoryFilter(String(cat.id))}
                        >
                          {cat.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {loading ? (
                    <p role="status" className="menu-empty-state">
                      Memuat data menu...
                    </p>
                  ) : filteredProducts.length === 0 ? (
                    <p className="menu-empty-state">
                      {products.length === 0
                        ? 'Belum ada produk terdaftar.'
                        : 'Tidak ada produk yang cocok dengan pencarian atau kategori terpilih.'}
                    </p>
                  ) : (
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Produk</th>
                            <th>Kategori</th>
                            <th>Harga</th>
                            <th>Resep &amp; Modifier</th>
                            <th>Status</th>
                            <th>Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredProducts.map((product) => (
                            <tr key={product.id}>
                              {editingId === product.id ? (
                                <>
                                  <td>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        {editForm.imagePreview ? (
                                          <img
                                            src={editForm.imagePreview}
                                            alt="Pratinjau edit produk"
                                            className="menu-product-thumb"
                                          />
                                        ) : (
                                          <div className="menu-product-thumb-placeholder">
                                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                                              <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
                                              <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
                                            </svg>
                                          </div>
                                        )}
                                        <input
                                          type="file"
                                          accept="image/jpeg,image/png,image/webp"
                                          className="edit-input"
                                          onChange={(e) => handleSelectImageFile(e.target.files?.[0] || null, setEditForm)}
                                        />
                                      </div>
                                      <input
                                        type="text"
                                        value={editForm.code}
                                        onChange={(e) => setEditForm({ ...editForm, code: e.target.value })}
                                        className="edit-input"
                                        placeholder="Kode SKU"
                                      />
                                      <input
                                        type="text"
                                        value={editForm.name}
                                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                        className="edit-input"
                                        placeholder="Nama produk"
                                      />
                                    </div>
                                  </td>
                                  <td>
                                    <select
                                      value={editForm.category_id}
                                      onChange={(e) => setEditForm({ ...editForm, category_id: e.target.value })}
                                      className="edit-input"
                                    >
                                      {categories.map((cat) => (
                                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                                      ))}
                                    </select>
                                  </td>
                                  <td>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      value={editForm.price}
                                      onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                                      className="edit-input"
                                    />
                                  </td>
                                  <td style={{ color: '#8a7c73', fontSize: '12px' }}>-</td>
                                  <td>
                                    <select
                                      value={editForm.active ? 'Aktif' : 'Nonaktif'}
                                      onChange={(e) => setEditForm({ ...editForm, active: e.target.value === 'Aktif' })}
                                      className="edit-input"
                                    >
                                      <option value="Aktif">Aktif</option>
                                      <option value="Nonaktif">Nonaktif</option>
                                    </select>
                                  </td>
                                  <td>
                                    <div className="menu-row-actions">
                                      <button type="button" onClick={handleSaveEdit} className="btn-save" disabled={savingEdit}>
                                        {savingEdit ? '...' : 'Simpan'}
                                      </button>
                                      <button type="button" onClick={() => setEditingId(null)} className="btn-cancel" disabled={savingEdit}>
                                        Batal
                                      </button>
                                    </div>
                                  </td>
                                </>
                              ) : (
                                <>
                                  <td>
                                    <div className="menu-product-cell">
                                      {product.image_url ? (
                                        <img
                                          src={resolveAssetUrl(product.image_url)}
                                          alt={product.name}
                                          className="menu-product-thumb"
                                        />
                                      ) : (
                                        <div className="menu-product-thumb-placeholder" aria-hidden="true">
                                          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
                                            <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
                                          </svg>
                                        </div>
                                      )}
                                      <div>
                                        <strong className="menu-product-title">{product.name}</strong>
                                        <div className="menu-product-sku">{product.code}</div>
                                      </div>
                                    </div>
                                  </td>
                                  <td>
                                    <span className="menu-cat-pill">
                                      {product.category?.name || '-'}
                                    </span>
                                  </td>
                                  <td>
                                    <strong className="menu-price-text">
                                      Rp {Number(product.price || 0).toLocaleString('id-ID')}
                                    </strong>
                                  </td>
                                  <td>
                                    <div className="menu-recipe-meta">
                                      <span className={`recipe-tag ${product.active_recipe ? 'ok' : 'none'}`}>
                                        Resep: {product.active_recipe ? `v${product.active_recipe.version}` : 'Belum'}
                                      </span>
                                      <span className="modifier-tag">
                                        Modifier: {Array.isArray(product.modifiers) ? product.modifiers.length : 0} aktif
                                      </span>
                                    </div>
                                  </td>
                                  <td>
                                    <span className={`status ${product.active ? 'safe' : 'low'}`}>
                                      {product.active ? 'Aktif' : 'Nonaktif'}
                                    </span>
                                  </td>
                                  <td>
                                    <div className="menu-row-actions">
                                      <button type="button" onClick={() => handleEditClick(product)} className="btn-edit">
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenRecipeModal(product)}
                                        className="btn-secondary-action"
                                      >
                                        Resep
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenProductModifierModal(product)}
                                        className="btn-secondary-action"
                                      >
                                        Modifier
                                      </button>
                                    </div>
                                  </td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: KELOLA MODIFIER */}
          {activeTab === 'modifiers' && (
            <>
              {showCreateModifierForm && (
                <div className="menu-panel-card" style={{ marginBottom: '22px' }}>
                  <div className="menu-panel-header">
                    <div>
                      <h3>Tambah Modifier Baru</h3>
                      <span className="menu-panel-sub">
                        Pisahkan opsi dengan koma untuk tipe choice (contoh: Es Normal, Sedikit Es, Tanpa Es)
                      </span>
                    </div>
                  </div>
                  <div className="menu-panel-body">
                    <form onSubmit={handleCreateModifier} className="menu-create-grid">
                      <div>
                        <label>Kode</label>
                        <input
                          type="text"
                          className="edit-input"
                          value={createModifierForm.code}
                          onChange={(e) => setCreateModifierForm({ ...createModifierForm, code: e.target.value })}
                          placeholder="ICE-LEVEL"
                          required
                        />
                      </div>
                      <div>
                        <label>Nama Modifier</label>
                        <input
                          type="text"
                          className="edit-input"
                          value={createModifierForm.name}
                          onChange={(e) => setCreateModifierForm({ ...createModifierForm, name: e.target.value })}
                          placeholder="Opsi Es"
                          required
                        />
                      </div>
                      <div>
                        <label>Tipe</label>
                        <select
                          className="edit-input"
                          value={createModifierForm.type}
                          onChange={(e) => setCreateModifierForm({ ...createModifierForm, type: e.target.value })}
                        >
                          {MODIFIER_TYPES.map((typeOption) => (
                            <option key={typeOption.value} value={typeOption.value}>{typeOption.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label>Nilai / Opsi</label>
                        <input
                          type="text"
                          className="edit-input"
                          value={createModifierForm.value}
                          onChange={(e) => setCreateModifierForm({ ...createModifierForm, value: e.target.value })}
                          placeholder="Normal, Less Ice, No Ice"
                          required
                        />
                      </div>
                      <div>
                        <label>Status</label>
                        <select
                          className="edit-input"
                          value={createModifierForm.active ? 'Aktif' : 'Nonaktif'}
                          onChange={(e) => setCreateModifierForm({ ...createModifierForm, active: e.target.value === 'Aktif' })}
                        >
                          <option value="Aktif">Aktif</option>
                          <option value="Nonaktif">Nonaktif</option>
                        </select>
                      </div>
                      <div>
                        <button type="submit" className="btn-menu-primary" disabled={creatingModifier} style={{ width: '100%' }}>
                          {creatingModifier ? 'Menyimpan...' : 'Simpan Modifier'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              <div className="menu-panel-card">
                <div className="menu-panel-header">
                  <div>
                    <h3>Daftar Master Modifier</h3>
                    <span className="menu-panel-sub">Tautkan modifier ke masing-masing produk pada tab Produk &amp; Resep</span>
                  </div>
                  <span className="menu-panel-badge">{filteredModifiers.length} Modifier</span>
                </div>

                <div className="menu-panel-body">
                  <div className="menu-toolbar">
                    <input
                      type="text"
                      className="menu-search-input"
                      placeholder="Cari nama, kode, atau opsi modifier..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  {loading ? (
                    <p role="status" className="menu-empty-state">
                      Memuat daftar modifier...
                    </p>
                  ) : filteredModifiers.length === 0 ? (
                    <p className="menu-empty-state">
                      {modifiers.length === 0
                        ? 'Belum ada modifier terdaftar. Klik "+ Tambah Modifier" untuk menambahkan.'
                        : 'Tidak ada modifier yang cocok dengan pencarian saat ini.'}
                    </p>
                  ) : (
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Kode</th>
                            <th>Nama</th>
                            <th>Tipe</th>
                            <th>Nilai / Opsi</th>
                            <th>Status</th>
                            <th>Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredModifiers.map((modifier) => (
                            <tr key={modifier.id}>
                              {editingModifierId === modifier.id ? (
                                <>
                                  <td>
                                    <input
                                      type="text"
                                      className="edit-input"
                                      value={editModifierForm.code}
                                      onChange={(e) => setEditModifierForm({ ...editModifierForm, code: e.target.value })}
                                    />
                                  </td>
                                  <td>
                                    <input
                                      type="text"
                                      className="edit-input"
                                      value={editModifierForm.name}
                                      onChange={(e) => setEditModifierForm({ ...editModifierForm, name: e.target.value })}
                                    />
                                  </td>
                                  <td>
                                    <select
                                      className="edit-input"
                                      value={editModifierForm.type}
                                      onChange={(e) => setEditModifierForm({ ...editModifierForm, type: e.target.value })}
                                    >
                                      {MODIFIER_TYPES.map((typeOption) => (
                                        <option key={typeOption.value} value={typeOption.value}>{typeOption.label}</option>
                                      ))}
                                    </select>
                                  </td>
                                  <td>
                                    <input
                                      type="text"
                                      className="edit-input"
                                      value={editModifierForm.value}
                                      onChange={(e) => setEditModifierForm({ ...editModifierForm, value: e.target.value })}
                                    />
                                  </td>
                                  <td>
                                    <select
                                      className="edit-input"
                                      value={editModifierForm.active ? 'Aktif' : 'Nonaktif'}
                                      onChange={(e) => setEditModifierForm({ ...editModifierForm, active: e.target.value === 'Aktif' })}
                                    >
                                      <option value="Aktif">Aktif</option>
                                      <option value="Nonaktif">Nonaktif</option>
                                    </select>
                                  </td>
                                  <td>
                                    <div className="menu-row-actions">
                                      <button type="button" onClick={handleSaveModifierEdit} className="btn-save" disabled={savingModifierEdit}>
                                        {savingModifierEdit ? '...' : 'Simpan'}
                                      </button>
                                      <button type="button" onClick={() => setEditingModifierId(null)} className="btn-cancel" disabled={savingModifierEdit}>
                                        Batal
                                      </button>
                                    </div>
                                  </td>
                                </>
                              ) : (
                                <>
                                  <td><span className="menu-product-sku">{modifier.code}</span></td>
                                  <td><strong>{modifier.name}</strong></td>
                                  <td><span className="menu-cat-pill">{modifier.type}</span></td>
                                  <td>{modifier.value}</td>
                                  <td>
                                    <span className={`status ${modifier.active ? 'safe' : 'low'}`}>
                                      {modifier.active ? 'Aktif' : 'Nonaktif'}
                                    </span>
                                  </td>
                                  <td>
                                    <button type="button" onClick={() => handleStartEditModifier(modifier)} className="btn-edit">
                                      Edit
                                    </button>
                                  </td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      {/* Dark Espresso Footer */}
      <footer className="menu-footer">
        <div className="menu-footer-container">
          <p className="menu-footer-copy">© 2026 MokaPro POS &amp; Roastery OS.</p>
          <div className="menu-footer-status">
            <div className="status-indicator">
              <span className="status-dot"></span>
              <span className="status-text">Cloud Tersinkronisasi</span>
            </div>
            <span className="status-separator">•</span>
            <span className="terminal-id">Catalog Console #01</span>
          </div>
        </div>
      </footer>

      {/* MODAL KELOLA RESEP PRODUK */}
      {recipeModalProduct && (
        <div
          className="admin-modal-overlay"
          onClick={() => !savingRecipe && setRecipeModalProduct(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <div>
                <h3>Kelola Resep: {recipeModalProduct.name}</h3>
                <p>
                  {recipeVersion
                    ? `Versi aktif saat ini: v${recipeVersion}. Menyimpan akan membuat versi resep baru.`
                    : 'Belum ada resep aktif. Tambahkan komposisi bahan per porsi.'}
                </p>
              </div>
              <button
                type="button"
                className="admin-modal-close"
                disabled={savingRecipe}
                onClick={() => setRecipeModalProduct(null)}
              >
                ×
              </button>
            </div>

            <div className="admin-modal-body">
              {loadingRecipe ? (
                <p role="status" style={{ padding: '20px 0', color: '#78685d' }}>Memuat resep aktif...</p>
              ) : ingredients.length === 0 ? (
                <p style={{ padding: '20px 0', color: '#9a3412', fontSize: '14px' }}>
                  Belum ada bahan baku aktif. Tambahkan bahan baku terlebih dahulu di halaman Inventaris.
                </p>
              ) : (
                <form onSubmit={handleSaveRecipe}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px' }}>
                    {recipeRows.map((row, index) => {
                      const selectedIngredient = ingredients.find((ing) => String(ing.id) === String(row.ingredient_id));
                      return (
                        <div key={index} style={{ display: 'grid', gridTemplateColumns: '1fr 135px auto', gap: '8px', alignItems: 'center' }}>
                          <select
                            className="edit-input"
                            value={row.ingredient_id}
                            onChange={(e) => handleUpdateRecipeRow(index, 'ingredient_id', e.target.value)}
                            required
                          >
                            <option value="">-- Pilih Bahan Baku --</option>
                            {ingredients.map((ing) => (
                              <option key={ing.id} value={ing.id}>
                                {ing.name} ({ing.unit})
                              </option>
                            ))}
                          </select>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <input
                              type="number"
                              min="0.001"
                              step="0.001"
                              className="edit-input"
                              value={row.quantity}
                              onChange={(e) => handleUpdateRecipeRow(index, 'quantity', e.target.value)}
                              placeholder="Takaran"
                              required
                            />
                            <span style={{ fontSize: '12px', fontWeight: 700, color: '#78685d', minWidth: '24px' }}>
                              {selectedIngredient?.unit || ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn-cancel"
                            disabled={recipeRows.length <= 1 || savingRecipe}
                            onClick={() => handleRemoveRecipeRow(index)}
                          >
                            Hapus
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {recipeError && (
                    <p role="alert" style={{ color: '#b91c1c', fontSize: '13px', marginBottom: '12px' }}>
                      {recipeError}
                    </p>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-secondary-action"
                      onClick={handleAddRecipeRow}
                      disabled={savingRecipe || recipeRows.length >= ingredients.length}
                    >
                      + Tambah Baris Bahan
                    </button>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn-cancel"
                        disabled={savingRecipe}
                        onClick={() => setRecipeModalProduct(null)}
                      >
                        Batal
                      </button>
                      <button type="submit" className="btn-save" disabled={savingRecipe}>
                        {savingRecipe ? 'Menyimpan...' : 'Simpan Resep'}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL TAUTKAN MODIFIER KE PRODUK */}
      {modifierModalProduct && (
        <div
          className="admin-modal-overlay"
          onClick={() => !savingProductModifiers && setModifierModalProduct(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <div>
                <h3>Modifier Produk: {modifierModalProduct.name}</h3>
                <p>Pilih modifier aktif yang akan muncul di Kasir saat produk ini dipilih.</p>
              </div>
              <button
                type="button"
                className="admin-modal-close"
                disabled={savingProductModifiers}
                onClick={() => setModifierModalProduct(null)}
              >
                ×
              </button>
            </div>

            <div className="admin-modal-body">
              <form onSubmit={handleSaveProductModifiers}>
                {activeModifiers.length === 0 ? (
                  <p style={{ padding: '16px 0', color: '#78685d', fontSize: '14px' }}>
                    Belum ada modifier aktif. Tambahkan modifier di tab &quot;Kelola Modifier&quot; terlebih dahulu.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px', maxHeight: '300px', overflowY: 'auto' }}>
                    {activeModifiers.map((mod) => {
                      const checked = selectedModifierIds.includes(mod.id);
                      return (
                        <label
                          key={mod.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '10px 12px',
                            borderRadius: '10px',
                            border: `1px solid ${checked ? '#d98236' : '#e6dcd0'}`,
                            backgroundColor: checked ? '#faf4ec' : '#ffffff',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleProductModifier(mod.id)}
                          />
                          <div>
                            <strong style={{ fontSize: '14px', color: '#241711' }}>{mod.name}</strong>
                            <div style={{ fontSize: '12px', color: '#78685d' }}>
                              {mod.type} • {mod.value}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                {productModifierError && (
                  <p role="alert" style={{ color: '#b91c1c', fontSize: '13px', marginBottom: '12px' }}>
                    {productModifierError}
                  </p>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn-cancel"
                    disabled={savingProductModifiers}
                    onClick={() => setModifierModalProduct(null)}
                  >
                    Batal
                  </button>
                  <button type="submit" className="btn-save" disabled={savingProductModifiers}>
                    {savingProductModifiers ? 'Menyimpan...' : 'Simpan Tautan Modifier'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}