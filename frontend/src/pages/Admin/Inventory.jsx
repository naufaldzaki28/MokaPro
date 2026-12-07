import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardNavbar from '../../components/DashboardNavbar/DashboardNavbar';
import RestockModal from '../../components/RestockModal/RestockModal';
import { apiFetch } from '../../lib/api';
import './Inventory.css';

function formatQuantity(value) {
  const num = Number(value || 0);
  return num.toLocaleString('id-ID', { maximumFractionDigits: 3 });
}

function formatDateTime(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toThreeDecimalString(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return null;
  }
  return num.toFixed(3);
}

export default function Inventory() {
  const [stocks, setStocks] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [recentRestocks, setRecentRestocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState('Semua');

  const [isRestockModalOpen, setIsRestockModalOpen] = useState(false);
  const [restockTargetId, setRestockTargetId] = useState('');
  const [restockModalKey, setRestockModalKey] = useState(0);

  // Create ingredient form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState({
    code: '',
    name: '',
    unit: 'g',
    minimum_stock: '0',
    initial_stock: '',
    active: true,
  });
  const [creatingIngredient, setCreatingIngredient] = useState(false);

  // Edit ingredient inline state
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    code: '',
    name: '',
    unit: 'g',
    minimum_stock: '0',
    active: true,
    can_change_unit: true,
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchInventoryData = useCallback(async () => {
    const inventoryResponse = await apiFetch('/api/admin/inventory');
    const inventoryPayload = await inventoryResponse.json();

    return {
      stocks: Array.isArray(inventoryPayload.data) ? inventoryPayload.data : [],
      lowStockItems: Array.isArray(inventoryPayload.low_stock) ? inventoryPayload.low_stock : [],
      recipes: Array.isArray(inventoryPayload.recipes) ? inventoryPayload.recipes : [],
      recentRestocks: Array.isArray(inventoryPayload.recent_restocks) ? inventoryPayload.recent_restocks : [],
    };
  }, []);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await fetchInventoryData();
      setStocks(result.stocks);
      setLowStockItems(result.lowStockItems);
      setRecipes(result.recipes);
      setRecentRestocks(result.recentRestocks);
    } catch (requestError) {
      setError(requestError.message || 'Gagal memuat data inventaris dari server.');
    } finally {
      setLoading(false);
    }
  }, [fetchInventoryData]);

  useEffect(() => {
    let cancelled = false;

    fetchInventoryData()
      .then((result) => {
        if (!cancelled) {
          setStocks(result.stocks);
          setLowStockItems(result.lowStockItems);
          setRecipes(result.recipes);
          setRecentRestocks(result.recentRestocks);
          setError('');
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message || 'Gagal memuat data inventaris dari server.');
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
  }, [fetchInventoryData]);

  const openRestockModal = (ingredientId = '') => {
    setError('');
    setFeedback('');
    setRestockTargetId(ingredientId ? String(ingredientId) : '');
    setRestockModalKey((prev) => prev + 1);
    setIsRestockModalOpen(true);
  };

  const handleRestockSave = async ({ ingredientId, quantity, reference, note }) => {
    setFeedback('');

    await apiFetch('/api/admin/restocks', {
      method: 'POST',
      body: JSON.stringify({
        reference,
        note: note || null,
        items: [
          {
            ingredient_id: Number(ingredientId),
            quantity: Number(quantity).toFixed(3),
          },
        ],
      }),
    });

    await loadInventory();
    setFeedback(`Stok berhasil ditambahkan (Ref: ${reference}).`);
  };

  const handleCreateIngredient = async (e) => {
    e.preventDefault();
    const minStock = toThreeDecimalString(createForm.minimum_stock);
    const hasInitialStock = String(createForm.initial_stock).trim() !== '';
    const initialStock = hasInitialStock ? toThreeDecimalString(createForm.initial_stock) : '0.000';

    if (
      !createForm.code.trim()
      || !createForm.name.trim()
      || !createForm.unit.trim()
      || minStock === null
      || initialStock === null
    ) {
      setError('Lengkapi kode, nama, satuan unit, stok awal, dan stok minimum bahan baku yang valid.');
      return;
    }

    setCreatingIngredient(true);
    setError('');
    setFeedback('');

    try {
      const response = await apiFetch('/api/admin/ingredients', {
        method: 'POST',
        body: JSON.stringify({
          code: createForm.code.trim(),
          name: createForm.name.trim(),
          unit: createForm.unit.trim(),
          minimum_stock: minStock,
          active: Boolean(createForm.active),
        }),
      });

      const payload = await response.json();
      const created = payload?.data;
      const initialNum = Number(initialStock);

      if (created?.id && initialNum > 0 && createForm.active) {
        const ref = `INIT-${created.code}-${Date.now().toString(36).toUpperCase()}`;
        await apiFetch('/api/admin/restocks', {
          method: 'POST',
          body: JSON.stringify({
            reference: ref,
            note: 'Stok awal saat tambah bahan',
            items: [
              {
                ingredient_id: Number(created.id),
                quantity: initialStock,
              },
            ],
          }),
        });
      }

      setCreateForm({
        code: '',
        name: '',
        unit: 'g',
        minimum_stock: '0',
        initial_stock: '',
        active: true,
      });
      setShowCreateForm(false);
      await loadInventory();
      setFeedback(
        initialNum > 0 && createForm.active
          ? 'Bahan baku baru dan stok awal berhasil ditambahkan.'
          : 'Bahan baku baru berhasil ditambahkan.',
      );
    } catch (requestError) {
      setError(requestError.message || 'Gagal menambahkan bahan baku.');
    } finally {
      setCreatingIngredient(false);
    }
  };

  const handleStartEdit = (item) => {
    setError('');
    setFeedback('');
    setEditingId(item.id);
    setEditForm({
      code: item.code || '',
      name: item.name || '',
      unit: item.unit || 'g',
      minimum_stock: String(Number(item.minimum_stock || 0)),
      active: Boolean(item.active),
      can_change_unit: item.can_change_unit !== false,
    });
  };

  const handleSaveEdit = async () => {
    const minStock = toThreeDecimalString(editForm.minimum_stock);
    if (!editForm.code.trim() || !editForm.name.trim() || !editForm.unit.trim() || minStock === null) {
      setError('Pastikan kode, nama, satuan unit, dan stok minimum valid.');
      return;
    }

    setSavingEdit(true);
    setError('');
    setFeedback('');

    try {
      const payload = {
        code: editForm.code.trim(),
        name: editForm.name.trim(),
        minimum_stock: minStock,
        active: Boolean(editForm.active),
      };

      if (editForm.can_change_unit) {
        payload.unit = editForm.unit.trim();
      }

      await apiFetch(`/api/admin/ingredients/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });

      setEditingId(null);
      await loadInventory();
      setFeedback('Data bahan baku berhasil diperbarui.');
    } catch (requestError) {
      setError(requestError.message || 'Gagal memperbarui data bahan baku.');
    } finally {
      setSavingEdit(false);
    }
  };

  const lowStockCount = lowStockItems.length;
  const activeIngredientCount = useMemo(
    () => stocks.filter((item) => item.active !== false).length,
    [stocks],
  );
  const configuredRecipesCount = useMemo(
    () => recipes.filter((p) => p.active_recipe && p.active_recipe.ingredients.length > 0).length,
    [recipes],
  );

  const filteredStocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stocks.filter((item) => {
      const matchFilter =
        stockFilter === 'Semua'
          ? true
          : stockFilter === 'Menipis'
            ? item.active !== false && Boolean(item.low_stock)
            : stockFilter === 'Aman'
              ? item.active !== false && !item.low_stock
              : item.active === false;

      const matchQuery =
        !q ||
        String(item.name || '').toLowerCase().includes(q) ||
        String(item.code || '').toLowerCase().includes(q);

      return matchFilter && matchQuery;
    });
  }, [stocks, stockFilter, searchQuery]);

  return (
    <div className="inventory-page">
      <DashboardNavbar storeName="Cabang Utama Toko" />

      <main className="inventory-main">
        <div className="inventory-container">
          {/* Top Page Header */}
          <div className="inventory-page-header">
            <div>
              <h1 className="inventory-page-title">Inventaris Bahan Baku &amp; Resep</h1>
              <p className="inventory-page-subtitle">
                Kelola stok gudang, batas minimum restock, serta takaran otomatis per porsi menu.
              </p>
            </div>

            <div className="inventory-top-actions">
              <button
                type="button"
                className="btn-inv-outline"
                onClick={() => openRestockModal('')}
                disabled={stocks.filter((s) => s.active !== false).length === 0}
              >
                + Input Restock
              </button>
              <button
                type="button"
                className="btn-inv-primary"
                onClick={() => {
                  setShowCreateForm((prev) => !prev);
                  setError('');
                  setFeedback('');
                }}
              >
                {showCreateForm ? 'Tutup Form' : '+ Tambah Bahan Baru'}
              </button>
            </div>
          </div>

          {/* 3 Summary KPI Cards */}
          <div className="inventory-kpi-grid">
            <div className="inventory-kpi-card">
              <span className="inventory-kpi-label">Total Bahan Baku Aktif</span>
              <strong className="inventory-kpi-val">{loading ? '...' : `${activeIngredientCount} Item`}</strong>
              <span className="inventory-kpi-sub">Terdaftar dari {stocks.length} total bahan</span>
            </div>

            <div className="inventory-kpi-card">
              <span className="inventory-kpi-label">Perlu Segera Restock</span>
              <strong className={`inventory-kpi-val ${lowStockCount > 0 ? 'danger' : 'good'}`}>
                {loading ? '...' : `${lowStockCount} Bahan`}
              </strong>
              <span className="inventory-kpi-sub">
                {lowStockCount > 0 ? 'Stok berada di bawah batas minimum' : 'Seluruh stok dalam batas aman'}
              </span>
            </div>

            <div className="inventory-kpi-card">
              <span className="inventory-kpi-label">Resep Menu Terkonfigurasi</span>
              <strong className="inventory-kpi-val accent">
                {loading ? '...' : `${configuredRecipesCount} / ${recipes.length} Menu`}
              </strong>
              <span className="inventory-kpi-sub">Otomatis memotong stok saat transaksi kasir</span>
            </div>
          </div>

          {/* Low Stock Warning Banner */}
          {lowStockCount > 0 && (
            <div className="alert-banner">
              <div className="alert-icon-wrap" aria-hidden="true">!</div>
              <div>
                <strong>Peringatan Stok Menipis ({lowStockCount} Bahan)</strong>
                <span>
                  Segera lakukan restock untuk: {lowStockItems.map((item) => item.name).join(', ')}.
                </span>
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="inventory-feedback inventory-feedback-error">
              {error}
            </div>
          )}

          {feedback && (
            <div role="status" className="inventory-feedback inventory-feedback-success">
              {feedback}
            </div>
          )}

          <div className="inventory-content">
            {/* Left Panel: Raw Materials Table */}
            <div className="inv-panel">
              <div className="inv-panel-header">
                <div>
                  <h3>Stok Bahan Baku (Otomatis Terpotong)</h3>
                  <span className="inv-panel-sub">Klik + Restock untuk menambah stok masuk</span>
                </div>
                <span className="inv-panel-badge">{filteredStocks.length} Item</span>
              </div>

              <div className="inv-panel-body">
                {showCreateForm && (
                  <form onSubmit={handleCreateIngredient} className="create-ingredient-form">
                    <div>
                      <label htmlFor="ing-code">Kode Bahan</label>
                      <input
                        id="ing-code"
                        type="text"
                        value={createForm.code}
                        onChange={(e) => setCreateForm({ ...createForm, code: e.target.value })}
                        placeholder="ING-BEANS-01"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="ing-name">Nama Bahan</label>
                      <input
                        id="ing-name"
                        type="text"
                        value={createForm.name}
                        onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                        placeholder="Biji Kopi Arabica"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="ing-unit">Satuan Unit</label>
                      <input
                        id="ing-unit"
                        type="text"
                        value={createForm.unit}
                        onChange={(e) => setCreateForm({ ...createForm, unit: e.target.value })}
                        placeholder="g / ml / pcs"
                        maxLength={16}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="ing-initial">Stok Awal</label>
                      <input
                        id="ing-initial"
                        type="number"
                        min="0"
                        step="0.001"
                        value={createForm.initial_stock}
                        onChange={(e) => setCreateForm({ ...createForm, initial_stock: e.target.value })}
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label htmlFor="ing-min">Min. Stok</label>
                      <input
                        id="ing-min"
                        type="number"
                        min="0"
                        step="0.001"
                        value={createForm.minimum_stock}
                        onChange={(e) => setCreateForm({ ...createForm, minimum_stock: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="ing-status">Status</label>
                      <select
                        id="ing-status"
                        value={createForm.active ? 'Aktif' : 'Nonaktif'}
                        onChange={(e) => setCreateForm({ ...createForm, active: e.target.value === 'Aktif' })}
                      >
                        <option value="Aktif">Aktif</option>
                        <option value="Nonaktif">Nonaktif</option>
                      </select>
                    </div>
                    <div className="create-form-submit">
                      <button type="submit" className="btn-inv-primary" disabled={creatingIngredient} style={{ width: '100%' }}>
                        {creatingIngredient ? 'Menyimpan...' : 'Simpan Bahan'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Filter & Search Toolbar */}
                <div className="inv-toolbar">
                  <input
                    type="text"
                    className="inv-search-input"
                    placeholder="Cari nama atau kode bahan..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <div className="inv-filter-pills">
                    {['Semua', 'Menipis', 'Aman', 'Nonaktif'].map((status) => (
                      <button
                        key={status}
                        type="button"
                        className={`inv-filter-btn ${stockFilter === status ? 'active' : ''}`}
                        onClick={() => setStockFilter(status)}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                {loading ? (
                  <p role="status" className="inventory-empty-state">
                    Memuat data inventaris...
                  </p>
                ) : filteredStocks.length === 0 ? (
                  <p className="inventory-empty-state">
                    {stocks.length === 0
                      ? 'Belum ada bahan baku terdaftar. Klik "+ Tambah Bahan Baru" untuk menambahkan.'
                      : 'Tidak ada bahan baku yang cocok dengan pencarian atau filter saat ini.'}
                  </p>
                ) : (
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Bahan Baku</th>
                          <th>Stok Tersedia</th>
                          <th>Min. Stok</th>
                          <th>Status</th>
                          <th>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStocks.map((item) => {
                          const avail = Number(item.available_quantity || 0);
                          const min = Number(item.minimum_stock || 0);
                          const ratioPct = min > 0 ? Math.min(100, Math.round((avail / (min * 2)) * 100)) : 100;

                          return (
                            <tr key={item.id}>
                              {editingId === item.id ? (
                                <>
                                  <td>
                                    <div className="inline-edit-stack">
                                      <input
                                        type="text"
                                        value={editForm.code}
                                        onChange={(e) => setEditForm({ ...editForm, code: e.target.value })}
                                        placeholder="Kode"
                                        aria-label="Kode bahan"
                                      />
                                      <input
                                        type="text"
                                        value={editForm.name}
                                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                        placeholder="Nama bahan"
                                        aria-label="Nama bahan"
                                      />
                                      <div className="inline-unit-row">
                                        <label htmlFor={`edit-unit-${item.id}`}>Satuan:</label>
                                        <input
                                          id={`edit-unit-${item.id}`}
                                          type="text"
                                          value={editForm.unit}
                                          onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
                                          maxLength={16}
                                          disabled={!editForm.can_change_unit}
                                          title={editForm.can_change_unit
                                            ? 'Satuan unit'
                                            : 'Satuan tidak dapat diubah karena bahan sudah memiliki riwayat stok atau resep'}
                                        />
                                      </div>
                                    </div>
                                  </td>
                                  <td>
                                    <strong>{formatQuantity(item.available_quantity)}</strong> {item.unit}
                                  </td>
                                  <td>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.001"
                                      value={editForm.minimum_stock}
                                      onChange={(e) => setEditForm({ ...editForm, minimum_stock: e.target.value })}
                                      className="inline-min-input"
                                      aria-label="Minimum stok"
                                    />
                                  </td>
                                  <td>
                                    <select
                                      value={editForm.active ? 'Aktif' : 'Nonaktif'}
                                      onChange={(e) => setEditForm({ ...editForm, active: e.target.value === 'Aktif' })}
                                      className="inline-status-select"
                                      aria-label="Status bahan"
                                    >
                                      <option value="Aktif">Aktif</option>
                                      <option value="Nonaktif">Nonaktif</option>
                                    </select>
                                  </td>
                                  <td>
                                    <div className="row-actions">
                                      <button
                                        type="button"
                                        className="btn-table btn-save-inline"
                                        disabled={savingEdit}
                                        onClick={handleSaveEdit}
                                      >
                                        {savingEdit ? '...' : 'Simpan'}
                                      </button>
                                      <button
                                        type="button"
                                        className="btn-table btn-cancel-inline"
                                        disabled={savingEdit}
                                        onClick={() => setEditingId(null)}
                                      >
                                        Batal
                                      </button>
                                    </div>
                                  </td>
                                </>
                              ) : (
                                <>
                                  <td>
                                    <strong className="item-name-title">{item.name}</strong>
                                    <div className="item-code-sub">
                                      {item.code}{item.active === false ? ' • Nonaktif' : ''}
                                    </div>
                                  </td>
                                  <td>
                                    <div className="stock-qty-wrap">
                                      <span>
                                        <strong>{formatQuantity(item.available_quantity)}</strong> {item.unit}
                                      </span>
                                      <div className="stock-mini-bar">
                                        <div
                                          className={`stock-mini-fill ${item.low_stock ? 'low' : 'safe'}`}
                                          style={{ width: `${ratioPct}%` }}
                                        />
                                      </div>
                                    </div>
                                    {Number(item.reserved_quantity) > 0 && (
                                      <div className="reserved-sub">
                                        Aktual: {formatQuantity(item.actual_quantity)} (-{formatQuantity(item.reserved_quantity)} reserved)
                                      </div>
                                    )}
                                  </td>
                                  <td className="min-stock-cell">
                                    {formatQuantity(item.minimum_stock)} {item.unit}
                                  </td>
                                  <td>
                                    <span className={`status ${!item.active || item.low_stock ? 'low' : 'safe'}`}>
                                      {!item.active ? 'Nonaktif' : (item.low_stock ? 'Menipis' : 'Aman')}
                                    </span>
                                  </td>
                                  <td>
                                    <div className="row-actions">
                                      {item.active !== false && (
                                        <button
                                          type="button"
                                          className="btn-table btn-quick-restock"
                                          onClick={() => openRestockModal(item.id)}
                                        >
                                          + Restock
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        className="btn-table btn-edit-row"
                                        onClick={() => handleStartEdit(item)}
                                      >
                                        Edit
                                      </button>
                                    </div>
                                  </td>
                                </>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Right Panel: Recipes Per Portion */}
            <div className="inv-panel">
              <div className="inv-panel-header">
                <div>
                  <h3>Resep &amp; Potong Stok Per Porsi</h3>
                  <span className="inv-panel-sub">Takaran terpotong saat pesanan dibayar</span>
                </div>
                <Link to="/admin/menu" className="recipe-manage-link">
                  Atur Resep →
                </Link>
              </div>

              <div className="inv-panel-body">
                {recipes.length === 0 ? (
                  <p className="inventory-empty-state">Belum ada produk aktif.</p>
                ) : (
                  <div className="recipe-list-stack">
                    {recipes.map((product) => (
                      <div key={product.id} className="recipe-card">
                        <div className="recipe-card-header">
                          <h4>{product.name}</h4>
                          <span className={`recipe-version-badge ${product.active_recipe ? 'configured' : 'missing'}`}>
                            {product.active_recipe ? `v${product.active_recipe.version}` : 'Belum diatur'}
                          </span>
                        </div>
                        {product.active_recipe && product.active_recipe.ingredients.length > 0 ? (
                          product.active_recipe.ingredients.map((ing) => (
                            <p key={ing.ingredient_id}>
                              <span>• {ing.name}</span>
                              <span className="recipe-qty-deduct">
                                -{formatQuantity(ing.quantity)} {ing.unit} / porsi
                              </span>
                            </p>
                          ))
                        ) : (
                          <p className="recipe-empty-note">
                            <span>Belum ada takaran bahan baku.</span>
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Panel: Restock History */}
          {recentRestocks.length > 0 && (
            <section className="inv-panel restock-history-panel">
              <div className="inv-panel-header">
                <div>
                  <h3>Riwayat Restock Terbaru</h3>
                  <span className="inv-panel-sub">Log penambahan stok masuk ke gudang</span>
                </div>
                <span className="inv-panel-badge">{recentRestocks.length} Catatan</span>
              </div>

              <div className="inv-panel-body">
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Referensi</th>
                        <th>Waktu</th>
                        <th>Bahan &amp; Tambahan</th>
                        <th>Petugas</th>
                        <th>Catatan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentRestocks.map((restock) => (
                        <tr key={restock.id}>
                          <td><strong className="ref-mono">{restock.reference}</strong></td>
                          <td>{formatDateTime(restock.created_at)}</td>
                          <td>
                            <div className="restock-items-list">
                              {(restock.items || []).map((item) => (
                                <span key={`${restock.id}-${item.ingredient_id}`} className="restock-item-pill">
                                  +{formatQuantity(item.quantity)} {item.unit} {item.name}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td>{restock.created_by_name || '-'}</td>
                          <td>{restock.note || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* Dark Espresso Footer */}
      <footer className="inventory-footer">
        <div className="inventory-footer-container">
          <p className="inventory-footer-copy">© 2026 MokaPro POS &amp; Roastery OS.</p>
          <div className="inventory-footer-status">
            <div className="status-indicator">
              <span className="status-dot"></span>
              <span className="status-text">Cloud Tersinkronisasi</span>
            </div>
            <span className="status-separator">•</span>
            <span className="terminal-id">Inventory Console #01</span>
          </div>
        </div>
      </footer>

      {isRestockModalOpen && (
        <RestockModal
          key={restockModalKey}
          isOpen={isRestockModalOpen}
          onClose={() => setIsRestockModalOpen(false)}
          stocks={stocks}
          initialIngredientId={restockTargetId}
          onSave={handleRestockSave}
        />
      )}
    </div>
  );
}