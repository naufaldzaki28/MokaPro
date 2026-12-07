import { useCallback, useEffect, useState } from 'react';
import DashboardNavbar from '../../components/DashboardNavbar/DashboardNavbar';
import ReceiptModal from '../../components/ReceiptModal/ReceiptModal';
import { apiFetch } from '../../lib/api';
import './History.css';

function formatPaymentMethod(method) {
  if (!method) return '-';
  return String(method).toLowerCase() === 'qris' ? 'QRIS' : 'Tunai';
}

function formatDateTime(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('id-ID');
}

function getStatusBadgeClass(status = '') {
  const lower = String(status).toLowerCase();
  if (lower.includes('selesai') || lower.includes('completed') || lower.includes('paid') || lower.includes('lunas')) {
    return 'history-status-badge status-done';
  }
  if (lower.includes('batal') || lower.includes('cancel') || lower.includes('void')) {
    return 'history-status-badge status-cancel';
  }
  return 'history-status-badge status-pending';
}

export default function History() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Void Order Modal State
  const [voidTargetOrder, setVoidTargetOrder] = useState(null);
  const [adminPin, setAdminPin] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [voidSubmitting, setVoidSubmitting] = useState(false);
  const [voidError, setVoidError] = useState('');

  const fetchOrderHistory = useCallback(async () => {
    const response = await apiFetch('/api/orders');
    const payload = await response.json();
    return Array.isArray(payload.data) ? payload.data : [];
  }, []);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      setHistory(await fetchOrderHistory());
    } catch (requestError) {
      setError(requestError.message || 'Gagal memuat riwayat transaksi.');
    } finally {
      setLoading(false);
    }
  }, [fetchOrderHistory]);

  useEffect(() => {
    let cancelled = false;

    fetchOrderHistory()
      .then((data) => {
        if (!cancelled) {
          setHistory(data);
          setError('');
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message || 'Gagal memuat riwayat transaksi.');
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
  }, [fetchOrderHistory]);

  const openVoidModal = (order) => {
    setVoidTargetOrder(order);
    setAdminPin('');
    setVoidReason('');
    setVoidError('');
  };

  const handleConfirmVoid = async (e) => {
    e.preventDefault();
    if (!voidTargetOrder) return;

    if (!/^\d{6}$/.test(adminPin)) {
      setVoidError('Masukkan 6 digit PIN Admin / Pengelola.');
      return;
    }

    setVoidSubmitting(true);
    setVoidError('');
    setFeedback('');

    try {
      const response = await apiFetch(`/api/orders/${voidTargetOrder.id}/void`, {
        method: 'POST',
        body: JSON.stringify({
          admin_pin: adminPin,
          reason: voidReason.trim() || null,
        }),
      });
      const payload = await response.json();
      setVoidTargetOrder(null);
      setFeedback(payload.message || 'Transaksi berhasil dibatalkan (Void).');
      await loadOrders();
    } catch (requestError) {
      setVoidError(requestError.message || 'Gagal membatalkan transaksi.');
    } finally {
      setVoidSubmitting(false);
    }
  };

  const validOrders = history.filter(
    (trx) => String(trx.status || '').toLowerCase() !== 'dibatalkan',
  );
  const totalPendapatan = validOrders.reduce((acc, curr) => acc + Number(curr.total || 0), 0);

  return (
    <div className="history-page">
      <DashboardNavbar storeName="Cabang Utama Toko" />

      <main className="history-main">
        <div className="history-container">
          <div className="history-header-section">
            <h1 className="history-page-title">Riwayat Transaksi</h1>
            <p className="history-page-subtitle">
              Daftar pembayaran yang berhasil dikonfirmasi, cetak ulang struk, serta pembatalan (Void) dengan otorisasi Admin.
            </p>
          </div>

          {error && (
            <div className="history-error-banner" role="alert">
              <span>{error}</span>
              <button type="button" className="history-retry-btn" onClick={loadOrders}>
                Coba lagi
              </button>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              style={{
                marginBottom: '18px',
                padding: '12px 16px',
                borderRadius: '12px',
                backgroundColor: '#eaf7ee',
                border: '1px solid #b7e4c7',
                color: '#1b6b3a',
                fontSize: '13.5px',
                fontWeight: 600,
              }}
            >
              {feedback}
            </div>
          )}

          {/* Summary Cards */}
          <div className="history-summary-cards">
            <div className="history-summary-card">
              <span className="history-card-label">Transaksi Sah (Non-Void)</span>
              <span className="history-card-value">{validOrders.length}</span>
            </div>

            <div className="history-summary-card">
              <span className="history-card-label">Total Nominal Bersih</span>
              <span className="history-card-value accent-caramel">
                Rp {totalPendapatan.toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          {/* Log Pembayaran Card */}
          <div className="history-log-section">
            <div className="history-log-header">
              <div className="history-log-title-wrap">
                <svg
                  className="history-log-icon"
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
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                </svg>
                <h3>Log Pembayaran</h3>
              </div>
              <span className="history-log-count">{history.length} Transaksi</span>
            </div>

            {loading ? (
              <div className="history-empty-log">
                <p role="status">Memuat riwayat transaksi...</p>
              </div>
            ) : history.length === 0 ? (
              <div className="history-empty-log">
                <p>Belum ada transaksi. Silakan buat pesanan di halaman Kasir.</p>
              </div>
            ) : (
              <div className="history-table-wrap">
                <table className="history-data-table">
                  <thead>
                    <tr>
                      <th>ID Transaksi</th>
                      <th>Waktu</th>
                      <th>Tipe</th>
                      <th>Metode</th>
                      <th>Status</th>
                      <th>Total</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((trx) => {
                      const isVoided = String(trx.status || '').toLowerCase() === 'dibatalkan';
                      return (
                        <tr key={trx.id} style={isVoided ? { opacity: 0.65 } : undefined}>
                          <td className="history-order-id">{trx.order_number}</td>
                          <td className="history-order-time">{formatDateTime(trx.created_at)}</td>
                          <td>
                            <span className="history-type-pill">
                              {trx.type}{trx.table_number ? ` · ${trx.table_number}` : ''}
                            </span>
                          </td>
                          <td>
                            <span className="history-method-pill">
                              {formatPaymentMethod(trx.payment_method)}
                            </span>
                          </td>
                          <td>
                            <span className={getStatusBadgeClass(trx.status)}>
                              {trx.status}
                            </span>
                          </td>
                          <td className="history-order-total">
                            Rp {Number(trx.total || 0).toLocaleString('id-ID')}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="history-receipt-btn"
                                onClick={() => setSelectedOrder(trx)}
                              >
                                Struk
                              </button>
                              {!isVoided && (
                                <button
                                  type="button"
                                  onClick={() => openVoidModal(trx)}
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '8px',
                                    border: '1px solid #fecaca',
                                    backgroundColor: '#fef2f2',
                                    color: '#dc2626',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                  }}
                                >
                                  Void
                                </button>
                              )}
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
        </div>
      </main>

      <ReceiptModal
        isOpen={Boolean(selectedOrder)}
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />

      {/* Modal Otorisasi Void Transaksi */}
      {voidTargetOrder && (
        <div
          onClick={() => !voidSubmitting && setVoidTargetOrder(null)}
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(24, 16, 12, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 1100,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              border: '1px solid #e6dcd0',
              width: '100%',
              maxWidth: '420px',
              overflow: 'hidden',
              boxShadow: '0 24px 48px rgba(24, 16, 12, 0.25)',
            }}
          >
            <div
              style={{
                backgroundColor: '#24160f',
                padding: '16px 20px',
                color: '#ffffff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>
                  Batalkan Transaksi (Void)
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '11.5px', color: '#bfa99a' }}>
                  {voidTargetOrder.order_number} · Rp {Number(voidTargetOrder.total || 0).toLocaleString('id-ID')}
                </p>
              </div>
              <button
                type="button"
                disabled={voidSubmitting}
                onClick={() => setVoidTargetOrder(null)}
                style={{ background: 'none', border: 'none', color: '#f5a64b', fontSize: '22px', cursor: 'pointer' }}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleConfirmVoid} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <p style={{ margin: 0, fontSize: '12.5px', color: '#5c4b40', lineHeight: 1.45 }}>
                Pembatalan transaksi akan mengembalikan stok bahan baku ke inventaris dan mengeluarkan nominal ini dari omzet. Masukkan <strong>PIN Admin / Pengelola</strong> untuk menyetujui.
              </p>

              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, marginBottom: '6px', color: '#241711' }}>
                  PIN Otorisasi Admin (6 Digit)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  maxLength={6}
                  placeholder="••••••"
                  value={adminPin}
                  onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  autoFocus
                  style={{
                    width: '100%',
                    height: '42px',
                    padding: '0 12px',
                    borderRadius: '10px',
                    border: '1px solid #dcd0c2',
                    backgroundColor: '#faf6f1',
                    fontSize: '16px',
                    fontWeight: 700,
                    letterSpacing: '4px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 700, marginBottom: '6px', color: '#241711' }}>
                  Alasan Pembatalan (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Salah input menu / pelanggan batal"
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  style={{
                    width: '100%',
                    height: '40px',
                    padding: '0 12px',
                    borderRadius: '10px',
                    border: '1px solid #dcd0c2',
                    backgroundColor: '#faf6f1',
                    fontSize: '13px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {voidError && (
                <p role="alert" style={{ margin: 0, fontSize: '12.5px', fontWeight: 600, color: '#dc2626' }}>
                  {voidError}
                </p>
              )}

              <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  disabled={voidSubmitting}
                  onClick={() => setVoidTargetOrder(null)}
                  style={{
                    flex: 0.7,
                    height: '42px',
                    borderRadius: '10px',
                    border: '1px solid #dfd3c5',
                    backgroundColor: '#f4ede4',
                    color: '#3b2519',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={voidSubmitting}
                  style={{
                    flex: 1,
                    height: '42px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#dc2626',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  {voidSubmitting ? 'Memproses...' : 'Konfirmasi Void'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dark Espresso Footer */}
      <footer className="history-footer">
        <div className="history-footer-container">
          <p className="history-footer-copy">© 2026 MokaPro POS &amp; Roastery OS.</p>
          <div className="history-footer-status">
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