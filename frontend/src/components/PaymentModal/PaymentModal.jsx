import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { apiFetch } from '../../lib/api';
import './PaymentModal.css';

function formatCountdown(seconds) {
  const clamped = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * PaymentModal component
 * Modal metode pembayaran dengan dua mode: QRIS dinamis dan Tunai (Cash)
 */
export default function PaymentModal({
  isOpen,
  total = 0,
  items = [],
  submitting = false,
  error = '',
  onClose,
  onPaymentConfirm,
}) {
  const [activeTab, setActiveTab] = useState('qris'); // 'qris' | 'cash'
  const [cashReceived, setCashReceived] = useState('');

  const [qrisData, setQrisData] = useState(null);
  const [qrisImageUrl, setQrisImageUrl] = useState('');
  const [qrisLoading, setQrisLoading] = useState(() => Boolean(isOpen && items.length > 0));
  const [qrisError, setQrisError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [manualReference, setManualReference] = useState('');
  const [qrisRequestTick, setQrisRequestTick] = useState(0);

  const qrisPayloadItems = useMemo(
    () => items.map((item) => ({ id: Number(item.id), quantity: Number(item.quantity) })),
    [items],
  );
  const itemsSignature = useMemo(() => JSON.stringify(qrisPayloadItems), [qrisPayloadItems]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'qris' || qrisPayloadItems.length === 0) {
      return undefined;
    }

    let cancelled = false;

    apiFetch('/api/payments/qris/generate', {
      method: 'POST',
      body: JSON.stringify({ items: qrisPayloadItems }),
    })
      .then((response) => response.json())
      .then(async (payload) => {
        const data = payload?.data;
        if (!data?.payload) {
          throw new Error('Payload QRIS tidak valid dari server.');
        }

        const dataUrl = await QRCode.toDataURL(data.payload, {
          width: 220,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: {
            dark: '#1e120a',
            light: '#ffffff',
          },
        });

        if (!cancelled) {
          const initialSeconds = data.expires_at
            ? Math.max(0, Math.floor((new Date(data.expires_at).getTime() - Date.now()) / 1000))
            : Number(data.expires_in_seconds || 300);
          setQrisData(data);
          setQrisImageUrl(dataUrl);
          setSecondsLeft(initialSeconds);
          setQrisError('');
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setQrisData(null);
          setQrisImageUrl('');
          setQrisError(requestError.message || 'Gagal membuat kode QRIS dinamis.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setQrisLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, qrisRequestTick, itemsSignature, qrisPayloadItems]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'qris' || !qrisData?.expires_at) {
      return undefined;
    }

    const expiresMs = new Date(qrisData.expires_at).getTime();
    if (Number.isNaN(expiresMs)) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isOpen, activeTab, qrisData]);

  if (!isOpen) return null;

  const formatRupiah = (val) => `Rp ${Number(val).toLocaleString('id-ID')}`;

  const cashReceivedNum = Number(String(cashReceived).replace(/\D/g, '')) || 0;
  const change = cashReceivedNum - total;
  const isUnderPaid = cashReceivedNum > 0 && change < 0;
  const isCashValid = cashReceivedNum >= total;

  const isQrisExpired = Boolean(qrisData) && secondsLeft <= 0;
  const isQrisReady = Boolean(qrisData && qrisImageUrl && !qrisLoading && !qrisError && !isQrisExpired);
  const effectiveTotal = activeTab === 'qris' && qrisData?.amount ? Number(qrisData.amount) : total;

  const handleCashInput = (e) => {
    const raw = e.target.value.replace(/\D/g, '');
    setCashReceived(raw);
  };

  const handleRefreshQris = () => {
    if (submitting) return;
    setQrisLoading(true);
    setQrisError('');
    setQrisData(null);
    setQrisImageUrl('');
    setQrisRequestTick((prev) => prev + 1);
  };

  const handleConfirm = () => {
    if (activeTab === 'cash' && !isCashValid) return;
    if (activeTab === 'qris' && !isQrisReady) return;

    onPaymentConfirm({
      method: activeTab,
      cashReceived: cashReceivedNum,
      change: activeTab === 'cash' ? change : 0,
      paymentReference: activeTab === 'qris'
        ? (manualReference.trim() || qrisData?.reference || null)
        : null,
    });
  };

  const handleTabChange = (tab) => {
    if (submitting || tab === activeTab) return;
    setActiveTab(tab);
    setCashReceived('');
    if (tab === 'qris' && qrisPayloadItems.length > 0 && !qrisData) {
      setQrisLoading(true);
      setQrisError('');
    }
  };

  const isConfirmDisabled = submitting || (activeTab === 'cash' ? !isCashValid : !isQrisReady);

  return (
    <div
      className="payment-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div
        className="payment-modal-container"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="payment-modal-header">
          <h2 id="payment-modal-title" className="payment-modal-title">
            Metode Pembayaran
          </h2>
          <button
            type="button"
            className="payment-modal-close-btn"
            onClick={onClose}
            aria-label="Tutup metode pembayaran"
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none"
              stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="payment-total-box">
          <span className="payment-total-label">Total Tagihan Transaksi</span>
          <span className="payment-total-amount">{formatRupiah(effectiveTotal)}</span>
        </div>

        <div className="payment-tabs" role="tablist" aria-label="Metode Pembayaran">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'qris'}
            className={`payment-tab-btn ${activeTab === 'qris' ? 'active' : ''}`}
            onClick={() => handleTabChange('qris')}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
            </svg>
            QRIS Dinamis
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cash'}
            className={`payment-tab-btn ${activeTab === 'cash' ? 'active' : ''}`}
            onClick={() => handleTabChange('cash')}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="2" y="6" width="20" height="12" rx="2" />
              <circle cx="12" cy="12" r="2" />
              <path d="M6 12h.01M18 12h.01" />
            </svg>
            Tunai (Cash)
          </button>
        </div>

        <div className="payment-tab-content">
          {activeTab === 'qris' && (
            <div className="payment-qris-section" role="tabpanel">
              {qrisData && (
                <div className="qris-header-bar">
                  <div>
                    <strong className="qris-merchant-name">{qrisData.merchant_name}</strong>
                    <span className="qris-merchant-city">{qrisData.merchant_city}</span>
                  </div>
                  <span className={`qris-mode-badge ${qrisData.mode === 'merchant' ? 'merchant' : 'sandbox'}`}>
                    {qrisData.mode === 'merchant' ? 'Merchant Aktif' : 'Mode Simulasi'}
                  </span>
                </div>
              )}

              <div className="qris-code-wrap" aria-label="QR Code pembayaran QRIS">
                {qrisLoading ? (
                  <div className="qris-state-box" role="status">
                    <span>Membuat QRIS dinamis...</span>
                  </div>
                ) : qrisError ? (
                  <div className="qris-state-box qris-state-error" role="alert">
                    <p>{qrisError}</p>
                    <button type="button" className="qris-refresh-btn" onClick={handleRefreshQris}>
                      Coba Lagi
                    </button>
                  </div>
                ) : qrisImageUrl ? (
                  <>
                    <img
                      src={qrisImageUrl}
                      alt={`QR Code QRIS untuk nominal ${formatRupiah(effectiveTotal)}`}
                      className={`qris-code-img ${isQrisExpired ? 'expired' : ''}`}
                    />
                    {isQrisExpired && (
                      <div className="qris-expired-overlay" role="status">
                        <span>QR Kedaluwarsa</span>
                        <button type="button" className="qris-refresh-btn" onClick={handleRefreshQris}>
                          Buat QR Baru
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="qris-state-box">
                    <span>Tambahkan item ke keranjang untuk membuat QRIS.</span>
                  </div>
                )}
              </div>

              {qrisData && !qrisLoading && !qrisError && (
                <div className="qris-meta-row">
                  <span className="qris-ref-code">Ref: {qrisData.reference}</span>
                  <div className="qris-timer-actions">
                    <span className={`qris-timer ${secondsLeft <= 30 ? 'warning' : ''}`}>
                      Berlaku {formatCountdown(secondsLeft)}
                    </span>
                    <button
                      type="button"
                      className="qris-refresh-link"
                      onClick={handleRefreshQris}
                      disabled={submitting}
                    >
                      Muat Ulang
                    </button>
                  </div>
                </div>
              )}

              <div className="qris-ref-group">
                <label htmlFor="qris-ref-input" className="qris-ref-label">
                  No. Referensi / RRN E-Wallet (Opsional)
                </label>
                <input
                  id="qris-ref-input"
                  type="text"
                  maxLength={128}
                  className="qris-ref-input"
                  value={manualReference}
                  onChange={(e) => setManualReference(e.target.value)}
                  placeholder={qrisData ? `Otomatis: ${qrisData.reference}` : 'Contoh: RRN-0012345678'}
                  disabled={submitting}
                />
              </div>

              <p className="qris-hint">
                Scan QR Code di atas memakai e-wallet atau mobile banking, lalu pastikan dana masuk sebelum konfirmasi.
              </p>
            </div>
          )}

          {activeTab === 'cash' && (
            <div className="payment-cash-section" role="tabpanel">
              <div className="cash-field-group">
                <label htmlFor="cash-received-input" className="cash-field-label">
                  Uang diterima (Rp)
                </label>
                <input
                  id="cash-received-input"
                  type="text"
                  inputMode="numeric"
                  className={`cash-input ${isUnderPaid ? 'cash-input-error' : ''}`}
                  value={cashReceived ? Number(cashReceived).toLocaleString('id-ID') : ''}
                  onChange={handleCashInput}
                  placeholder=""
                  autoFocus
                />
                {isUnderPaid && (
                  <span className="cash-input-hint-error" role="alert">
                    Uang kurang {formatRupiah(Math.abs(change))}
                  </span>
                )}
                {!isUnderPaid && cashReceived === '' && (
                  <span className="cash-input-hint">Masukkan nominal pembayaran.</span>
                )}
              </div>

              {cashReceivedNum >= total && cashReceivedNum > 0 && (
                <div className="cash-change-row">
                  <span className="cash-change-label">Kembalian</span>
                  <span className="cash-change-val">{formatRupiah(change)}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {error && (
          <p
            role="alert"
            style={{
              margin: '0 24px 12px',
              padding: '10px 12px',
              borderRadius: '8px',
              backgroundColor: '#fef2f2',
              color: '#b91c1c',
              fontSize: '13px',
            }}
          >
            {error}
          </p>
        )}

        <button
          type="button"
          className={`payment-confirm-btn ${isConfirmDisabled ? 'disabled' : ''}`}
          disabled={isConfirmDisabled}
          onClick={handleConfirm}
        >
          <span>
            {submitting
              ? 'Memproses Pembayaran...'
              : (activeTab === 'qris' ? 'Konfirmasi Pembayaran QRIS' : 'Konfirmasi Pembayaran Tunai')}
          </span>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none"
            stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="5" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
          </svg>
        </button>
      </div>
    </div>
  );
}
