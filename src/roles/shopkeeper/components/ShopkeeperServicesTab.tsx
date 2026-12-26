import { useEffect, useState } from 'react';
import { getAccessToken } from '../../../app/authClient';
import { useAppContext } from '../../../app/AppContext';
import {
  createShopServiceApi,
  getShopServicesProfileApi,
  listPublicServiceCategoriesApi,
  listShopServiceRequestsApi,
  transitionShopServiceRequestApi,
  updateShopServiceApi,
  updateShopServiceSettingsApi,
  type ServiceCategoryDto,
  type ServiceRequestDto,
  type ShopServiceDto,
} from '../../../data/servicesApi';
import { useI18n } from '../../../i18n/I18nContext';

export function ShopkeeperServicesTab() {
  const { notify, isAuthenticated, realtimeTick } = useAppContext();
  const { t, locale, formatPaise } = useI18n();
  const [categories, setCategories] = useState<ServiceCategoryDto[]>([]);
  const [sellsProducts, setSellsProducts] = useState(true);
  const [offersServices, setOffersServices] = useState(false);
  const [professionIds, setProfessionIds] = useState<string[]>([]);
  const [services, setServices] = useState<ShopServiceDto[]>([]);
  const [requests, setRequests] = useState<ServiceRequestDto[]>([]);
  const [catId, setCatId] = useState('');
  const [title, setTitle] = useState('');
  const [descr, setDescr] = useState('');
  const [priceRupees, setPriceRupees] = useState('');
  const [priceUnit, setPriceUnit] = useState('per visit');
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    const cats = await listPublicServiceCategoriesApi().catch(() => []);
    setCategories(cats);
    if (!catId && cats.length > 0) setCatId(cats[0].id);
    if (!getAccessToken()) return;
    try {
      const [prof, reqs] = await Promise.all([getShopServicesProfileApi(), listShopServiceRequestsApi()]);
      setSellsProducts(prof.sellsProducts);
      setOffersServices(prof.offersServices);
      setProfessionIds(prof.professionCatIds);
      setServices(prof.services);
      setRequests(reqs);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadAll();
  }, [isAuthenticated, realtimeTick]);

  const handleSaveSettings = async (next: { sellsProducts?: boolean; offersServices?: boolean; professionCatIds?: string[] }) => {
    setBusy(true);
    try {
      const updated = await updateShopServiceSettingsApi(next);
      setSellsProducts(updated.sellsProducts);
      setOffersServices(updated.offersServices);
      setProfessionIds(updated.professionCatIds);
      notify(t('services.settingsSaved'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('services.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleProfession = (cid: string) => {
    const next = professionIds.includes(cid)
      ? professionIds.filter((x) => x !== cid)
      : [...professionIds, cid];
    void handleSaveSettings({ professionCatIds: next });
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !catId) return;
    setBusy(true);
    try {
      const num = Number(priceRupees);
      const pricePaise = priceRupees.trim() && Number.isFinite(num) && num >= 0 ? Math.round(num * 100) : null;
      await createShopServiceApi({
        catId,
        title: title.trim(),
        descrText: descr.trim() || null,
        pricePaise,
        priceUnit: priceUnit.trim() || null,
      });
      setTitle('');
      setDescr('');
      setPriceRupees('');
      await loadAll();
      notify(t('services.serviceAdded'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('services.saveError'));
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionReq = async (id: string, toState: 'accepted' | 'completed' | 'cancelled') => {
    setBusy(true);
    try {
      await transitionShopServiceRequestApi(id, toState);
      await loadAll();
      notify(t('services.reqUpdated'));
    } catch (err) {
      notify(err instanceof Error ? err.message : t('services.saveError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="shopkeeper-services-tab" style={{ display: 'grid', gap: '14px' }}>
      <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px', display: 'grid', gap: '10px' }}>
        <strong style={{ fontSize: '15px', color: '#1a492c' }}>{t('services.shopConfigTitle')}</strong>
        <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
            <input
              type="checkbox"
              checked={sellsProducts}
              disabled={busy}
              onChange={(e) => void handleSaveSettings({ sellsProducts: e.target.checked })}
            />
            {t('services.sellsProductsLabel')}
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
            <input
              type="checkbox"
              checked={offersServices}
              disabled={busy}
              data-testid="toggle-offers-services"
              onChange={(e) => void handleSaveSettings({ offersServices: e.target.checked })}
            />
            {t('services.offersServicesLabel')}
          </label>
        </div>

        <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#394f37', marginTop: '4px' }}>
          {t('services.professionsTitle')}
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {categories.map((c) => {
            const active = professionIds.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                disabled={busy}
                className={active ? 'primary' : 'outline'}
                style={{ fontSize: '11.5px', padding: '5px 10px' }}
                onClick={() => handleToggleProfession(c.id)}
              >
                {locale === 'hi' ? c.nameHi : c.nameEn}
              </button>
            );
          })}
        </div>
      </section>

      <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px' }}>
        <strong style={{ display: 'block', fontSize: '15px', color: '#1a492c', marginBottom: '10px' }}>
          {t('services.addServiceTitle')}
        </strong>
        <form onSubmit={(e) => void handleAddService(e)} style={{ display: 'grid', gap: '8px' }}>
          <select value={catId} onChange={(e) => setCatId(e.target.value)} style={{ padding: '8px', borderRadius: '8px', border: '1px solid #cdd9bf' }}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{locale === 'hi' ? c.nameHi : c.nameEn}</option>
            ))}
          </select>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('services.titlePlaceholder')}
            required
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
          />
          <input
            type="text"
            value={descr}
            onChange={(e) => setDescr(e.target.value)}
            placeholder={t('services.descrPlaceholder')}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
          />
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="number"
              min={0}
              value={priceRupees}
              onChange={(e) => setPriceRupees(e.target.value)}
              placeholder={t('services.pricePlaceholder')}
              style={{ width: '140px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
            />
            <input
              type="text"
              value={priceUnit}
              onChange={(e) => setPriceUnit(e.target.value)}
              placeholder="per visit"
              style={{ width: '140px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cdd9bf' }}
            />
            <button type="submit" className="primary" disabled={busy}>
              {t('services.addServiceBtn')}
            </button>
          </div>
        </form>

        {services.length > 0 && (
          <div style={{ display: 'grid', gap: '8px', marginTop: '14px' }}>
            {services.map((s) => (
              <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #eef3e8', paddingTop: '8px' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '13px' }}>{s.title}</div>
                  <div style={{ fontSize: '11.5px', color: '#5c6e53' }}>
                    {locale === 'hi' ? s.catNameHi : s.catNameEn} · {s.pricePaise !== null ? `${formatPaise(s.pricePaise)} ${s.priceUnit || ''}` : t('services.quoteOnVisit')}
                  </div>
                </div>
                <button
                  type="button"
                  className="outline"
                  disabled={busy}
                  onClick={() => void updateShopServiceApi(s.id, { isActive: !s.isActive }).then(loadAll)}
                >
                  {s.isActive ? t('services.activeLabel') : t('services.pausedLabel')}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section style={{ background: '#fff', border: '1.5px solid #dce5cf', borderRadius: '14px', padding: '16px' }}>
        <strong style={{ display: 'block', fontSize: '15px', color: '#1a492c', marginBottom: '10px' }}>
          {t('services.incomingRequestsTitle')} ({requests.length})
        </strong>
        {requests.length === 0 ? (
          <p style={{ fontSize: '12.5px', color: '#5c6e53', margin: 0 }}>{t('services.noRequests')}</p>
        ) : (
          <div style={{ display: 'grid', gap: '10px' }}>
            {requests.map((r) => (
              <div key={r.id} style={{ border: '1px solid #e3ebd9', borderRadius: '10px', padding: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{r.serviceTitle || (locale === 'hi' ? r.catNameHi : r.catNameEn)}</strong>
                  <span className="status">{r.reqState}</span>
                </div>
                {r.noteText && <p style={{ margin: '4px 0', fontSize: '12.5px', color: '#394f37' }}>{r.noteText}</p>}
                <div style={{ fontSize: '11.5px', color: '#617257' }}>
                  {r.prefSlot ? `${r.prefSlot} · ` : ''}{r.addrLine || ''}{r.custPhone ? ` · ${r.custPhone}` : ''}
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                  {r.reqState === 'requested' && (
                    <button type="button" className="primary" disabled={busy} onClick={() => void handleTransitionReq(r.id, 'accepted')}>
                      {t('services.acceptBtn')}
                    </button>
                  )}
                  {r.reqState === 'accepted' && (
                    <button type="button" className="primary" disabled={busy} onClick={() => void handleTransitionReq(r.id, 'completed')}>
                      {t('services.completeBtn')}
                    </button>
                  )}
                  {(r.reqState === 'requested' || r.reqState === 'accepted') && (
                    <button type="button" className="outline" disabled={busy} onClick={() => void handleTransitionReq(r.id, 'cancelled')}>
                      {t('services.cancelBtn')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
