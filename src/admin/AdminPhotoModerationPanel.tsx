import { useCallback, useEffect, useState } from 'react';
import { adminReq } from './adminApi';

interface PhotoModItem {
  kind: 'inventory';
  id: string;
  shopId: string;
  catItemId: string;
  storeName: string;
  storeKind: string;
  itemName: string;
  brandName: string;
  packLabel: string;
  imgStatus: 'pending' | 'approved' | 'rejected';
  catImgStatus: string;
  rejectReason: string | null;
  imageUrl: string | null;
  thumbUrl: string | null;
  updatedUtc: string | null;
}

export function AdminPhotoModerationPanel({ notify }: { notify: (msg: string) => void }) {
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [items, setItems] = useState<PhotoModItem[]>([]);
  const [loading, setLoading] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter === 'all' ? '' : `?status=${statusFilter}`;
      const res = await adminReq<{ items: PhotoModItem[] }>(`/api/admin/photo-moderation${qs}`);
      setItems(res.items || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load photo moderation queue');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, notify]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleApprove = async (item: PhotoModItem, promoteToCatalog: boolean) => {
    try {
      await adminReq(`/api/admin/photo-moderation/inventory/${item.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ promoteToCatalog }),
      });
      notify(promoteToCatalog ? 'Photo approved and promoted to catalog.' : 'Shop photo approved.');
      void loadQueue();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Approve failed');
    }
  };

  const handleReject = async (item: PhotoModItem) => {
    const reason = window.prompt('Rejection reason (shown to shopkeeper):', 'Blurry or mismatched product image');
    if (!reason || !reason.trim()) return;
    try {
      await adminReq(`/api/admin/photo-moderation/inventory/${item.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      });
      notify('Photo rejected.');
      void loadQueue();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reject failed');
    }
  };

  return (
    <div style={{ marginBottom: '20px' }} data-testid="admin-photo-moderation-panel">
      <div className="adm-toolbar" style={{ justifyContent: 'space-between', marginBottom: '10px' }}>
        <h3 style={{ margin: 0 }}>Product Photo Moderation Queue</h3>
        <select
          aria-label="Filter photo moderation queue by status"
          className="adm-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'pending' | 'approved' | 'rejected' | 'all')}
          data-testid="photo-mod-filter"
        >
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="all">All Photos</option>
        </select>
      </div>

      {loading ? (
        <div className="adm-card">Loading photo queue…</div>
      ) : items.length === 0 ? (
        <div className="adm-card" style={{ color: '#64748b' }}>No product photos in &ldquo;{statusFilter}&rdquo; state.</div>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Preview</th>
                <th>Product</th>
                <th>Shop</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} data-testid={`photo-mod-row-${item.id}`}>
                  <td>
                    {item.thumbUrl && (
                      <img
                        src={item.thumbUrl}
                        alt={item.itemName}
                        style={{ width: '56px', height: '56px', objectFit: 'cover', borderRadius: '6px' }}
                      />
                    )}
                  </td>
                  <td>
                    <strong>{item.brandName}</strong> {item.itemName}
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{item.packLabel}</div>
                  </td>
                  <td>{item.storeName} ({item.storeKind})</td>
                  <td>
                    <span className="adm-badge">{item.imgStatus}</span>
                    {item.rejectReason && (
                      <div style={{ fontSize: '11px', color: '#b91c1c', marginTop: '4px' }}>{item.rejectReason}</div>
                    )}
                  </td>
                  <td style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="adm-btn outline"
                      data-testid={`approve-photo-shop-${item.id}`}
                      onClick={() => void handleApprove(item, false)}
                    >
                      Approve (Shop)
                    </button>
                    <button
                      type="button"
                      className="adm-btn"
                      data-testid={`approve-photo-cat-${item.id}`}
                      onClick={() => void handleApprove(item, true)}
                    >
                      Approve + Catalog
                    </button>
                    <button
                      type="button"
                      className="adm-btn danger"
                      data-testid={`reject-photo-${item.id}`}
                      onClick={() => void handleReject(item)}
                    >
                      Reject
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
