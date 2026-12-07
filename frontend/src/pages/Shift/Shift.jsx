import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/useAuth';
import DashboardNavbar from '../../components/DashboardNavbar/DashboardNavbar';
import { apiFetch } from '../../lib/api';
import './Shift.css';

const SHIFT_SLOTS = [
  { number: 1, title: 'Shift 1 (Pagi)', timeHint: 'Sesi Pembukaan' },
  { number: 2, title: 'Shift 2 (Siang)', timeHint: 'Sesi Pergantian' },
  { number: 3, title: 'Shift 3 (Malam)', timeHint: 'Sesi Penutupan' },
];

export default function Shift() {
  const { user } = useAuth();
  const [shift, setShift] = useState(null);
  const [todayShifts, setTodayShifts] = useState([]);
  const [fallbackSummary, setFallbackSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [openingFloat, setOpeningFloat] = useState('500000');
  const [submitting, setSubmitting] = useState(false);

  // Close Shift Modal State (Kas Fisik Aktual & Selisih Kas)
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [closingCashInput, setClosingCashInput] = useState('');
  const [closingNote, setClosingNote] = useState('');
  const [closeModalError, setCloseModalError] = useState('');

  const fetchShiftData = useCallback(async () => {
    const response = await apiFetch('/api/shifts/current');
    const payload = await response.json();
    return {
      shift: payload.data || null,
      todayShifts: Array.isArray(payload.today_shifts) ? payload.today_shifts : [],
      fallbackSummary: payload.summary || null,
    };
  }, []);

  const loadShift = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await fetchShiftData();
      setShift(result.shift);
      setTodayShifts(result.todayShifts);
      setFallbackSummary(result.fallbackSummary);
    } catch (requestError) {
      setError(requestError.message || 'Gagal memuat data shift kasir.');
    } finally {
      setLoading(false);
    }
  }, [fetchShiftData]);

  useEffect(() => {
    let cancelled = false;

    fetchShiftData()
      .then((result) => {
        if (!cancelled) {
          setShift(result.shift);
          setTodayShifts(result.todayShifts);
          setFallbackSummary(result.fallbackSummary);
          setError('');
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message || 'Gagal memuat data shift kasir.');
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
  }, [fetchShiftData]);

  const handleOpenShift = async (e) => {
    e.preventDefault();
    const numericFloat = Number(openingFloat);
    if (!Number.isFinite(numericFloat) || numericFloat < 0) {
      setError('Modal kas awal harus berupa angka valid (>= 0).');
      return;
    }

    setSubmitting(true);
    setError('');
    setFeedback('');

    try {
      const response = await apiFetch('/api/shifts/open', {
        method: 'POST',
        body: JSON.stringify({
          opening_float: numericFloat.toFixed(2),
        }),
      });
      const payload = await response.json();
      setShift(payload.data || null);
      if (Array.isArray(payload.today_shifts)) {
        setTodayShifts(payload.today_shifts);
      }
      setFeedback(`${payload.data?.shift_label || 'Shift kasir'} berhasil dibuka.`);
    } catch (requestError) {
      setError(requestError.message || 'Gagal membuka shift kasir.');
    } finally {
      setSubmitting(false);
    }
  };

  const summary = shift?.summary || fallbackSummary || {
    total_sales: '0.00',
    total_orders: 0,
    cash_sales: '0.00',
    qris_sales: '0.00',
    expected_cash: '0.00',
    top_product: { name: '-', quantity: 0 },
  };

  const modalKasAwal = Number(shift?.opening_float || 0);
  const totalPenjualan = Number(summary.total_sales || 0);
  const totalTransaksi = Number(summary.total_orders || 0);
  const pendapatanTunai = Number(summary.cash_sales || 0);
  const pendapatanQRIS = Number(summary.qris_sales || 0);
  const expectedCash = Number(summary.expected_cash || modalKasAwal + pendapatanTunai);
  const produkTerlaris = summary.top_product || { name: '-', quantity: 0 };
  const cashierDisplayName = shift?.cashier_name || user?.name || '-';
  const activeShiftLabel = shift?.shift_label || (shift ? `Shift #${shift.id}` : 'Belum Dibuka');
  const nextShiftSlot = SHIFT_SLOTS[todayShifts.length] || null;
  const isDailyLimitReached = !shift && todayShifts.length >= 3;

  const handleOpenCloseModal = () => {
    setClosingCashInput(String(Math.round(expectedCash)));
    setClosingNote('');
    setCloseModalError('');
    setIsCloseModalOpen(true);
  };

  const handleConfirmCloseShift = async (e) => {
    e.preventDefault();
    const actualCash = Number(closingCashInput);
    if (!Number.isFinite(actualCash) || actualCash < 0) {
      setCloseModalError('Nominal uang tunai fisik di laci harus berupa angka valid (>= 0).');
      return;
    }

    const variance = actualCash - expectedCash;
    const varianceSummary =
      variance === 0
        ? 'Selisih: Rp 0 (Sesuai)'
        : variance > 0
          ? `Selisih Lebih (Over): +Rp ${variance.toLocaleString('id-ID')}`
          : `Selisih Kurang (Short): -Rp ${Math.abs(variance).toLocaleString('id-ID')}`;

    const compiledNote = closingNote.trim()
      ? `${varianceSummary} | Catatan: ${closingNote.trim()}`
      : varianceSummary;

    setSubmitting(true);
    setCloseModalError('');
    setError('');
    setFeedback('');

    try {
      await apiFetch('/api/shifts/close', {
        method: 'POST',
        body: JSON.stringify({
          closing_cash: actualCash.toFixed(2),
          note: compiledNote,
        }),
      });
      setIsCloseModalOpen(false);
      await loadShift();
      setFeedback(`Shift ditutup. Kas Aktual: Rp ${actualCash.toLocaleString('id-ID')} (${varianceSummary}).`);
    } catch (requestError) {
      setCloseModalError(requestError.message || 'Gagal menutup shift kasir.');
    } finally {
      setSubmitting(false);
    }
  };

  const numericClosingCash = Number(closingCashInput);
  const cashVariance = Number.isFinite(numericClosingCash)
    ? numericClosingCash - expectedCash
    : 0;

  return (
    <div className="shift-page">
      <DashboardNavbar storeName="Cabang Utama Toko" />

      <main className="shift-main">
        <div className="shift-container">
          <div className="shift-header-section">
            <h1 className="shift-page-title">Rekapitulasi Shift Kasir</h1>
            <p className="shift-page-subtitle">
              Pembagian maksimal 3 sesi per hari (Shift 1 Pagi, Shift 2 Siang, Shift 3 Malam) &amp; rekonsiliasi laci kas.
            </p>
          </div>

          {error && (
            <div className="shift-error-banner" role="alert">
              {error}
            </div>
          )}

          {feedback && (
            <div className="shift-feedback-banner" role="status">
              {feedback}
            </div>
          )}

          {loading ? (
            <p className="shift-loading-text" role="status">
              Memuat data shift...
            </p>
          ) : (
            <>
              <div className="shift-stats-grid">
                <div className="shift-stat-card">
                  <p className="shift-stat-label">Penjualan Shift / Hari Ini</p>
                  <h2 className="shift-stat-value accent-caramel">
                    Rp {totalPenjualan.toLocaleString('id-ID')}
                  </h2>
                  <span className="shift-stat-tag">Total keseluruhan</span>
                </div>

                <div className="shift-stat-card">
                  <p className="shift-stat-label">Total Transaksi</p>
                  <h2 className="shift-stat-value">{totalTransaksi} Pesanan</h2>
                  <span className="shift-stat-tag">Transaksi berhasil</span>
                </div>

                <div className="shift-stat-card">
                  <p className="shift-stat-label">Produk Terlaris</p>
                  <h2 className="shift-stat-value">{produkTerlaris.name}</h2>
                  <span className="shift-stat-tag">{produkTerlaris.quantity} terjual</span>
                </div>

                <div className="shift-stat-card">
                  <p className="shift-stat-label">Status Sesi Hari Ini</p>
                  <h2 className="shift-stat-value">{shift ? activeShiftLabel : `${todayShifts.length} / 3 Shift`}</h2>
                  <span className={`shift-stat-tag ${shift ? 'tag-active' : 'tag-idle'}`}>
                    {shift ? `Kasir: ${cashierDisplayName}` : 'Siap buka sesi berikutnya'}
                  </span>
                </div>
              </div>

              <div className="shift-content">
                {/* Panel Kiri: Status Operasional / Form Buka Shift + Jadwal 3 Shift Hari Ini */}
                <div className="shift-panel-card">
                  <div className="shift-panel-header">
                    <div className="shift-panel-title-wrap">
                      <svg
                        className="shift-panel-icon"
                        viewBox="0 0 24 24"
                        width="15"
                        height="15"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <circle cx="12" cy="12" r="10" />
                        <polyline points="12 6 12 12 16 14" />
                      </svg>
                      <h3>Status Operasional &amp; Log 3 Shift Harian</h3>
                    </div>
                    <span className={`shift-status-pill ${shift ? 'active' : 'closed'}`}>
                      {shift ? `${activeShiftLabel} · ID #${shift.id}` : `${todayShifts.length}/3 Sesi Hari Ini`}
                    </span>
                  </div>

                  <div className="shift-panel-body">
                    {shift ? (
                      <div className="shift-active-box">
                        <div className="shift-active-badge">Sesi Kasir Sedang Berjalan</div>
                        <strong className="shift-active-id">{activeShiftLabel} Aktif</strong>
                        <p className="shift-active-meta">
                          Kasir Bertugas: <span>{cashierDisplayName}</span> · Kode Log: <span>#{shift.id}</span>
                        </p>
                        <p className="shift-active-meta">
                          Dibuka pada: <span>{shift.opened_at ? new Date(shift.opened_at).toLocaleString('id-ID') : '-'}</span>
                        </p>
                      </div>
                    ) : isDailyLimitReached ? (
                      <div className="shift-active-box">
                        <div className="shift-limit-badge">Kuota 3 Shift Harian Selesai</div>
                        <strong className="shift-active-id">Seluruh Sesi Hari Ini Sudah Ditutup</strong>
                        <p className="shift-active-meta">
                          Shift 1, Shift 2, dan Shift 3 hari ini telah selesai dicatat. Sesi baru dapat dibuka besok.
                        </p>
                      </div>
                    ) : (
                      <form onSubmit={handleOpenShift} className="shift-open-form">
                        <div className="shift-next-banner">
                          Berikutnya: <strong>{nextShiftSlot?.title || 'Shift Baru'}</strong> ({user?.name || 'Kasir'})
                        </div>
                        <label htmlFor="opening-float-input" className="shift-input-label">
                          Modal Kas Awal (Rp)
                        </label>
                        <input
                          id="opening-float-input"
                          type="number"
                          min="0"
                          step="1"
                          value={openingFloat}
                          onChange={(e) => setOpeningFloat(e.target.value)}
                          className="shift-float-input"
                          required
                        />
                        <p className="shift-input-hint">
                          Masukkan nominal uang tunai awal di laci kasir sebelum memulai transaksi.
                        </p>
                        <button type="submit" className="shift-primary-btn" disabled={submitting}>
                          {submitting ? 'Membuka Shift...' : `Buka ${nextShiftSlot?.title || 'Shift Kasir'}`}
                        </button>
                      </form>
                    )}

                    {/* Ringkasan 3 Slot Shift Hari Ini */}
                    <div className="shift-slots-section">
                      <h4 className="shift-slots-heading">Pencatatan 3 Shift Hari Ini</h4>
                      <div className="shift-slots-grid">
                        {SHIFT_SLOTS.map((slot) => {
                          const record = todayShifts.find((item) => item.shift_number === slot.number);
                          return (
                            <div
                              key={slot.number}
                              className={`shift-slot-card ${record ? (record.is_active ? 'running' : 'done') : 'empty'}`}
                            >
                              <div className="shift-slot-top">
                                <strong>{slot.title}</strong>
                                <span className="shift-slot-badge">
                                  {record ? (record.is_active ? 'Aktif' : 'Selesai') : 'Kosong'}
                                </span>
                              </div>
                              {record ? (
                                <div className="shift-slot-info">
                                  <div>Kasir: <strong>{record.cashier_name}</strong></div>
                                  <div>Omzet: Rp {Number(record.total_sales || 0).toLocaleString('id-ID')} ({record.total_orders} trx)</div>
                                </div>
                              ) : (
                                <div className="shift-slot-info muted">{slot.timeHint} · Belum dibuka</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Panel Kanan: Rekapitulasi Kas */}
                <div className="shift-panel-card">
                  <div className="shift-panel-header">
                    <div className="shift-panel-title-wrap">
                      <svg
                        className="shift-panel-icon"
                        viewBox="0 0 24 24"
                        width="15"
                        height="15"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <rect x="2" y="4" width="20" height="16" rx="2" />
                        <line x1="2" y1="10" x2="22" y2="10" />
                      </svg>
                      <h3>Rekapitulasi Shift Kasir</h3>
                    </div>
                  </div>

                  <div className="shift-panel-body">
                    <ul className="shift-summary-list">
                      <li>
                        <span>Sesi Shift</span>
                        <strong>{shift ? activeShiftLabel : '-'}</strong>
                      </li>
                      <li>
                        <span>Kasir Bertugas</span>
                        <strong>{cashierDisplayName}</strong>
                      </li>
                      <li>
                        <span>Modal Kas Awal</span>
                        <strong>Rp {modalKasAwal.toLocaleString('id-ID')}</strong>
                      </li>
                      <li>
                        <span>Tunai Masuk</span>
                        <strong className="text-green">Rp {pendapatanTunai.toLocaleString('id-ID')}</strong>
                      </li>
                      <li>
                        <span>QRIS / Non-Tunai</span>
                        <strong className="text-blue">Rp {pendapatanQRIS.toLocaleString('id-ID')}</strong>
                      </li>
                      <li className="shift-total-kas-row">
                        <span>Estimasi Kas di Laci</span>
                        <strong className="shift-total-kas-val">
                          Rp {expectedCash.toLocaleString('id-ID')}
                        </strong>
                      </li>
                    </ul>

                    <button
                      type="button"
                      className="shift-close-btn"
                      disabled={!shift || submitting}
                      onClick={handleOpenCloseModal}
                    >
                      {submitting ? 'Memproses...' : 'Tutup Shift & Hitung Kas Fisik'}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      {/* Modal Tutup Shift & Rekonsiliasi Kas Fisik */}
      {isCloseModalOpen && shift && (
        <div
          className="shift-modal-overlay"
          onClick={() => !submitting && setIsCloseModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="shift-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="shift-modal-header">
              <div>
                <h3>Tutup {activeShiftLabel}</h3>
                <p>Hitung uang tunai fisik di laci kasir sebelum mengakhiri shift</p>
              </div>
              <button
                type="button"
                className="shift-modal-close"
                disabled={submitting}
                onClick={() => setIsCloseModalOpen(false)}
              >
                ×
              </button>
            </div>

            <div className="shift-modal-body">
              <div className="shift-reconcile-box">
                <div className="shift-reconcile-row">
                  <span>Estimasi Sistem (Modal + Tunai)</span>
                  <strong>Rp {expectedCash.toLocaleString('id-ID')}</strong>
                </div>
                <div className="shift-reconcile-row">
                  <span>Selisih Kas (Over / Short)</span>
                  <strong
                    className={
                      cashVariance === 0
                        ? 'var-balanced'
                        : cashVariance > 0
                          ? 'var-over'
                          : 'var-short'
                    }
                  >
                    {cashVariance === 0
                      ? 'Rp 0 (Sesuai)'
                      : cashVariance > 0
                        ? `+Rp ${cashVariance.toLocaleString('id-ID')} (Lebih)`
                        : `-Rp ${Math.abs(cashVariance).toLocaleString('id-ID')} (Kurang)`}
                  </strong>
                </div>
              </div>

              <form onSubmit={handleConfirmCloseShift} className="shift-close-form">
                <div>
                  <label htmlFor="closing-cash-input" className="shift-input-label">
                    Uang Tunai Fisik di Laci (Rp)
                  </label>
                  <input
                    id="closing-cash-input"
                    type="number"
                    min="0"
                    step="1"
                    className="shift-float-input"
                    style={{ width: '100%', marginTop: '6px' }}
                    value={closingCashInput}
                    onChange={(e) => setClosingCashInput(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div>
                  <label htmlFor="closing-note-input" className="shift-input-label">
                    Catatan Serah Terima / Selisih (Opsional)
                  </label>
                  <input
                    id="closing-note-input"
                    type="text"
                    className="shift-float-input"
                    style={{ width: '100%', marginTop: '6px', fontSize: '13.5px', fontWeight: 500 }}
                    placeholder="Contoh: Uang receh lengkap, serah terima ke Shift 2"
                    value={closingNote}
                    onChange={(e) => setClosingNote(e.target.value)}
                  />
                </div>

                {closeModalError && (
                  <p role="alert" style={{ margin: 0, color: '#b91c1c', fontSize: '13px', fontWeight: 600 }}>
                    {closeModalError}
                  </p>
                )}

                <div className="shift-modal-actions">
                  <button
                    type="button"
                    className="shift-btn-cancel"
                    disabled={submitting}
                    onClick={() => setIsCloseModalOpen(false)}
                  >
                    Batal
                  </button>
                  <button type="submit" className="shift-primary-btn" disabled={submitting}>
                    {submitting ? 'Menyimpan...' : 'Konfirmasi & Tutup Shift'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Dark Espresso Footer */}
      <footer className="shift-footer">
        <div className="shift-footer-container">
          <p className="shift-footer-copy">© 2026 MokaPro POS &amp; Roastery OS.</p>
          <div className="shift-footer-status">
            <div className="status-indicator">
              <span className="status-dot"></span>
              <span className="status-text">Cloud Tersinkronisasi</span>
            </div>
            <span className="status-separator">•</span>
            <span className="terminal-id">Terminal #01</span>
          </div>
        </div>
      </footer>
    </div>
  );
}