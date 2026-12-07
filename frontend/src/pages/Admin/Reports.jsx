import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/useAuth';
import DashboardNavbar from '../../components/DashboardNavbar/DashboardNavbar';
import { apiFetch } from '../../lib/api';
import './Reports.css';

const SHIFT_SLOTS = [
  { number: 1, label: 'Shift 1 (Pagi)' },
  { number: 2, label: 'Shift 2 (Siang)' },
  { number: 3, label: 'Shift 3 (Malam)' },
];

export default function Reports() {
  const { user } = useAuth();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReportData = useCallback(async () => {
    const response = await apiFetch('/api/admin/reports');
    const payload = await response.json();
    return payload.data || null;
  }, []);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      setReport(await fetchReportData());
    } catch (requestError) {
      setError(requestError.message || 'Gagal memuat laporan penjualan.');
    } finally {
      setLoading(false);
    }
  }, [fetchReportData]);

  useEffect(() => {
    let cancelled = false;

    fetchReportData()
      .then((data) => {
        if (!cancelled) {
          setReport(data);
          setError('');
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError.message || 'Gagal memuat laporan penjualan.');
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
  }, [fetchReportData]);

  const todaySales = Number(report?.today_sales || 0);
  const totalOrders = Number(report?.total_orders || 0);
  const cashSales = Number(report?.active_shift?.cash_sales ?? report?.cash_sales ?? 0);
  const qrisSales = Number(report?.active_shift?.qris_sales ?? report?.qris_sales ?? 0);
  const openingFloat = Number(report?.active_shift?.opening_float || 0);
  const expectedDrawerCash = openingFloat + cashSales;
  const topProductName = report?.top_product?.name || '-';
  const activeShiftLabel = report?.active_shift?.shift_label || (report?.active_shift ? 'Shift Aktif' : 'Belum Ada Shift');
  const activeCashierName = report?.active_shift?.cashier_name || user?.name || '-';
  const todayShifts = useMemo(
    () => (Array.isArray(report?.today_shifts) ? report.today_shifts : []),
    [report],
  );
  const hourlySales = useMemo(
    () => (Array.isArray(report?.hourly_sales) ? report.hourly_sales : []),
    [report],
  );

  const maxHourlyTotal = useMemo(
    () => Math.max(...hourlySales.map((b) => Number(b.total || 0)), 1),
    [hourlySales],
  );

  const handleExportCsv = () => {
    if (!report) return;

    const todayStr = new Date().toISOString().slice(0, 10);
    const rows = [
      ['LAPORAN PENJUALAN & SHIFT HARIAN - MOKAPRO POS'],
      ['Tanggal Cetak', new Date().toLocaleString('id-ID')],
      [],
      ['RINGKASAN HARIAN'],
      ['Penjualan Hari Ini (Rp)', todaySales],
      ['Total Transaksi', totalOrders],
      ['Produk Terlaris', topProductName],
      ['Tunai Masuk (Rp)', cashSales],
      ['QRIS / Non-Tunai (Rp)', qrisSales],
      [],
      ['AUDIT 3 SHIFT HARIAN'],
      ['Sesi Shift', 'Kasir', 'Modal Awal (Rp)', 'Tunai (Rp)', 'QRIS (Rp)', 'Total Omzet (Rp)', 'Jumlah Pesanan', 'Status'],
      ...SHIFT_SLOTS.map((slot) => {
        const s = todayShifts.find((item) => item.shift_number === slot.number);
        if (!s) {
          return [slot.label, '-', 0, 0, 0, 0, 0, 'Belum Mulai'];
        }
        return [
          s.shift_label,
          s.cashier_name,
          Number(s.opening_float || 0),
          Number(s.cash_sales || 0),
          Number(s.qris_sales || 0),
          Number(s.total_sales || 0),
          Number(s.total_orders || 0),
          s.is_active ? 'Sedang Aktif' : 'Selesai',
        ];
      }),
      [],
      ['TREN PENJUALAN PER JAM'],
      ['Jam', 'Jumlah Pesanan', 'Total Omzet (Rp)'],
      ...hourlySales.map((b) => [b.hour, Number(b.orders || 0), Number(b.total || 0)]),
    ];

    const csvContent = rows
      .map((row) =>
        row
          .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
          .join(','),
      )
      .join('\r\n');

    const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Laporan-MokaPro-${todayStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="reports-page">
      <DashboardNavbar storeName="Cabang Utama Toko" />

      <main className="reports-main">
        <div className="reports-container">
          {/* Header */}
          <div className="reports-header">
            <div>
              <h1 className="reports-title">Laporan Penjualan &amp; Shift</h1>
              <p className="reports-subtitle">
                Ringkasan omzet harian, distribusi transaksi per jam, serta audit 3 shift kasir harian.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="rep-btn-refresh"
                onClick={handleExportCsv}
                disabled={loading || !report}
              >
                ↓ Ekspor CSV / Excel
              </button>
              <button
                type="button"
                className="rep-btn-refresh"
                onClick={loadReports}
                disabled={loading}
              >
                {loading ? 'Memuat...' : '↻ Segarkan Data'}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="rep-banner-error">
              <span>{error}</span>
              <button type="button" onClick={loadReports} className="rep-retry-link">
                Coba lagi
              </button>
            </div>
          )}

          {loading ? (
            <p role="status" className="rep-loading-state">Memuat data laporan...</p>
          ) : (
            <>
              {/* 4 KPI Summary Cards */}
              <div className="rep-stats-grid">
                <div className="rep-stat-card">
                  <span className="rep-stat-label">Penjualan Hari Ini</span>
                  <strong className="rep-stat-val accent">
                    Rp {todaySales.toLocaleString('id-ID')}
                  </strong>
                  <span className="rep-stat-sub">Total pendapatan kotor harian</span>
                </div>

                <div className="rep-stat-card">
                  <span className="rep-stat-label">Total Transaksi</span>
                  <strong className="rep-stat-val">{totalOrders} Pesanan</strong>
                  <span className="rep-stat-sub">
                    Rata-rata Rp{' '}
                    {(totalOrders > 0 ? Math.round(todaySales / totalOrders) : 0).toLocaleString('id-ID')}{' '}
                    / struk
                  </span>
                </div>

                <div className="rep-stat-card">
                  <span className="rep-stat-label">Produk Terlaris</span>
                  <strong className="rep-stat-val">{topProductName}</strong>
                  <span className="rep-stat-sub">Item paling diminati hari ini</span>
                </div>

                <div className="rep-stat-card">
                  <span className="rep-stat-label">Sesi Shift Aktif</span>
                  <strong className={`rep-stat-val ${report?.active_shift ? 'good' : 'muted'}`}>
                    {activeShiftLabel}
                  </strong>
                  <span className="rep-stat-sub">
                    {report?.active_shift ? `Kasir: ${activeCashierName}` : `${todayShifts.length} / 3 shift tercatat hari ini`}
                  </span>
                </div>
              </div>

              {/* Dual-Column Analytics & Shift Summary */}
              <div className="rep-content-grid">
                {/* Left: Hourly Sales Trend */}
                <div className="rep-panel-card">
                  <div className="rep-panel-header">
                    <div>
                      <h3>Tren Penjualan Harian (Per Jam)</h3>
                      <span className="rep-panel-sub">Distribusi pesanan dan omzet berdasarkan jam operasional</span>
                    </div>
                    <span className="rep-panel-badge">{hourlySales.length} Jam Aktif</span>
                  </div>

                  <div className="rep-panel-body">
                    {hourlySales.length === 0 ? (
                      <div className="rep-empty-chart">
                        Belum ada transaksi tercatat hari ini.
                      </div>
                    ) : (
                      <ul className="rep-hourly-list">
                        {hourlySales.map((bucket) => {
                          const total = Number(bucket.total || 0);
                          const pct = Math.max(8, Math.round((total / maxHourlyTotal) * 100));

                          return (
                            <li key={bucket.hour} className="rep-hourly-row">
                              <div className="rep-hourly-top">
                                <div className="rep-hourly-left">
                                  <span className="rep-hour-pill">{bucket.hour}</span>
                                  <span className="rep-hour-orders">{bucket.orders} pesanan</span>
                                </div>
                                <strong className="rep-hour-total">
                                  Rp {total.toLocaleString('id-ID')}
                                </strong>
                              </div>
                              <div className="rep-progress-track">
                                <div className="rep-progress-fill" style={{ width: `${pct}%` }} />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Right: Cashier Shift Recap */}
                <div className="rep-panel-card">
                  <div className="rep-panel-header">
                    <div>
                      <h3>Rekapitulasi Shift Aktif</h3>
                      <span className="rep-panel-sub">
                        {report?.active_shift ? activeShiftLabel : 'Rincian kas sesi berjalan'}
                      </span>
                    </div>
                  </div>

                  <div className="rep-panel-body">
                    <ul className="rep-summary-list">
                      <li>
                        <span>Sesi Shift</span>
                        <strong>{report?.active_shift ? activeShiftLabel : '-'}</strong>
                      </li>
                      <li>
                        <span>Kasir Bertugas</span>
                        <strong>{activeCashierName}</strong>
                      </li>
                      <li>
                        <span>Modal Kas Awal</span>
                        <strong>Rp {openingFloat.toLocaleString('id-ID')}</strong>
                      </li>
                      <li>
                        <span>Tunai Masuk</span>
                        <strong className="text-green">+ Rp {cashSales.toLocaleString('id-ID')}</strong>
                      </li>
                      <li>
                        <span>QRIS / Non-Tunai</span>
                        <strong className="text-blue">Rp {qrisSales.toLocaleString('id-ID')}</strong>
                      </li>
                      <li className="rep-summary-total">
                        <span>Estimasi Uang Tunai di Laci</span>
                        <strong>Rp {expectedDrawerCash.toLocaleString('id-ID')}</strong>
                      </li>
                    </ul>

                    <button type="button" className="rep-btn-primary" onClick={loadReports}>
                      Segarkan Rekap Laporan
                    </button>
                  </div>
                </div>
              </div>

              {/* Log Audit 3 Shift Harian */}
              <div className="rep-panel-card" style={{ marginTop: '22px' }}>
                <div className="rep-panel-header">
                  <div>
                    <h3>Audit Log 3 Shift Harian</h3>
                    <span className="rep-panel-sub">
                      Penanggung jawab kasir dan rincian omzet per sesi (Shift 1 Pagi, Shift 2 Siang, Shift 3 Malam)
                    </span>
                  </div>
                  <span className="rep-panel-badge">{todayShifts.length} / 3 Sesi</span>
                </div>

                <div className="rep-panel-body">
                  <div className="rep-table-scroll">
                    <table className="rep-shift-table">
                      <thead>
                        <tr>
                          <th>Sesi Shift</th>
                          <th>Kasir Penanggung Jawab</th>
                          <th>Waktu Buka – Tutup</th>
                          <th>Modal Awal</th>
                          <th>Tunai</th>
                          <th>QRIS</th>
                          <th>Total Omzet</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {SHIFT_SLOTS.map((slot) => {
                          const s = todayShifts.find((item) => item.shift_number === slot.number);

                          if (!s) {
                            return (
                              <tr key={slot.number} className="rep-row-empty">
                                <td><strong>{slot.label}</strong></td>
                                <td>-</td>
                                <td>Belum dibuka</td>
                                <td>-</td>
                                <td>-</td>
                                <td>-</td>
                                <td>-</td>
                                <td>
                                  <span className="rep-shift-badge idle">Belum Mulai</span>
                                </td>
                              </tr>
                            );
                          }

                          const openTime = s.opened_at
                            ? new Date(s.opened_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                            : '-';
                          const closeTime = s.closed_at
                            ? new Date(s.closed_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                            : 'Sekarang';

                          return (
                            <tr key={slot.number}>
                              <td>
                                <strong>{s.shift_label}</strong>
                                <div className="rep-sub-code">Log #{s.id}</div>
                              </td>
                              <td><strong>{s.cashier_name}</strong></td>
                              <td>{openTime} – {closeTime}</td>
                              <td>Rp {Number(s.opening_float || 0).toLocaleString('id-ID')}</td>
                              <td className="text-green">Rp {Number(s.cash_sales || 0).toLocaleString('id-ID')}</td>
                              <td className="text-blue">Rp {Number(s.qris_sales || 0).toLocaleString('id-ID')}</td>
                              <td>
                                <strong>Rp {Number(s.total_sales || 0).toLocaleString('id-ID')}</strong>
                                <div className="rep-sub-code">{s.total_orders} pesanan</div>
                              </td>
                              <td>
                                <span className={`rep-shift-badge ${s.is_active ? 'active' : 'closed'}`}>
                                  {s.is_active ? 'Sedang Aktif' : 'Selesai'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </main>

      {/* Dark Espresso Footer */}
      <footer className="rep-footer">
        <div className="rep-footer-container">
          <p className="rep-footer-copy">© 2026 MokaPro POS &amp; Roastery OS.</p>
          <div className="rep-footer-status">
            <div className="status-indicator">
              <span className="status-dot"></span>
              <span className="status-text">Cloud Tersinkronisasi</span>
            </div>
            <span className="status-separator">•</span>
            <span className="terminal-id">Financial Ledger #01</span>
          </div>
        </div>
      </footer>
    </div>
  );
}