import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardNavbar from '../../components/DashboardNavbar/DashboardNavbar';
import { apiFetch } from '../../lib/api';
import './Admin.css';

function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString('id-ID')}`;
}

function formatShortDate(dateObj) {
  return dateObj.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

function formatDateTime(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderModuleIcon(type) {
  switch (type) {
    case 'cashier':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
        </svg>
      );
    case 'kds':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
          <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
          <line x1="6" y1="1" x2="6" y2="4" />
          <line x1="10" y1="1" x2="10" y2="4" />
          <line x1="14" y1="1" x2="14" y2="4" />
        </svg>
      );
    case 'inventory':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      );
    case 'reports':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="18" y1="20" x2="18" y2="10" />
          <line x1="12" y1="20" x2="12" y2="4" />
          <line x1="6" y1="20" x2="6" y2="14" />
        </svg>
      );
    case 'history':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      );
    case 'menu':
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
  }
}

const MODULES = [
  {
    to: '/cashier',
    icon: 'cashier',
    title: 'Kasir & Pembayaran',
    desc: 'Terminal transaksi harian, meja, dan pembayaran Tunai / QRIS.',
    badge: 'Operasional',
  },
  {
    to: '/kds',
    icon: 'kds',
    title: 'Antrean KDS Barista',
    desc: 'Monitor racikan minuman dapur secara real-time tanpa cetak struk.',
    badge: 'Dapur',
  },
  {
    to: '/admin/inventory',
    icon: 'inventory',
    title: 'Inventaris & Restock',
    desc: 'Pantau stok biji kopi, susu, sirup, serta pengadaan bahan baku.',
    badge: 'Gudang',
  },
  {
    to: '/admin/reports',
    icon: 'reports',
    title: 'Laporan & Shift Kasir',
    desc: 'Rekapitulasi penjualan harian, selisih kas laci, dan performa shift.',
    badge: 'Keuangan',
  },
  {
    to: '/history',
    icon: 'history',
    title: 'Riwayat Transaksi',
    desc: 'Arsip lengkap pembayaran masuk dan cetak ulang struk pelanggan.',
    badge: 'Log',
  },
  {
    to: '/admin/menu',
    icon: 'menu',
    title: 'Menu & Resep',
    desc: 'Kelola daftar produk, kategori sajian, harga jual, dan foto menu.',
    badge: 'Katalog',
  },
  {
    to: '/admin/employees',
    icon: 'employees',
    title: 'Karyawan & PIN',
    desc: 'Atur hak akses staf kasir, barista, pengelola, dan kode PIN masuk.',
    badge: 'Tim',
  },
];

export default function Admin() {
  const [stats, setStats] = useState({
    totalPenjualan: 0,
    totalKDS: 0,
    bahanMenipis: 0,
    activeShift: false,
  });
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboardData = useCallback(async () => {
    const [reportRes, ordersRes] = await Promise.all([
      apiFetch('/api/admin/reports'),
      apiFetch('/api/orders').catch(() => null),
    ]);

    const reportPayload = await reportRes.json();
    const reportData = reportPayload.data || {};

    let orderList = [];
    if (ordersRes && ordersRes.ok) {
      const ordersPayload = await ordersRes.json();
      orderList = Array.isArray(ordersPayload.data) ? ordersPayload.data : [];
    }

    const totalFromOrders = orderList.reduce(
      (sum, o) => sum + Number(o.total || 0),
      0,
    );
    const reportedSales = Number(reportData.total_sales || 0);

    return {
      stats: {
        totalPenjualan: reportedSales > 0 ? reportedSales : totalFromOrders,
        totalKDS: Number(reportData.active_kds_orders || 0),
        bahanMenipis: Number(reportData.low_stock_count || 0),
        activeShift: Boolean(reportData.active_shift),
      },
      orders: orderList,
    };
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await fetchDashboardData();
      setStats(result.stats);
      setOrders(result.orders);
    } catch (requestError) {
      setError(requestError.message || 'Gagal memuat ringkasan dashboard.');
    } finally {
      setLoading(false);
    }
  }, [fetchDashboardData]);

  useEffect(() => {
    let cancelled = false;

    fetchDashboardData()
      .then((result) => {
        if (!cancelled) {
          setStats(result.stats);
          setOrders(result.orders);
          setError('');
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message || 'Gagal memuat ringkasan dashboard.');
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
  }, [fetchDashboardData]);

  // Grafik tren penjualan 7 hari terakhir
  const dailyTrend = useMemo(() => {
    const days = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
      days.push({
        key,
        label: formatShortDate(d),
        total: 0,
        count: 0,
      });
    }

    const dayMap = new Map(days.map((d) => [d.key, d]));

    orders.forEach((order) => {
      if (!order.created_at) return;
      const created = new Date(order.created_at);
      if (Number.isNaN(created.getTime())) return;
      const key = `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(
        2,
        '0',
      )}-${String(created.getDate()).padStart(2, '0')}`;
      const bucket = dayMap.get(key);
      if (bucket) {
        bucket.total += Number(order.total || 0);
        bucket.count += 1;
      }
    });

    const maxTotal = Math.max(...days.map((d) => d.total), 1);
    return days.map((d) => ({
      ...d,
      heightPct: d.total > 0 ? Math.max(14, Math.round((d.total / maxTotal) * 100)) : 6,
    }));
  }, [orders]);

  // Komposisi metode pembayaran (QRIS vs Tunai)
  const paymentBreakdown = useMemo(() => {
    let qrisTotal = 0;
    let cashTotal = 0;
    let qrisCount = 0;
    let cashCount = 0;

    orders.forEach((order) => {
      const amount = Number(order.total || 0);
      if (String(order.payment_method || '').toLowerCase() === 'qris') {
        qrisTotal += amount;
        qrisCount += 1;
      } else {
        cashTotal += amount;
        cashCount += 1;
      }
    });

    const grandTotal = qrisTotal + cashTotal;
    const qrisPct = grandTotal > 0 ? Math.round((qrisTotal / grandTotal) * 100) : 0;
    const cashPct = grandTotal > 0 ? 100 - qrisPct : 0;

    return {
      qrisTotal,
      cashTotal,
      qrisCount,
      cashCount,
      qrisPct,
      cashPct,
    };
  }, [orders]);

  // Top 5 Menu Terlaris
  const topProducts = useMemo(() => {
    const map = new Map();
    orders.forEach((order) => {
      (order.items || []).forEach((item) => {
        const name = item.name || 'Produk';
        const prev = map.get(name) || { name, qty: 0, revenue: 0 };
        prev.qty += Number(item.quantity || 1);
        prev.revenue += Number(item.price || 0) * Number(item.quantity || 1);
        map.set(name, prev);
      });
    });

    const list = Array.from(map.values()).sort((a, b) => b.qty - a.qty).slice(0, 5);
    const maxQty = list.length > 0 ? list[0].qty : 1;
    return list.map((item) => ({
      ...item,
      barPct: Math.max(12, Math.round((item.qty / maxQty) * 100)),
    }));
  }, [orders]);

  const recentOrders = useMemo(() => orders.slice(0, 5), [orders]);

  const avgOrderValue = useMemo(() => {
    if (orders.length === 0) return 0;
    return Math.round(stats.totalPenjualan / orders.length);
  }, [orders.length, stats.totalPenjualan]);

  return (
    <div className="admin-page">
      <DashboardNavbar storeName="Cabang Utama Toko" />

      <main className="admin-main">
        <div className="admin-container">
          {/* Top Page Header */}
          <div className="admin-welcome-header">
            <div>
              <h1 className="admin-page-title">Ringkasan Operasional &amp; Performa Kafe</h1>
              <p className="admin-page-subtitle">
                Pantau omzet penjualan, tren transaksi harian, stok bahan baku, dan modul pengelolaan MokaPro.
              </p>
            </div>

            <button
              type="button"
              className="admin-refresh-btn"
              onClick={loadDashboard}
              disabled={loading}
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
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
              <span>{loading ? 'Memuat...' : 'Segarkan Data'}</span>
            </button>
          </div>

          {error && (
            <div className="admin-error-banner" role="alert">
              <span>{error}</span>
              <button type="button" className="admin-retry-btn" onClick={loadDashboard}>
                Coba lagi
              </button>
            </div>
          )}

          {/* 4 KPI Summary Cards */}
          <div className="admin-stats-grid">
            <div className="admin-stat-card">
              <div className="admin-stat-top">
                <p>Total Penjualan</p>
                <span className="admin-stat-pill caramel">Omzet</span>
              </div>
              <h2 className="accent-caramel">
                {loading ? '...' : formatRupiah(stats.totalPenjualan)}
              </h2>
              <span className="admin-stat-foot">
                {orders.length} transaksi · Rata-rata {formatRupiah(avgOrderValue)}
              </span>
            </div>

            <div className="admin-stat-card">
              <div className="admin-stat-top">
                <p>Antrean Dapur (KDS)</p>
                <span className="admin-stat-pill blue">Live</span>
              </div>
              <h2>{loading ? '...' : `${stats.totalKDS} Pesanan`}</h2>
              <span className="admin-stat-foot">
                {stats.totalKDS > 0 ? 'Sedang diracik barista' : 'Semua pesanan selesai'}
              </span>
            </div>

            <div className="admin-stat-card">
              <div className="admin-stat-top">
                <p>Bahan Baku Menipis</p>
                <span className={`admin-stat-pill ${stats.bahanMenipis > 0 ? 'danger' : 'green'}`}>
                  {stats.bahanMenipis > 0 ? 'Perlu Restock' : 'Aman'}
                </span>
              </div>
              <h2 className={stats.bahanMenipis > 0 ? 'accent-danger' : ''}>
                {loading ? '...' : `${stats.bahanMenipis} Item`}
              </h2>
              <span className="admin-stat-foot">
                <Link to="/admin/inventory" className="admin-inline-link">
                  Cek stok inventaris →
                </Link>
              </span>
            </div>

            <div className="admin-stat-card">
              <div className="admin-stat-top">
                <p>Status Operasional</p>
                <span className={`admin-stat-pill ${stats.activeShift ? 'green' : 'neutral'}`}>
                  {stats.activeShift ? 'Aktif' : 'Standby'}
                </span>
              </div>
              <h2>{loading ? '...' : stats.activeShift ? 'Shift Aktif' : 'Terhubung'}</h2>
              <span className="admin-stat-foot">Database &amp; POS tersinkronisasi</span>
            </div>
          </div>

          {/* Analytics Row: Grafik Penjualan 7 Hari + Metode Pembayaran */}
          <div className="admin-analytics-grid">
            {/* Bar Chart 7 Hari */}
            <section className="admin-panel-card">
              <div className="admin-panel-header">
                <div>
                  <h3>Tren Penjualan 7 Hari Terakhir</h3>
                  <span className="admin-panel-sub">Grafik pendapatan harian berdasarkan transaksi masuk</span>
                </div>
                <span className="admin-panel-badge">7 Hari</span>
              </div>

              <div className="admin-panel-body">
                <div className="admin-bar-chart" role="img" aria-label="Grafik penjualan 7 hari terakhir">
                  {dailyTrend.map((day) => (
                    <div key={day.key} className="admin-bar-col">
                      <span className="admin-bar-val">
                        {day.total > 0 ? `${Math.round(day.total / 1000)}rb` : '0'}
                      </span>
                      <div className="admin-bar-track">
                        <div
                          className={`admin-bar-fill ${day.total > 0 ? 'has-value' : ''}`}
                          style={{ height: `${day.heightPct}%` }}
                          title={`${day.label}: ${formatRupiah(day.total)} (${day.count} pesanan)`}
                        />
                      </div>
                      <span className="admin-bar-label">{day.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Metode Pembayaran & Ringkasan */}
            <section className="admin-panel-card">
              <div className="admin-panel-header">
                <div>
                  <h3>Metode Pembayaran</h3>
                  <span className="admin-panel-sub">Perbandingan QRIS &amp; Tunai</span>
                </div>
                <span className="admin-panel-badge">{orders.length} Trx</span>
              </div>

              <div className="admin-panel-body">
                <div className="admin-payment-split-bar">
                  <div
                    className="admin-split-qris"
                    style={{ width: `${paymentBreakdown.qrisPct || 50}%` }}
                    title={`QRIS: ${paymentBreakdown.qrisPct}%`}
                  />
                  <div
                    className="admin-split-cash"
                    style={{ width: `${paymentBreakdown.cashPct || 50}%` }}
                    title={`Tunai: ${paymentBreakdown.cashPct}%`}
                  />
                </div>

                <div className="admin-payment-legend">
                  <div className="admin-legend-item">
                    <div className="admin-legend-title">
                      <span className="admin-dot qris" />
                      <span>QRIS / Non-Tunai ({paymentBreakdown.qrisPct}%)</span>
                    </div>
                    <strong>{formatRupiah(paymentBreakdown.qrisTotal)}</strong>
                    <small>{paymentBreakdown.qrisCount} transaksi</small>
                  </div>

                  <div className="admin-legend-item">
                    <div className="admin-legend-title">
                      <span className="admin-dot cash" />
                      <span>Tunai / Cash ({paymentBreakdown.cashPct}%)</span>
                    </div>
                    <strong>{formatRupiah(paymentBreakdown.cashTotal)}</strong>
                    <small>{paymentBreakdown.cashCount} transaksi</small>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Second Analytics Row: Menu Terlaris + Transaksi Terbaru */}
          <div className="admin-analytics-grid secondary">
            {/* Top Menu Terlaris */}
            <section className="admin-panel-card">
              <div className="admin-panel-header">
                <div>
                  <h3>Menu Paling Laris</h3>
                  <span className="admin-panel-sub">Peringkat produk berdasarkan porsi terjual</span>
                </div>
                <Link to="/admin/menu" className="admin-header-link">
                  Kelola Menu →
                </Link>
              </div>

              <div className="admin-panel-body">
                {topProducts.length === 0 ? (
                  <p className="admin-empty-text">Belum ada data penjualan produk.</p>
                ) : (
                  <div className="admin-top-products">
                    {topProducts.map((item, idx) => (
                      <div key={item.name} className="admin-product-row">
                        <div className="admin-product-meta">
                          <span className="admin-rank-num">#{idx + 1}</span>
                          <span className="admin-product-name">{item.name}</span>
                          <strong className="admin-product-qty">{item.qty} terjual</strong>
                        </div>
                        <div className="admin-product-track">
                          <div
                            className="admin-product-fill"
                            style={{ width: `${item.barPct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Transaksi Terakhir */}
            <section className="admin-panel-card">
              <div className="admin-panel-header">
                <div>
                  <h3>Transaksi Terbaru</h3>
                  <span className="admin-panel-sub">5 pembayaran terakhir yang masuk sistem</span>
                </div>
                <Link to="/history" className="admin-header-link">
                  Semua Riwayat →
                </Link>
              </div>

              <div className="admin-panel-body">
                {recentOrders.length === 0 ? (
                  <p className="admin-empty-text">Belum ada transaksi tercatat.</p>
                ) : (
                  <div className="admin-recent-orders">
                    {recentOrders.map((trx) => (
                      <div key={trx.id} className="admin-order-row">
                        <div className="admin-order-left">
                          <strong>{trx.order_number}</strong>
                          <span>
                            {trx.type} · {String(trx.payment_method || '').toLowerCase() === 'qris' ? 'QRIS' : 'Tunai'} · {formatDateTime(trx.created_at)}
                          </span>
                        </div>
                        <div className="admin-order-right">
                          <strong>{formatRupiah(trx.total)}</strong>
                          <span className="admin-order-status">{trx.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Section Title: Modul Pengelolaan */}
          <div className="admin-section-heading">
            <h2>Modul Operasional &amp; Manajemen</h2>
            <p>Pilih modul di bawah untuk mengelola operasional harian maupun pengaturan toko.</p>
          </div>

          {/* 7 Module Cards Grid */}
          <div className="admin-module-grid">
            {MODULES.map((mod) => (
              <Link key={mod.to} to={mod.to} className="admin-module-card">
                <div className="admin-module-top">
                  <div className="admin-module-icon">{renderModuleIcon(mod.icon)}</div>
                  <span className="admin-module-badge">{mod.badge}</span>
                </div>
                <h3>{mod.title}</h3>
                <p>{mod.desc}</p>
                <span className="admin-module-cta">
                  Buka modul
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </main>

      {/* Dark Espresso Footer */}
      <footer className="admin-footer">
        <div className="admin-footer-container">
          <p className="admin-footer-copy">© 2026 MokaPro POS &amp; Roastery OS.</p>
          <div className="admin-footer-status">
            <div className="status-indicator">
              <span className="status-dot"></span>
              <span className="status-text">Cloud Tersinkronisasi</span>
            </div>
            <span className="status-separator">•</span>
            <span className="terminal-id">Admin Console #01</span>
          </div>
        </div>
      </footer>
    </div>
  );
}