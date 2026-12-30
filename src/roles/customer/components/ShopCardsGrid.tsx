import { useAppContext } from '../../../app/AppContext';
import { useI18n } from '../../../i18n/I18nContext';
import { Icon } from '../../../shared/Icon';
import { photo } from '../../../shared/media';

export function ShopCardsGrid({ limit }: { limit?: number }) {
  const { t } = useI18n();
  const { shops, search, page, saved, toggleSavedShop, shopFilter, delivery, setSelectedShop, go, setCalcShop, setModal } =
    useAppContext();

  const filtered = shops.filter(
    (s) =>
      (!search || s.name.toLowerCase().includes(search.toLowerCase())) &&
      (page !== 'Favourites' || saved.includes(s.id)) &&
      (delivery !== 'Delivery' || page === 'Favourites' || (s.isOpen !== false && s.isDelivNow !== false && s.isDeliverable !== false)) &&
      (shopFilter !== 'Free delivery' || s.fee === 'Free') &&
      (shopFilter !== 'Top rated' || Number(s.rating) >= 4.7) &&
      (shopFilter !== 'Open now' || s.isOpen !== false),
  );
  const displayed = limit ? filtered.slice(0, limit) : filtered;

  return (
    <div className="shop-grid">
      {displayed.length === 0 && (
        <p className="empty-state">{filtered.length === 0 ? 'No live shops match this view right now.' : 'No shops match your search.'}</p>
      )}
      {displayed.map((s) => (
        <article className="shop-card" key={s.id}>
          <div
            className="shop-image"
            onClick={() => {
              setSelectedShop(s);
              go('Shop');
            }}
          >
            <img src={photo(s.img)} alt={s.name} />
            <span className={'shop-badge ' + s.color}>{s.badge}</span>
            <button
              className={'save ' + (saved.includes(s.id) ? 'saved' : '')}
              aria-label={saved.includes(s.id) ? t('profileEdit.removeFavourite') : t('profileEdit.saveFavourite')}
              onClick={(e) => {
                e.stopPropagation();
                toggleSavedShop(s.id);
              }}
            >
              <Icon name="heart" size={17} />
            </button>
            <span className="open">
              {s.isOpen === false
                ? t('shopCard.closedBadge')
                : s.isDelivNow === false
                  ? t('shopCard.pickupOnlyBadge')
                  : delivery === 'Delivery' && s.isDeliverable === false
                    ? t('shopCard.outOfRangeBadge')
                    : t('shopCard.openBadge')}
            </span>
          </div>
          <div className="shop-body">
            <div className="shop-title">
              <h3
                onClick={() => {
                  setSelectedShop(s);
                  go('Shop');
                }}
              >
                {s.name}
              </h3>
              {s.rating != null && <span className="rating">★ {s.rating}</span>}
            </div>
            {s.landmark && (
              <div
                style={{
                  fontSize: '10px',
                  color: '#718362',
                  marginTop: '-2px',
                  marginBottom: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <Icon name="pin" size={11} />
                <span>
                  {s.landmark}{s.pincode ? ` (PIN ${s.pincode})` : ''}
                </span>
              </div>
            )}
            <div
              className="shop-distance-bar"
              onClick={(e) => {
                e.stopPropagation();
                setCalcShop(s);
                setModal('Distance Calculator');
              }}
            >
              <span className="distance-badge">
                <Icon name="pin" size={13} />
                <b>{s.distance != null ? t('common.kmAway', { km: s.distance }) : 'Distance unavailable'}</b>
              </span>
              <span className="calc-route-btn">{t('common.routeEta')} ➔</span>
            </div>
            <div className="delivery-details">
              <span>
                <Icon name="clock" size={14} />
                {t('common.min', { mins: s.time })}
              </span>
              <span>
                <Icon name="truck" size={15} />
                <b>{s.fee === 'Free' ? t('shopCard.freeDelivery') : t('shopCard.paidDelivery', { fee: s.fee })}</b>
              </span>
              <span>{t('shopCard.minOrder', { min: s.min })}</span>
            </div>
            <div className="offer">
              <Icon name="gift" size={15} />
              {s.offer}
            </div>
            <div className="shop-card-extra">
              <span>{[s.owner ? `${t('shopCard.ownerPrefix')} ${s.owner}` : '', s.timing].filter(Boolean).join(' · ')}</span>
              {s.phone && (
                <a href={`tel:${s.phone}`} className="shop-call-btn" onClick={(e) => e.stopPropagation()}>
                  <Icon name="phone" size={12} /> {t('common.call')}
                </a>
              )}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
