import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DashboardNavbar from '../../components/DashboardNavbar/DashboardNavbar';
import { apiFetch } from '../../lib/api';
import './KDS.css';

const BARISTA_SOP_GUIDES = [
  {
    title: 'Espresso Double',
    spec: '18g in -> 36g out | 27-30 dtk | 93C',
    note: 'Pastikan crema keemasan & langsung sajikan.',
  },
  {
    title: 'Caffe Latte / Kopi Susu',
    spec: 'Double shot + 180ml susu (60-65C)',
    note: 'Microfoam halus, cek catatan level gula & es.',
  },
  {
    title: 'V60 Single Origin',
    spec: '15g kopi (medium-coarse) | 225ml air 91C',
    note: 'Blooming 45ml selama 35 dtk, total 2:30 mnt.',
  },
  {
    title: 'Pastry & Food',
    spec: 'Panaskan oven 160C selama 2-3 menit',
    note: 'Sajikan hangat dengan tisu & alat makan sesuai tipe.',
  },
];

function formatPaymentMethod(method) {
  if (!method) return '-';
  return String(method).toLowerCase() === 'qris' ? 'QRIS' : 'Tunai';
}

function formatOrderTime(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function getElapsedInfo(isoString, nowMs) {
  if (!isoString) return { label: '-', level: 'normal', minutes: 0 };
  const createdMs = new Date(isoString).getTime();
  if (Number.isNaN(createdMs)) return { label: '-', level: 'normal', minutes: 0 };

  const diffMinutes = Math.max(0, Math.floor((nowMs - createdMs) / 60000));
  const label = `${diffMinutes} mnt`;

  // Merah >= 16 mnt, Kuning >= 10 mnt, Hijau < 10 mnt
  if (diffMinutes >= 16) return { label, level: 'danger', minutes: diffMinutes };
  if (diffMinutes >= 10) return { label, level: 'warning', minutes: diffMinutes };
  return { label, level: 'normal', minutes: diffMinutes };
}

function playNewOrderChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
  } catch {
    // Abaikan jika browser memblokir autoplay audio
  }
}

