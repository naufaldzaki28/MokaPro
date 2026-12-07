import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/useAuth';
import DashboardNavbar from '../../components/DashboardNavbar/DashboardNavbar';
import { apiFetch } from '../../lib/api';
import './Employees.css';

const ROLE_OPTIONS = [
  { value: 'cashier', label: 'Kasir' },
  { value: 'barista', label: 'Barista' },
  { value: 'admin', label: 'Admin' },
];

const ROLE_LABELS = {
  admin: 'Admin',
  cashier: 'Kasir',
  barista: 'Barista',
};

function getInitials(name) {
  if (!name) return 'ST';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function Employees() {
  const { user: currentUser } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Search & Role filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('Semua');

  // Create employee form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    role: 'cashier',
    pin: '',
    active: true,
  });
  const [creating, setCreating] = useState(false);

  // Edit employee inline state
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    role: 'cashier',
    active: true,
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  // Reset PIN modal state
  const [pinModalEmployee, setPinModalEmployee] = useState(null);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [resettingPin, setResettingPin] = useState(false);
  const [pinError, setPinError] = useState('');

  const fetchEmployees = useCallback(async () => {
    const response = await apiFetch('/api/admin/users');
    const payload = await response.json();
    return Array.isArray(payload.data) ? payload.data : [];
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchEmployees()
      .then((data) => {
        if (!cancelled) {
          setEmployees(data);
          setError('');
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message || 'Gagal memuat daftar karyawan.');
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
  }, [fetchEmployees]);

  const handleCreateEmployee = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');

    if (!createForm.name.trim()) {
      setError('Nama karyawan wajib diisi.');
      return;
    }

    if (!/^\d{6}$/.test(createForm.pin)) {
      setError('PIN harus terdiri dari tepat 6 digit angka.');
      return;
    }

    setCreating(true);
    try {
      const response = await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: createForm.name.trim(),
          email: createForm.email.trim() || null,
          role: createForm.role,
          pin: createForm.pin,
          active: Boolean(createForm.active),
        }),
      });

      const payload = await response.json();
      const created = payload.data;

      setEmployees((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setCreateForm({
        name: '',
        email: '',
        role: 'cashier',
        pin: '',
        active: true,
      });
      setShowCreateForm(false);
      setFeedback(`Akun karyawan "${created.name}" berhasil ditambahkan.`);
    } catch (requestError) {
      setError(requestError.message || 'Gagal menambahkan akun karyawan.');
    } finally {
      setCreating(false);
    }
  };

  const handleStartEdit = (emp) => {
    setError('');
    setFeedback('');
    setEditingId(emp.id);
    setEditForm({
      name: emp.name || '',
      role: emp.role || 'cashier',
      active: Boolean(emp.active),
    });
  };

  const handleSaveEdit = async () => {
    if (!editForm.name.trim()) {
      setError('Nama karyawan tidak boleh kosong.');
      return;
    }

    setSavingEdit(true);
    setError('');
    setFeedback('');

    try {
      const response = await apiFetch(`/api/admin/users/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editForm.name.trim(),
          role: editForm.role,
          active: Boolean(editForm.active),
        }),
      });

      const payload = await response.json();
      const updated = payload.data;

      setEmployees((prev) =>
        prev
          .map((emp) => (emp.id === editingId ? updated : emp))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      setEditingId(null);
      setFeedback(`Data karyawan "${updated.name}" berhasil diperbarui.`);
    } catch (requestError) {
      setError(requestError.message || 'Gagal menyimpan perubahan karyawan.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (emp) => {
    setTogglingId(emp.id);
    setError('');
    setFeedback('');

    try {
      const response = await apiFetch(`/api/admin/users/${emp.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !emp.active }),
      });

      const payload = await response.json();
      const updated = payload.data;

      setEmployees((prev) => prev.map((item) => (item.id === emp.id ? updated : item)));
      setFeedback(
        updated.active
          ? `Akun "${updated.name}" berhasil diaktifkan.`
          : `Akun "${updated.name}" berhasil dinonaktifkan.`,
      );
    } catch (requestError) {
      setError(requestError.message || 'Gagal mengubah status akun karyawan.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleOpenPinModal = (emp) => {
    setPinModalEmployee(emp);
    setNewPin('');
    setConfirmPin('');
    setPinError('');
  };

  const handleResetPin = async (e) => {
    e.preventDefault();
    if (!pinModalEmployee) return;

    if (!/^\d{6}$/.test(newPin)) {
      setPinError('PIN baru harus terdiri dari tepat 6 digit angka.');
      return;
    }

    if (newPin !== confirmPin) {
      setPinError('Konfirmasi PIN tidak cocok.');
      return;
    }

    setResettingPin(true);
    setPinError('');

    try {
      await apiFetch(`/api/admin/users/${pinModalEmployee.id}/pin`, {
        method: 'PATCH',
        body: JSON.stringify({ pin: newPin }),
      });

      setFeedback(`PIN untuk "${pinModalEmployee.name}" berhasil direset dan status lockout dibuka.`);
      setPinModalEmployee(null);
      setNewPin('');
      setConfirmPin('');
    } catch (requestError) {
      setPinError(requestError.message || 'Gagal mereset PIN karyawan.');
    } finally {
      setResettingPin(false);
    }
  };

  const activeCount = useMemo(
    () => employees.filter((e) => e.active).length,
    [employees],
  );

  const roleSummary = useMemo(() => {
    let admin = 0;
    let cashier = 0;
    let barista = 0;
    employees.forEach((e) => {
      if (e.role === 'admin') admin += 1;
      else if (e.role === 'barista') barista += 1;
      else cashier += 1;
    });
    return { admin, cashier, barista };
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      const matchRole = roleFilter === 'Semua' || emp.role === roleFilter;
      const matchQuery =
        !q ||
        String(emp.name || '').toLowerCase().includes(q) ||
        String(emp.email || '').toLowerCase().includes(q);
      return matchRole && matchQuery;
    });
  }, [employees, roleFilter, searchQuery]);

  return (
    <div className="employees-page">
      <DashboardNavbar storeName="Cabang Utama Toko" />

      <main className="employees-main">
        <div className="employees-container">
          {/* Header */}
          <div className="employees-header">
            <div>
              <h1 className="employees-title">Kelola Akun &amp; PIN Karyawan</h1>
              <p className="employees-subtitle">
                Atur hak akses operasional staf kasir, barista, pengelola, dan reset kode PIN login.
              </p>
            </div>
            <button
              type="button"
              className="emp-btn-primary"
              onClick={() => {
                setShowCreateForm((prev) => !prev);
                setError('');
                setFeedback('');
              }}
            >
              {showCreateForm ? 'Tutup Form' : '+ Tambah Karyawan'}
            </button>
          </div>

          {/* 3 Summary KPI Cards */}
          <div className="emp-kpi-grid">
            <div className="emp-kpi-card">
              <span className="emp-kpi-label">Karyawan Aktif</span>
              <strong className="emp-kpi-val good">{loading ? '...' : `${activeCount} Staf`}</strong>
              <span className="emp-kpi-sub">Dari total {employees.length} akun terdaftar</span>
            </div>

            <div className="emp-kpi-card">
              <span className="emp-kpi-label">Komposisi Peran Tim</span>
              <strong className="emp-kpi-val accent">
                {loading
                  ? '...'
                  : `${roleSummary.admin} Admin · ${roleSummary.cashier} Kasir · ${roleSummary.barista} Barista`}
              </strong>
              <span className="emp-kpi-sub">Distribusi akses modul sistem</span>
            </div>

            <div className="emp-kpi-card">
              <span className="emp-kpi-label">Otentikasi Terminal</span>
              <strong className="emp-kpi-val">PIN 6-Digit</strong>
              <span className="emp-kpi-sub">Auto-lockout proteksi percobaan login</span>
            </div>
          </div>

          {error && (
            <div role="alert" className="emp-banner emp-banner-error">
              {error}
            </div>
          )}

          {feedback && (
            <div role="status" className="emp-banner emp-banner-success">
              {feedback}
            </div>
          )}

          {showCreateForm && (
            <div className="emp-panel-card" style={{ marginBottom: '22px' }}>
              <div className="emp-panel-header">
                <div>
                  <h3>Tambah Karyawan Baru</h3>
                  <span className="emp-panel-sub">PIN 6 digit angka digunakan staf untuk masuk ke terminal POS</span>
                </div>
              </div>
              <div className="emp-panel-body">
                <form onSubmit={handleCreateEmployee} className="emp-create-grid">
                  <div>
                    <label className="emp-label" htmlFor="emp-name">Nama Karyawan</label>
                    <input
                      id="emp-name"
                      type="text"
                      className="emp-input"
                      value={createForm.name}
                      onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                      placeholder="Contoh: Kasir 02"
                      required
                    />
                  </div>
                  <div>
                    <label className="emp-label" htmlFor="emp-email">Email (Opsional)</label>
                    <input
                      id="emp-email"
                      type="email"
                      className="emp-input"
                      value={createForm.email}
                      onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                      placeholder="Otomatis dibuat jika kosong"
                    />
                  </div>
                  <div>
                    <label className="emp-label" htmlFor="emp-role">Peran (Role)</label>
                    <select
                      id="emp-role"
                      className="emp-input"
                      value={createForm.role}
                      onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="emp-label" htmlFor="emp-pin">PIN (6 Digit Angka)</label>
                    <input
                      id="emp-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      className="emp-input"
                      value={createForm.pin}
                      onChange={(e) => setCreateForm({ ...createForm, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                      placeholder="6 angka"
                      required
                    />
                  </div>
                  <div>
                    <label className="emp-label" htmlFor="emp-active">Status</label>
                    <select
                      id="emp-active"
                      className="emp-input"
                      value={createForm.active ? 'Aktif' : 'Nonaktif'}
                      onChange={(e) => setCreateForm({ ...createForm, active: e.target.value === 'Aktif' })}
                    >
                      <option value="Aktif">Aktif</option>
                      <option value="Nonaktif">Nonaktif</option>
                    </select>
                  </div>
                  <div>
                    <button type="submit" className="emp-btn-save" disabled={creating} style={{ width: '100%' }}>
                      {creating ? 'Menyimpan...' : 'Simpan Karyawan'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Main Staff Panel */}
          <div className="emp-panel-card">
            <div className="emp-panel-header">
              <div>
                <h3>Daftar Akun Karyawan</h3>
                <span className="emp-panel-sub">Kelola peran akses, status aktif, atau atur ulang PIN login staf</span>
              </div>
              <span className="emp-panel-badge">{filteredEmployees.length} Akun</span>
            </div>

            <div className="emp-panel-body">
              {/* Search & Role Filter Toolbar */}
              <div className="emp-toolbar">
                <input
                  type="text"
                  className="emp-search-input"
                  placeholder="Cari nama atau email karyawan..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <div className="emp-filter-pills">
                  {[
                    { value: 'Semua', label: 'Semua' },
                    { value: 'admin', label: 'Admin' },
                    { value: 'cashier', label: 'Kasir' },
                    { value: 'barista', label: 'Barista' },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      className={`emp-filter-btn ${roleFilter === item.value ? 'active' : ''}`}
                      onClick={() => setRoleFilter(item.value)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {loading ? (
                <p role="status" className="emp-empty-state">
                  Memuat daftar karyawan...
                </p>
              ) : filteredEmployees.length === 0 ? (
                <p className="emp-empty-state">
                  {employees.length === 0
                    ? 'Belum ada akun karyawan terdaftar.'
                    : 'Tidak ada karyawan yang cocok dengan pencarian atau filter peran saat ini.'}
                </p>
              ) : (
                <div className="table-scroll">
                  <table className="employees-table">
                    <thead>
                      <tr>
                        <th>Karyawan</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEmployees.map((emp) => {
                        const isSelf = currentUser?.id === emp.id;

                        return (
                          <tr key={emp.id}>
                            {editingId === emp.id ? (
                              <>
                                <td>
                                  <input
                                    type="text"
                                    className="emp-input"
                                    value={editForm.name}
                                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                  />
                                </td>
                                <td>
                                  <select
                                    className="emp-input"
                                    value={editForm.role}
                                    disabled={isSelf}
                                    onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                                  >
                                    {ROLE_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                  </select>
                                </td>
                                <td>
                                  <select
                                    className="emp-input"
                                    value={editForm.active ? 'Aktif' : 'Nonaktif'}
                                    disabled={isSelf}
                                    onChange={(e) => setEditForm({ ...editForm, active: e.target.value === 'Aktif' })}
                                  >
                                    <option value="Aktif">Aktif</option>
                                    <option value="Nonaktif">Nonaktif</option>
                                  </select>
                                </td>
                                <td>
                                  <div className="emp-actions-row">
                                    <button
                                      type="button"
                                      className="emp-btn-save"
                                      disabled={savingEdit}
                                      onClick={handleSaveEdit}
                                    >
                                      {savingEdit ? 'Menyimpan...' : 'Simpan'}
                                    </button>
                                    <button
                                      type="button"
                                      className="emp-btn-danger"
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
                                  <div className="emp-profile-cell">
                                    <div className={`emp-avatar role-${emp.role || 'cashier'}`}>
                                      {getInitials(emp.name)}
                                    </div>
                                    <div>
                                      <div className="emp-name-row">
                                        <strong>{emp.name}</strong>
                                        {isSelf && <span className="emp-self-tag">Anda</span>}
                                      </div>
                                      <div className="emp-email-sub">{emp.email}</div>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  <span className={`emp-role-badge role-${emp.role || 'cashier'}`}>
                                    {ROLE_LABELS[emp.role] || emp.role || '-'}
                                  </span>
                                </td>
                                <td>
                                  <span className={`emp-status-badge ${emp.active ? 'active' : 'inactive'}`}>
                                    {emp.active ? 'Aktif' : 'Nonaktif'}
                                  </span>
                                </td>
                                <td>
                                  <div className="emp-actions-row">
                                    <button
                                      type="button"
                                      className="emp-btn-dark"
                                      onClick={() => handleStartEdit(emp)}
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      className="emp-btn-secondary"
                                      disabled={isSelf || togglingId === emp.id}
                                      title={isSelf ? 'Tidak dapat menonaktifkan akun sendiri' : ''}
                                      onClick={() => handleToggleActive(emp)}
                                    >
                                      {togglingId === emp.id
                                        ? '...'
                                        : (emp.active ? 'Nonaktifkan' : 'Aktifkan')}
                                    </button>
                                    <button
                                      type="button"
                                      className="emp-btn-secondary"
                                      onClick={() => handleOpenPinModal(emp)}
                                    >
                                      Reset PIN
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
        </div>
      </main>

      {/* Dark Espresso Footer */}
      <footer className="emp-footer">
        <div className="emp-footer-container">
          <p className="emp-footer-copy">© 2026 MokaPro POS &amp; Roastery OS.</p>
          <div className="emp-footer-status">
            <div className="status-indicator">
              <span className="status-dot"></span>
              <span className="status-text">Cloud Tersinkronisasi</span>
            </div>
            <span className="status-separator">•</span>
            <span className="terminal-id">Staff Access #01</span>
          </div>
        </div>
      </footer>

      {/* Reset PIN Modal */}
      {pinModalEmployee && (
        <div
          className="emp-modal-overlay"
          onClick={() => !resettingPin && setPinModalEmployee(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="emp-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="emp-modal-header">
              <div>
                <h3>Reset PIN: {pinModalEmployee.name}</h3>
                <p>
                  PIN baru (6 digit angka) akan langsung aktif dan membuka lockout login jika terkunci.
                </p>
              </div>
              <button
                type="button"
                className="emp-modal-close"
                disabled={resettingPin}
                onClick={() => setPinModalEmployee(null)}
              >
                ×
              </button>
            </div>

            <div className="emp-modal-body">
              <form onSubmit={handleResetPin} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label className="emp-label" htmlFor="reset-pin-input">PIN Baru (6 Digit Angka)</label>
                  <input
                    id="reset-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    className="emp-input"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Masukkan 6 digit angka"
                    required
                    autoFocus
                  />
                </div>
                <div>
                  <label className="emp-label" htmlFor="confirm-pin-input">Konfirmasi PIN Baru</label>
                  <input
                    id="confirm-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    className="emp-input"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Ulangi 6 digit angka"
                    required
                  />
                </div>

                {pinError && (
                  <p role="alert" style={{ margin: 0, color: '#b91c1c', fontSize: '13px', fontWeight: 600 }}>
                    {pinError}
                  </p>
                )}

                <div className="emp-actions-row" style={{ justifyContent: 'flex-end', marginTop: '4px' }}>
                  <button
                    type="button"
                    className="emp-btn-danger"
                    disabled={resettingPin}
                    onClick={() => setPinModalEmployee(null)}
                  >
                    Batal
                  </button>
                  <button type="submit" className="emp-btn-save" disabled={resettingPin}>
                    {resettingPin ? 'Menyimpan...' : 'Simpan PIN Baru'}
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