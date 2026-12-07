import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';
import './TableSelectionModal.css';

export default function TableSelectionModal({ isOpen, onClose, onConfirmTable }) {
  const [tablesData, setTablesData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clearingId, setClearingId] = useState(null);
  const [error, setError] = useState('');

  const fetchTables = useCallback(() => {
    setLoading(true);
    apiFetch('/api/tables')
      .then((response) => response.json())
      .then((payload) => {
        setTablesData(Array.isArray(payload.data) ? payload.data : []);
        setError('');
      })
      .catch((requestError) => {
        setError(requestError.message || 'Gagal memuat status meja.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetchTables();
  }, [isOpen, fetchTables]);

  const handleClearTable = async (table) => {
    const confirmed = window.confirm(`Tandai ${table.name} sudah selesai dan kosongkan meja?`);
    if (!confirmed) return;

    setClearingId(table.id);
    setError('');
    try {
      const response = await apiFetch(`/api/tables/${table.id}/clear`, {
        method: 'POST',
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || 'Gagal mengosongkan meja.');
      }
      fetchTables();
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan saat mengosongkan meja.');
    } finally {
      setClearingId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="table-modal-overlay" onClick={onClose}>
      <div className="table-modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="table-modal-header">
          <h2 className="table-modal-title">Denah Visual Meja</h2>
          <button type="button" className="table-modal-close-btn" onClick={onClose}>×</button>
        </div>
        <p className="table-modal-subtitle">
          Klik meja hijau untuk pesanan baru, atau klik meja merah untuk mengosongkannya.
        </p>

        {error && (
          <p role="alert" style={{ marginBottom: '12px', fontSize: '12px', textAlign: 'center', color: '#b91c1c' }}>
            {error}
          </p>
        )}

        {loading ? (
          <p role="status" style={{ padding: '20px', textAlign: 'center', color: '#7a6d64' }}>
            Memuat ketersediaan meja...
          </p>
        ) : (
          <div className="table-grid">
            {tablesData.map((table) => {
              const isAvailable = Boolean(table.available);
              const isClearing = clearingId === table.id;
              return (
                <button
                  key={table.code || table.id}
                  type="button"
                  className={`table-card ${isAvailable ? 'available' : 'occupied'}`}
                  disabled={isClearing}
                  onClick={() => {
                    if (isAvailable) {
                      onConfirmTable(table.name, 'Dine-In', table.capacity);
                    } else {
                      handleClearTable(table);
                    }
                  }}
                >
                  <div className="table-card-icon">▦</div>
                  <span className="table-card-name">{table.name}</span>
                  <span className="table-card-status">
                    {isClearing
                      ? 'Mengosongkan...'
                      : isAvailable
                        ? `Kosong (${table.capacity} Kursi)`
                        : 'Terisi • Kosongkan'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="table-modal-bottom">
          <button type="button" className="table-takeaway-btn" onClick={() => onConfirmTable('Tanpa Meja', 'Takeaway', 0)}>
            Tanpa Meja (Takeaway)
          </button>
        </div>
      </div>
    </div>
  );
}