export default function KDS() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const [statusFilter, setStatusFilter] = useState('Aktif');
  const [typeFilter, setTypeFilter] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [checkedItems, setCheckedItems] = useState({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  const knownPendingIdsRef = useRef(null);

  const fetchKdsOrders = useCallback(async () => {
    const response = await apiFetch('/api/kds/orders');
    const payload = await response.json();
    return Array.isArray(payload.data) ? payload.data : [];
  }, []);

  const syncOrders = useCallback(
    (incomingOrders) => {
      const currentPendingIds = new Set(
        incomingOrders.filter((o) => o.status === 'Menunggu').map((o) => o.id),
      );

      if (knownPendingIdsRef.current !== null) {
        const hasNewPending = [...currentPendingIds].some(
          (id) => !knownPendingIdsRef.current.has(id),
        );
        if (hasNewPending && soundEnabled) {
          playNewOrderChime();
        }
      }

      knownPendingIdsRef.current = currentPendingIds;
      setOrders(incomingOrders);
    },
    [soundEnabled],
  );

  const loadOrders = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
      }
      setError('');

      try {
        const data = await fetchKdsOrders();
        syncOrders(data);
      } catch (requestError) {
        setError(requestError.message || 'Gagal memuat antrean pesanan dapur.');
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [fetchKdsOrders, syncOrders],
  );

  useEffect(() => {
    let cancelled = false;

    fetchKdsOrders()
      .then((data) => {
        if (!cancelled) {
          syncOrders(data);
          setError('');
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message || 'Gagal memuat antrean pesanan dapur.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    const pollInterval = window.setInterval(() => {
      fetchKdsOrders()
        .then((data) => {
          if (!cancelled) {
            syncOrders(data);
            setError('');
          }
        })
        .catch((requestError) => {
          if (!cancelled) {
            setError(requestError.message || 'Gagal memuat antrean pesanan dapur.');
          }
        });
    }, 10000);

    const clockInterval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 10000);

    return () => {
      cancelled = true;
      window.clearInterval(pollInterval);
      window.clearInterval(clockInterval);
    };
  }, [fetchKdsOrders, syncOrders]);

  const updateStatus = async (orderId, newStatus) => {
    setUpdatingId(orderId);
    setError('');

    try {
      const response = await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });

      const payload = await response.json();
      const updatedOrder = payload.data;

      setOrders((prev) =>
        prev.map((order) => (order.id === orderId ? updatedOrder : order)),
      );
    } catch (requestError) {
      setError(requestError.message || 'Gagal memperbarui status pesanan.');
    } finally {
      setUpdatingId(null);
    }
  };

  const toggleItemCheck = (orderId, itemId) => {
    const key = `${orderId}:${itemId}`;
    setCheckedItems((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const toggleAllOrderItems = (order) => {
    const items = order.items || [];
    if (items.length === 0) return;

    const allChecked = items.every((item) => Boolean(checkedItems[`${order.id}:${item.id}`]));
    setCheckedItems((prev) => {
      const next = { ...prev };
      items.forEach((item) => {
        next[`${order.id}:${item.id}`] = !allChecked;
      });
      return next;
    });
  };

  const countMenunggu = orders.filter((o) => o.status === 'Menunggu').length;
  const countDiproses = orders.filter((o) => o.status === 'Diproses').length;
  const countSelesai = orders.filter((o) => o.status === 'Selesai').length;
  const countAktif = countMenunggu + countDiproses;

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status === 'Menunggu' || o.status === 'Diproses'),
    [orders],
  );

  const recentCompletedOrders = useMemo(
    () => orders.filter((o) => o.status === 'Selesai').slice(0, 4),
    [orders],
  );

  const countOverdue = useMemo(() => {
    return activeOrders.filter((o) => getElapsedInfo(o.created_at, nowMs).minutes >= 16).length;
  }, [activeOrders, nowMs]);

  const avgWaitMinutes = useMemo(() => {
    if (activeOrders.length === 0) return 0;
    const totalMins = activeOrders.reduce(
      (sum, o) => sum + getElapsedInfo(o.created_at, nowMs).minutes,
      0,
    );
    return Math.round(totalMins / activeOrders.length);
  }, [activeOrders, nowMs]);

  const activeBatchSummary = useMemo(() => {
    const map = new Map();
    activeOrders.forEach((order) => {
      (order.items || []).forEach((item) => {
        const isChecked = Boolean(checkedItems[`${order.id}:${item.id}`]);
        if (isChecked) return;
        const prev = map.get(item.name) || 0;
        map.set(item.name, prev + Number(item.quantity || 1));
      });
    });

    return Array.from(map.entries())
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty);
  }, [activeOrders, checkedItems]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return orders.filter((order) => {
      const matchStatus =
        statusFilter === 'Aktif'
          ? order.status === 'Menunggu' || order.status === 'Diproses'
          : statusFilter === 'Semua'
            ? true
            : order.status === statusFilter;

      const matchType =
        typeFilter === 'Semua' ||
        String(order.type || '').toLowerCase() === typeFilter.toLowerCase();

      const matchQuery =
        !q ||
        String(order.order_number || '').toLowerCase().includes(q) ||
        String(order.table_number || 'tanpa meja').toLowerCase().includes(q) ||
        (order.items || []).some((item) =>
          String(item.name || '').toLowerCase().includes(q),
        );

      return matchStatus && matchType && matchQuery;
    });
  }, [orders, statusFilter, typeFilter, searchQuery]);

  return (
    <div className="kds-page">
      <DashboardNavbar storeName="Cabang Utama Toko" />

      <main className="kds-main">
        <div className="kds-container">
          <div className="kds-header">
            <div>
              <h1 className="kds-page-title">Antrean Pesanan Barista & Dapur</h1>
              <p className="kds-page-subtitle">
                Monitor pesanan langsung tanpa cetak struk (Paperless KDS)
              </p>
            </div>

            <div className="kds-filter-tabs">
              {countOverdue > 0 && (
                <span className="kds-overdue-alert" title="Pesanan menunggu minimal 16 menit">
                  Terlambat (16+ mnt): {countOverdue}
                </span>
              )}

              <button
                type="button"
                className={`kds-tab active-filter ${statusFilter === 'Aktif' ? 'selected' : ''}`}
                onClick={() => setStatusFilter('Aktif')}
              >
                Aktif: {countAktif}
              </button>

              <button
                type="button"
                className={`kds-tab pending ${statusFilter === 'Menunggu' ? 'selected' : ''}`}
                onClick={() => setStatusFilter('Menunggu')}
              >
                Menunggu: {countMenunggu}
              </button>

              <button
                type="button"
                className={`kds-tab processing ${statusFilter === 'Diproses' ? 'selected' : ''}`}
                onClick={() => setStatusFilter('Diproses')}
              >
                Diproses: {countDiproses}
              </button>

              <button
                type="button"
                className={`kds-tab done ${statusFilter === 'Selesai' ? 'selected' : ''}`}
                onClick={() => setStatusFilter('Selesai')}
              >
                Selesai: {countSelesai}
              </button>

              <button
                type="button"
                className={`kds-sound-btn ${soundEnabled ? 'on' : 'off'}`}
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) playNewOrderChime();
                }}
                title="Notifikasi suara saat pesanan baru masuk"
              >
                {soundEnabled ? 'Suara On' : 'Suara Off'}
              </button>

              <button
                type="button"
                className="kds-refresh-btn"
                onClick={() => loadOrders()}
                disabled={loading}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="13"
                  height="13"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="23 4 23 10 17 10" />
                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                </svg>
                <span>Segarkan</span>
              </button>
            </div>
          </div>

          <div className="kds-telemetry-grid">
            <div className="kds-telemetry-card">
              <span className="kds-telemetry-label">Antrean Perlu Dirajik</span>
              <strong className="kds-telemetry-val accent">{countAktif} Tiket</strong>
              <span className="kds-telemetry-sub">
                {countMenunggu} menunggu · {countDiproses} sedang diproses
              </span>
            </div>

            <div className="kds-telemetry-card">
              <span className="kds-telemetry-label">Rata-Rata Waktu Tunggu</span>
              <strong
                className={`kds-telemetry-val ${
                  avgWaitMinutes >= 16
                    ? 'danger'
                    : avgWaitMinutes >= 10
                      ? 'warning'
                      : 'good'
                }`}
              >
                {activeOrders.length > 0 ? `${avgWaitMinutes} Menit` : '0 Menit'}
              </strong>
              <span className="kds-telemetry-sub">Target sajian ideal di bawah 10 menit</span>
            </div>

            <div className="kds-telemetry-card">
              <span className="kds-telemetry-label">Pesanan Disajikan</span>
              <strong className="kds-telemetry-val good">{countSelesai} Selesai</strong>
              <span className="kds-telemetry-sub">Tercatat pada sesi dapur hari ini</span>
            </div>
          </div>

          <div className="kds-toolbar">
            <input
              type="text"
              className="kds-search-input"
              placeholder="Cari nomor order, meja, atau nama menu..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />

            <div className="kds-type-pills">
              {['Semua', 'Dine-In', 'Takeaway'].map((type) => (
                <button
                  key={type}
                  type="button"
                  className={`kds-type-btn ${typeFilter === type ? 'active' : ''}`}
                  onClick={() => setTypeFilter(type)}
                >
                  {type === 'Semua' ? 'Semua Tipe' : type}
                </button>
              ))}
            </div>
          </div>

          {activeBatchSummary.length > 0 && (
            <div className="kds-batch-bar">
              <span className="kds-batch-label">Perlu Dirajik / Disiapkan:</span>
              <div className="kds-batch-list">
                {activeBatchSummary.map((item) => (
                  <span key={item.name} className="kds-batch-chip">
                    <strong>{item.qty}x</strong> {item.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="kds-error-banner" role="alert">
              {error}
            </div>
          )}

          <div className="kds-grid">
            {loading ? (
              <div className="kds-empty-box" role="status">
                Memuat antrean pesanan...
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="kds-empty-box">
                <div className="kds-empty-badge">Barista Station Ready</div>
                <p className="kds-empty-title">
                  {statusFilter === 'Aktif' && typeFilter === 'Semua' && !searchQuery
                    ? 'Semua antrean aktif sudah selesai diracik.'
                    : 'Tidak ada pesanan yang cocok dengan filter saat ini.'}
                </p>
                <p className="kds-empty-sub">
                  Pesanan baru dari Kasir akan langsung muncul otomatis di layar ini disertai notifikasi suara.
                </p>
              </div>
            ) : (
              filteredOrders.map((order) => {
                const tableLabel = order.table_number || 'Tanpa Meja';
                const isBusy = updatingId === order.id;
                const elapsed = getElapsedInfo(order.created_at, nowMs);
                const isCompleted = order.status === 'Selesai';
                const orderItems = order.items || [];
                const checkedCount = orderItems.filter(
                  (item) => checkedItems[`${order.id}:${item.id}`],
                ).length;
                const allChecked =
                  orderItems.length > 0 && checkedCount === orderItems.length;

                return (
                  <div
                    key={order.id}
                    className={`kds-card ${
                      order.status === 'Menunggu'
                        ? 'pending'
                        : order.status === 'Diproses'
                          ? 'processing'
                          : 'completed'
                    }`}
                  >
                    <div className="kds-card-header">
                      <span className="kds-order-id">{order.order_number}</span>
                      <span className="kds-order-table">
                        {tableLabel}{' '}
                        {order.seats > 0 && tableLabel !== 'Tanpa Meja'
                          ? `(${order.seats} Org)`
                          : ''}
                      </span>
                      {!isCompleted ? (
                        <span
                          className={`kds-elapsed-badge ${elapsed.level}`}
                          title={`Masuk pukul ${formatOrderTime(order.created_at)}`}
                        >
                          {elapsed.label}
                        </span>
                      ) : (
                        <span className="kds-order-time">
                          {formatOrderTime(order.created_at)}
                        </span>
                      )}
                    </div>

                    <div className="kds-customer-meta">
                      <span>
                        {order.type} · {formatPaymentMethod(order.payment_method)}
                      </span>
                      <div className="kds-meta-right">
                        {!isCompleted && orderItems.length > 1 && (
                          <button
                            type="button"
                            className="kds-check-all-btn"
                            onClick={() => toggleAllOrderItems(order)}
                          >
                            {allChecked
                              ? 'Reset Cek'
                              : `Cek Semua (${checkedCount}/${orderItems.length})`}
                          </button>
                        )}
                        <span
                          className={`kds-status-tag ${
                            order.status === 'Menunggu'
                              ? 'pending'
                              : order.status === 'Diproses'
                                ? 'processing'
                                : 'completed'
                          }`}
                        >
                          {order.status}
                        </span>
                      </div>
                    </div>

                    <div className="kds-card-body">
                      {orderItems.map((item) => {
                        const isChecked = Boolean(
                          checkedItems[`${order.id}:${item.id}`],
                        );
                        return (
                          <div
                            key={item.id}
                            className={`kds-item-row ${!isCompleted ? 'checkable' : ''} ${
                              isChecked ? 'checked' : ''
                            }`}
                            onClick={() => {
                              if (!isCompleted) toggleItemCheck(order.id, item.id);
                            }}
                            role={!isCompleted ? 'checkbox' : undefined}
                            aria-checked={!isCompleted ? isChecked : undefined}
                            tabIndex={!isCompleted ? 0 : undefined}
                            onKeyDown={(e) => {
                              if (
                                !isCompleted &&
                                (e.key === 'Enter' || e.key === ' ')
                              ) {
                                e.preventDefault();
                                toggleItemCheck(order.id, item.id);
                              }
                            }}
                          >
                            <div className="kds-item-main">
                              {!isCompleted && (
                                <span
                                  className={`kds-checkbox ${
                                    isChecked ? 'checked' : ''
                                  }`}
                                >
                                  {isChecked ? '✓' : ''}
                                </span>
                              )}
                              <div>
                                <p className="kds-item-title">
                                  <span className="kds-item-qty">
                                    {item.quantity}x
                                  </span>{' '}
                                  {item.name}
                                </p>
                                {item.notes && (
                                  <p className="kds-item-notes">{item.notes}</p>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {order.status === 'Menunggu' && (
                      <button
                        type="button"
                        className="kds-btn process"
                        disabled={isBusy}
                        onClick={() => updateStatus(order.id, 'Diproses')}
                      >
                        {isBusy ? 'Memperbarui...' : 'Mulai Racik Pesanan'}
                      </button>
                    )}

                    {order.status === 'Diproses' && (
                      <button
                        type="button"
                        className="kds-btn done"
                        disabled={isBusy}
                        onClick={() => updateStatus(order.id, 'Selesai')}
                      >
                        {isBusy ? 'Memperbarui...' : 'Selesai & Disajikan'}
                      </button>
                    )}

                    {order.status === 'Selesai' && (
                      <div className="kds-completed-footer">
                        <span className="kds-completed-text">
                          Pesanan Sudah Selesai
                        </span>
                        <button
                          type="button"
                          className="kds-recall-btn"
                          disabled={isBusy}
                          onClick={() => updateStatus(order.id, 'Diproses')}
                        >
                          Batal Selesai
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="kds-bottom-sections">
            <section className="kds-panel-box">
              <div className="kds-panel-header">
                <h3>Pesanan Selesai Terbaru (Siap Ambil)</h3>
                <span className="kds-panel-badge">{recentCompletedOrders.length} Terakhir</span>
              </div>

              <div className="kds-panel-content">
                {recentCompletedOrders.length === 0 ? (
                  <p className="kds-panel-empty">
                    Belum ada pesanan yang selesai disajikan pada sesi ini.
                  </p>
                ) : (
                  <div className="kds-recent-list">
                    {recentCompletedOrders.map((order) => (
                      <div key={order.id} className="kds-recent-item">
                        <div className="kds-recent-info">
                          <strong>{order.order_number}</strong>
                          <span>
                            {order.table_number || 'Tanpa Meja'} · {order.type} ·{' '}
                            {(order.items || []).map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="kds-recall-btn"
                          disabled={updatingId === order.id}
                          onClick={() => updateStatus(order.id, 'Diproses')}
                        >
                          Batal Selesai
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="kds-panel-box">
              <div className="kds-panel-header">
                <h3>Panduan Standar Racik & Kalibrasi</h3>
                <span className="kds-panel-badge">SOP Barista</span>
              </div>

              <div className="kds-panel-content">
                <div className="kds-sop-grid">
                  {BARISTA_SOP_GUIDES.map((guide) => (
                    <div key={guide.title} className="kds-sop-item">
                      <div className="kds-sop-top">
                        <strong>{guide.title}</strong>
                        <span>{guide.spec}</span>
                      </div>
                      <p>{guide.note}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      <footer className="kds-footer">
        <div className="kds-footer-container">
          <p className="kds-footer-copy">© 2026 MokaPro POS & Roastery OS.</p>
          <div className="kds-footer-status">
            <div className="status-indicator">
              <span className="status-dot"></span>
              <span className="status-text">Cloud Tersinkronisasi</span>
            </div>
            <span className="status-separator">•</span>
            <span className="terminal-id">Kitchen Station #01</span>
          </div>
        </div>
      </footer>
    </div>
  );
}