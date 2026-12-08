import { useState } from 'react';
import { createAddressApi, deleteAddressApi, type CustomerAddressDto } from '../../../data/billingApi';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  addresses: CustomerAddressDto[];
  selectedAddressId: string | null;
  onSelect: (id: string) => void;
  onRefresh: () => Promise<void>;
  userLocation?: { lat: number; lng: number } | null;
  notify: (msg: string) => void;
}

export function AddressPickerSection({
  addresses,
  selectedAddressId,
  onSelect,
  onRefresh,
  userLocation,
  notify,
}: Props) {
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('Home');
  const [addrLine, setAddrLine] = useState('');
  const [pincode, setPincode] = useState('132103');
  const [attachPin, setAttachPin] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSaveAddress() {
    if (addrLine.trim().length < 5 || !/^[1-9][0-9]{5}$/.test(pincode.trim())) return;
    setSaving(true);
    try {
      const created = await createAddressApi({
        label: label.trim() || 'Home',
        addrLine: addrLine.trim(),
        pincode: pincode.trim(),
        latDec: attachPin && userLocation ? userLocation.lat : null,
        lngDec: attachPin && userLocation ? userLocation.lng : null,
        isDefault: addresses.length === 0,
      });
      await onRefresh();
      onSelect(created.id);
      setAddrLine('');
      setAdding(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : t('common.saveFailed'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteAddressApi(id);
      await onRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : t('common.deleteFailed'));
    }
  }

  return (
    <div style={{ marginBottom: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#2b472f' }}>{t('cart.addrHeading')}</span>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          data-testid="toggle-add-address-btn"
          style={{
            border: '1px solid #bfd3b4',
            background: '#f5f9f0',
            color: '#1f5333',
            borderRadius: '7px',
            padding: '4px 9px',
            fontSize: '11px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {adding ? t('cart.addrCancelBtn') : t('cart.addrAddBtn')}
        </button>
      </div>

      {addresses.length === 0 ? (
        <div style={{ fontSize: '11.5px', color: '#7a6220', background: '#fff9eb', border: '1px solid #f2dfb3', borderRadius: '8px', padding: '10px 12px', marginBottom: '10px' }}>
          {t('cart.addrEmpty')}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
          {addresses.map((addr) => {
            const active = selectedAddressId === addr.id;
            return (
              <div
                key={addr.id}
                onClick={() => onSelect(addr.id)}
                data-testid={`address-option-${addr.id}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '9px 11px',
                  borderRadius: '9px',
                  cursor: 'pointer',
                  background: active ? '#edf6e8' : '#fafcf8',
                  border: active ? '2px solid #285e3c' : '1px solid #dce5d3',
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#1b472d' }}>
                    <span>{addr.label}</span>
                    {addr.isDefault && (
                      <span style={{ fontSize: '9.5px', background: '#d7ebd0', color: '#215835', padding: '1px 6px', borderRadius: '4px' }}>
                        {t('cart.addrDefaultBadge')}
                      </span>
                    )}
                    {addr.latDec != null && addr.lngDec != null && (
                      <span style={{ fontSize: '9.5px', color: '#4c6d56' }}>📍</span>
                    )}
                  </div>
                  <div style={{ fontSize: '11px', color: '#4d614e', marginTop: '2px' }}>
                    {addr.addrLine} ({addr.pincode})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDelete(addr.id);
                  }}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#9b3a30',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {t('cart.addrDeleteBtn')}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {adding && (
        <div style={{ background: '#f5f8f2', border: '1px solid #d5e2cb', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <input
            type="text"
            className="field"
            style={{ margin: 0, padding: '8px 10px', fontSize: '12px' }}
            placeholder={t('cart.addrLabelPlaceholder')}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            data-testid="new-addr-label"
          />
          <input
            type="text"
            className="field"
            style={{ margin: 0, padding: '8px 10px', fontSize: '12px' }}
            placeholder={t('cart.addrLinePlaceholder')}
            value={addrLine}
            onChange={(e) => setAddrLine(e.target.value)}
            data-testid="new-addr-line"
          />
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="text"
              className="field"
              style={{ margin: 0, padding: '8px 10px', fontSize: '12px', flex: '1 1 110px' }}
              placeholder={t('cart.addrPincodePlaceholder')}
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              data-testid="new-addr-pincode"
            />
            {userLocation && (
              <button
                type="button"
                onClick={() => setAttachPin((v) => !v)}
                style={{
                  border: '1px solid #b9d0ad',
                  background: attachPin ? '#285e3c' : '#ffffff',
                  color: attachPin ? '#ffffff' : '#255537',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {t('cart.addrUsePinBtn')}
              </button>
            )}
          </div>
          {attachPin && userLocation && (
            <div style={{ fontSize: '10.5px', color: '#2b613f' }}>
              {t('cart.addrPinAttached', { lat: userLocation.lat.toFixed(4), lng: userLocation.lng.toFixed(4) })}
            </div>
          )}
          <button
            type="button"
            className="primary"
            disabled={saving || addrLine.trim().length < 5 || !/^[1-9][0-9]{5}$/.test(pincode.trim())}
            onClick={() => void handleSaveAddress()}
            data-testid="save-new-addr-btn"
            style={{ padding: '8px 14px', borderRadius: '8px', fontSize: '12px' }}
          >
            {t('cart.addrSaveBtn')}
          </button>
        </div>
      )}
    </div>
  );
}
