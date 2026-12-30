import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import {
  cancelCustomerServiceRequestApi,
  createCustomerServiceRequestApi,
  listCustomerServiceRequestsApi,
  listPublicServiceCategoriesApi,
  listPublicServicesApi,
  type ServiceCategoryDto,
  type ServiceRequestDto,
  type ShopServiceDto,
} from '../../../data/servicesApi';
import { useI18n } from '../../../i18n/I18nContext';

export function CustomerServicesPage() {
  const { go, notify, isAuthenticated } = useAppContext();
  const { t, locale, formatPaise } = useI18n();
  const [categories, setCategories] = useState<ServiceCategoryDto[]>([]);
  const [params] = useSearchParams();
  const [selectedCatId, setSelectedCatId] = useState<string>(params.get('category') || '');
  useEffect(() => { setSelectedCatId(params.get('category') || ''); }, [params]);
  const [query, setQuery] = useState('');
  const [services, setServices] = useState<ShopServiceDto[]>([]);
  const [requests, setRequests] = useState<ServiceRequestDto[]>([]);
  const [bookingTarget, setBookingTarget] = useState<ShopServiceDto | null>(null);
  const [noteText, setNoteText] = useState('');
  const [prefSlot, setPrefSlot] = useState('Today 4 PM - 6 PM');
  const [addrLine, setAddrLine] = useState('');
  const [busy, setBusy] = useState(false);

  const loadData = async () => {
    const [cats, svcs] = await Promise.all([
      listPublicServiceCategoriesApi().catch(() => []),
      listPublicServicesApi({ catId: selectedCatId || undefined, q: query || undefined }).catch(() => []),
    ]);
    setCategories(cats);
    setServices(svcs);
    if (getAccessToken()) {
      listCustomerServiceRequestsApi().then(setRequests).catch(() => {});
    }
  };

  useEffect(() => {
    void loadData();
  }, [selectedCatId, query, isAuthenticated]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingTarget) return;
    setBusy(true);
    try {
      await createCustomerServiceRequestApi({
        shopId: bookingTarget.shopId,
        catId: bookingTarget.catId,
        serviceId: bookingTarget.id,
        noteText: noteText.trim() || null,
        prefSlot: prefSlot.trim() || null,
        addrLine: addrLine.trim() || null,
      });
      setBookingTarget(null);
      setNoteText('');
      await loadData();
      notify(t('services.requestSentToast'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('services.saveError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="customer-services-page" style={{ display: 'grid', gap: '14px' }}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{t('services.eyebrow')}</div>
          <h1>{t('services.custTitle')}</h1>
          <p>{t('services.custSubtitle')}</p>
        </div>
        <button type="button" className="outline" onClick={() => go('Discover')}>
          ← {t('common.backHome')}
        </button>
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('services.searchPlaceholder')}
        style={{ padding: '10px 12px', borderRadius: '10px', border: '1.5px solid #cdd9bf', background: '#fff' }}
      />

      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={!selectedCatId ? 'primary' : 'outline'}
          style={{ fontSize: '12px', padding: '6px 10px' }}
          onClick={() => setSelectedCatId('')}
        >
          {t('services.allCategories')} ({categories.length})
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            className={selectedCatId === c.id ? 'primary' : 'outline'}
            style={{ fontSize: '12px', padding: '6px 10px' }}
            onClick={() => setSelectedCatId(c.id)}
          >
            {locale === 'hi' ? c.nameHi : c.nameEn}
          </button>
        ))}
      </div>

      {services.length === 0 ? (
        <div style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '18px', fontSize: '13px', color: '#5c6e53' }}>
          {t('services.noServicesFound')}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {services.map((s) => (
            <article key={s.id} style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <strong style={{ fontSize: '14.5px', color: '#1a492c' }}>{s.title}</strong>
                <div style={{ fontSize: '12px', color: '#5c6e53' }}>
                  {s.shopName} · {locale === 'hi' ? s.catNameHi : s.catNameEn}
                </div>
                {s.descrText && <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#617257' }}>{s.descrText}</p>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <strong style={{ color: '#1a492c', fontSize: '14px' }}>
                  {s.pricePaise !== null ? `${formatPaise(s.pricePaise)} ${s.priceUnit || ''}` : t('services.quoteOnVisit')}
                </strong>
                <button type="button" className="primary" onClick={() => setBookingTarget(s)} data-testid={`request-service-btn-${s.id}`}>
                  {t('services.requestBtn')}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {bookingTarget && (
        <section style={{ background: '#f5f9f0', border: '2px solid #2f6d3f', borderRadius: '14px', padding: '16px' }} data-testid="service-request-form">
          <strong style={{ display: 'block', fontSize: '15px', color: '#1a492c', marginBottom: '8px' }}>
            {t('services.requestFormTitle', { title: bookingTarget.title })}
          </strong>
          <form onSubmit={(e) => void handleSubmitRequest(e)} style={{ display: 'grid', gap: '8px' }}>
            <input
              type="text"
              value={prefSlot}
              onChange={(e) => setPrefSlot(e.target.value)}
              placeholder={t('services.slotPlaceholder')}
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
            />
            <input
              type="text"
              value={addrLine}
              onChange={(e) => setAddrLine(e.target.value)}
              placeholder={t('services.addrPlaceholder')}
              required
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
            />
            <textarea
              rows={2}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder={t('services.notePlaceholder')}
              style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
            />
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="submit" className="primary" disabled={busy} data-testid="submit-service-request">
                {t('services.submitRequestBtn')}
              </button>
              <button type="button" className="outline" onClick={() => setBookingTarget(null)}>
                {t('services.cancelBtn')}
              </button>
            </div>
          </form>
        </section>
      )}

      {requests.length > 0 && (
        <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px' }}>
          <strong style={{ display: 'block', fontSize: '15px', color: '#1a492c', marginBottom: '10px' }}>
            {t('services.myRequestsTitle')} ({requests.length})
          </strong>
          <div style={{ display: 'grid', gap: '8px' }}>
            {requests.map((r) => (
              <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #eef3e8', paddingTop: '8px' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '13px' }}>{r.serviceTitle || (locale === 'hi' ? r.catNameHi : r.catNameEn)}</div>
                  <div style={{ fontSize: '11.5px', color: '#5c6e53' }}>{r.shopName} · {r.prefSlot || ''}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="status">{r.reqState}</span>
                  {r.reqState === 'requested' && (
                    <button
                      type="button"
                      className="outline"
                      disabled={busy}
                      onClick={() => void cancelCustomerServiceRequestApi(r.id).then(loadData)}
                    >
                      {t('services.cancelBtn')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
