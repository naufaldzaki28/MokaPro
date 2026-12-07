import { useCallback, useEffect, useState } from 'react';
import DashboardNavbar from '../../components/DashboardNavbar/DashboardNavbar';
import { apiFetch } from '../../lib/api';
import './Tables.css';

export default function Tables() {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Form Tambah / Edit
  const [editingTable, setEditingTable] = useState(null);
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(4);
  const [active, setActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchTables = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiFetch('/api/admin/tables');
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.message || 'Gagal memuat daftar meja.');
      }
      setTables(Array.isArray(payload.data) ? payload.data : []);
      setError('');
    } catch (err) {
      setError(err.message || 'Tidak dapat memuat daftar meja.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTables();
  }, [fetchTables]);

  const resetForm = () => {
    setEditingTable(null);
    setName('');
    setCapacity(4);
    setActive(true);
  };

  const handleEditClick = (table) => {
    setEditingTable(table);
    setName(table.name);
    setCapacity(table.capacity);
    setActive(Boolean(table.active));
    setNotice('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setNotice('');

    try {
      const url = editingTable
        ? `/api/admin/tables/${editingTable.id}`
        : '/api/admin/tables';
      const method = editingTable ? 'PATCH' : 'POST';

      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          capacity: Number(capacity),
          active,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const firstValidationError = payload.errors
          ? Object.values(payload.errors).flat()[0]
          : null;
        throw new Error(firstValidationError || payload.message || 'Gagal menyimpan data meja.');
      }

      setNotice(payload.message || (editingTable ? 'Meja diperbarui.' : 'Meja ditambahkan.'));
      resetForm();
      fetchTables();
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan saat menyimpan meja.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (table) => {
    setError('');
    setNotice('');
    try {
      const response = await apiFetch(`/api/admin/tables/${table.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !table.active }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message || 'Gagal mengubah status meja.');
      }
      setNotice(`Status ${table.name} diperbarui.`);
      fetchTables();
    } catch (err) {
      setError(err.message || 'Gagal memperbarui status aktif meja.');
    }
  };

  const handleClearTable = async (table) => {
    if (!window.confirm(`Tandai ${table.name} sudah selesai dan kosongkan meja?`)) return;
    setError('');
    setNotice('');
    try {
      const response = await apiFetch(`/api/tables/${table.id}/clear`, {
        method: 'POST',
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message || 'Gagal mengosongkan meja.');
      }
      setNotice(payload.message || `${table.name} berhasil dikosongkan.`);
      fetchTables();
    } catch (err) {
      setError(err.message || 'Gagal mengosongkan meja.');
    }
  };

  const handleDelete = async (table) => {
    if (!window.confirm(`Hapus permanen "${table.name}"?`)) return;
    setError('');
    setNotice('');
    try {
      const response = await apiFetch(`/api/admin/tables/${table.id}`, {
        method: 'DELETE',
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message || 'Gagal menghapus meja.');
      }
      setNotice(payload.message || 'Meja dihapus.');
      if (editingTable?.id === table.id) resetForm();
      fetchTables();
    } catch (err) {
      setError(err.message || 'Meja tidak dapat dihapus.');
    }
  };

  const totalTables = tables.length;
  const activeTables = tables.filter((t) => t.active).length;
  const occupiedTables = tables.filter((t) => t.occupied).length;

  return (
    <div className="admin-tables-page">
      <DashboardNavbar />

      <main className="admin-tables-main">
        <div className="admin-tables-header">
          <div>
            <h1>Manajemen Meja</h1>
            <p>Atur daftar nomor meja, kapasitas kursi, dan ketersediaan denah Dine-In kasir.</p>
          </div>
        </div>

        {/* Ringkasan Statistik */}
        <section className="admin-tables-stats">
          <div className="stat-card">
            <span className="stat-label">Total Terdaftar</span>
            <strong className="stat-value">{totalTables} Meja</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Meja Aktif di Kasir</span>
            <strong className="stat-value text-green">{activeTables} Meja</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Sedang Terisi</span>
            <strong className="stat-value text-amber">{occupiedTables} Meja</strong>
          </div>
        </section>

        {error && <div className="admin-alert error" role="alert">{error}</div>}
        {notice && <div className="admin-alert success" role="status">{notice}</div>}

        <div className="admin-tables-layout">
          {/* Panel Form Tambah / Edit */}
          <section className="admin-tables-card form-panel">
            <h2>{editingTable ? `Edit ${editingTable.name}` : 'Tambah Meja Baru'}</h2>
            <form onSubmit={handleSubmit} className="table-form">
              <div className="form-group">
                <label htmlFor="table-name">Nama / Nomor Meja</label>
                <input
                  id="table-name"
                  type="text"
                  placeholder="Contoh: Meja 09, VIP 01, Outdoor 03"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="table-capacity">Kapasitas Kursi</label>
                <input
                  id="table-capacity"
                  type="number"
                  min="1"
                  max="50"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  required
                />
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                />
                <span>Aktifkan di layar Denah Meja Kasir</span>
              </label>

              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? 'Menyimpan...' : editingTable ? 'Simpan Perubahan' : '+ Tambah Meja'}
                </button>
                {editingTable && (
                  <button type="button" className="btn-secondary" onClick={resetForm}>
                    Batal
                  </button>
                )}
              </div>
            </form>
          </section>

          {/* Panel Daftar Meja */}
          <section className="admin-tables-card list-panel">
            <div className="list-panel-header">
              <h2>Daftar Meja ({totalTables})</h2>
            </div>

            {loading ? (
              <p className="empty-state" role="status">Memuat daftar meja...</p>
            ) : tables.length === 0 ? (
              <p className="empty-state">Belum ada meja terdaftar.</p>
            ) : (
              <div className="table-responsive-wrapper">
                <table className="admin-data-table">
                  <thead>
                    <tr>
                      <th>Nama Meja</th>
                      <th>Kapasitas</th>
                      <th>Status</th>
                      <th>Kondisi</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tables.map((table) => (
                      <tr key={table.id}>
                        <td className="font-bold">{table.name}</td>
                        <td>{table.capacity} Kursi</td>
                        <td>
                          <span className={`badge ${table.active ? 'badge-active' : 'badge-inactive'}`}>
                            {table.active ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${table.occupied ? 'badge-occupied' : 'badge-available'}`}>
                            {table.occupied ? 'Terisi' : 'Kosong'}
                          </span>
                        </td>
                        <td>
                          <div className="action-buttons">
                            {table.occupied && (
                              <button
                                type="button"
                                className="btn-mini btn-clear"
                                onClick={() => handleClearTable(table)}
                              >
                                Kosongkan
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-mini btn-edit"
                              onClick={() => handleEditClick(table)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn-mini btn-toggle"
                              onClick={() => handleToggleActive(table)}
                            >
                              {table.active ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              type="button"
                              className="btn-mini btn-delete"
                              disabled={table.occupied}
                              title={table.occupied ? 'Kosongkan meja terlebih dahulu' : 'Hapus meja'}
                              onClick={() => handleDelete(table)}
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}