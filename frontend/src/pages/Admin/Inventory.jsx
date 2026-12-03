import { useCallback, useEffect, useState } from 'react';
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

  return (
    <div className="inventory-page">
      <DashboardNavbar />
      <main className="inventory-main">
        {lowStockCount > 0 && (
          <div className="alert-banner">
            ⚠️ <strong>Peringatan Stok Menipis</strong> <br />
            <span>
              {lowStockCount} bahan berada di bawah ambang batas minimum stok
              ({lowStockItems.map((item) => item.name).join(', ')}).
            </span>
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
          <div className="raw-materials-panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
              <h3>Inventaris Bahan Raw (Otomatis Terpotong)</h3>
              <div className="inventory-actions">
                <button
                  type="button"
                  className="btn-restock btn-restock-secondary"
                  onClick={() => {
                    setShowCreateForm((prev) => !prev);
                    setError('');
                    setFeedback('');
                  }}
                >
                  {showCreateForm ? 'Tutup Form' : '+ Tambah Bahan'}
                </button>
              </div>
            </div>

            {showCreateForm && (
              <form onSubmit={handleCreateIngredient} className="create-ingredient-form">
                <div>
                  <label htmlFor="ing-code">Kode Bahan</label>
                  <input
                    id="ing-code"
                    type="text"
                    value={createForm.code}
                    onChange={(e) => setCreateForm({ ...createForm, code: e.target.value })}
                    placeholder="Contoh: BEANS-01"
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
                  <label htmlFor="ing-initial">Stok Awal (Opsional)</label>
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
                <div>
                  <button type="submit" className="btn-restock" disabled={creatingIngredient} style={{ width: '100%' }}>
                    {creatingIngredient ? 'Menyimpan...' : 'Simpan Bahan'}
                  </button>
                </div>
              </form>
            )}

            {loading ? (
              <p role="status" className="inventory-empty-state">
                Memuat data inventaris...
              </p>
            ) : stocks.length === 0 ? (
              <p className="inventory-empty-state">
                Belum ada bahan baku terdaftar. Klik &quot;+ Tambah Bahan&quot; untuk menambahkan.
              </p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Bahan Raw</th>
                      <th>Tersedia</th>
                      <th>Min. Stok</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stocks.map((item) => (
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
                                  className="btn-restock-small btn-save-inline"
                                  disabled={savingEdit}
                                  onClick={handleSaveEdit}
                                >
                                  {savingEdit ? '...' : 'Simpan'}
                                </button>
                                <button
                                  type="button"
                                  className="btn-restock-small btn-cancel-inline"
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
                              <strong>{item.name}</strong>
                              <div className="item-code-sub">
                                {item.code}{item.active === false ? ' • Nonaktif' : ''}
                              </div>
                            </td>
                            <td>
                              <strong>{formatQuantity(item.available_quantity)}</strong> {item.unit}
                              {Number(item.reserved_quantity) > 0 && (
                                <div className="reserved-sub">
                                  Aktual: {formatQuantity(item.actual_quantity)} (-{formatQuantity(item.reserved_quantity)} reserved)
                                </div>
                              )}
                            </td>
                            <td>{formatQuantity(item.minimum_stock)} {item.unit}</td>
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
                                    className="btn-restock-small btn-quick-restock"
                                    onClick={() => openRestockModal(item.id)}
                                  >
                                    + Restock
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn-restock-small"
                                  onClick={() => handleStartEdit(item)}
                                >
                                  Edit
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

          <div className="recipe-panel">
            <div className="recipe-panel-header">
              <h3>Resep &amp; Potong Stok Per Porsi</h3>
              <Link to="/admin/menu" className="recipe-manage-link">
                Atur Resep →
              </Link>
            </div>
            <p className="subtitle">Pengurangan stok terjadi otomatis saat pembayaran di Kasir.</p>

            {recipes.length === 0 ? (
              <p style={{ color: '#7a6d64', fontSize: '14px' }}>Belum ada produk aktif.</p>
            ) : (
              recipes.map((product) => (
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
                        <span>-{formatQuantity(ing.quantity)} {ing.unit} / porsi</span>
                      </p>
                    ))
                  ) : (
                    <p className="recipe-empty-note">
                      <span>Belum ada takaran bahan baku.</span>
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {recentRestocks.length > 0 && (
          <section className="restock-history-panel">
            <div className="panel-header" style={{ marginBottom: '12px' }}>
              <h3>Riwayat Restock Terbaru</h3>
            </div>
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
                      <td><strong>{restock.reference}</strong></td>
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
          </section>
        )}
      </main>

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
