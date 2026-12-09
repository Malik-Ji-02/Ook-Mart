import { useEffect, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import { fetchDriverDispatchApi, setDriverOnlineApi, type DriverFeedDto } from '../../../data/deliveryApi';
import { Icon } from '../../../shared/Icon';
import { DriverWalletAndDocs } from '../components/DriverWalletAndDocs';

export function DriverProfilePage() {
  const {
    authName,
    deliveryOnline,
    setDeliveryOnline,
    go,
    setModal,
    logout,
    notify,
    isAuthenticated,
    realtimeTick,
  } = useAppContext();
  const [feed, setFeed] = useState<DriverFeedDto | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchDriverDispatchApi()
      .then((res) => {
        setFeed(res);
        setDeliveryOnline(res.profile.isOnline);
      })
      .catch(() => {});
  }, [isAuthenticated, realtimeTick, setDeliveryOnline]);

  const completedCount = feed?.activeJobs.filter((j) => j.delivState === 'delivered').length ?? 0;

  return (
    <section className="delivery-profile">
      {/* 1. Rider Header with Hero Avatar, Identity & Duty Toggle */}
      <div className="dp-hero-card">
        <div className="dp-hero-top">
          <div className="dp-avatar-wrap">
            <span className="dp-avatar">
              {authName ? authName.split(' ').map((n) => n[0]).slice(0, 2).join('') : 'VK'}
            </span>
            <span className={`dp-status-badge ${deliveryOnline ? 'online' : 'offline'}`} />
          </div>
          <div className="dp-identity">
            <div className="dp-title-row">
              <h1>{authName || 'Vikas Kumar'}</h1>
              <span className="dp-verified-badge"><Icon name="shield" size={12} /> Verified</span>
            </div>
            <p className="dp-sub">
              <span>🛵 Delivery Partner</span>
              <span className="dp-sep">•</span>
              <span>ID: #OOK-DEL-8821</span>
            </p>
            <div className="dp-hub-tag">
              <Icon name="pin" size={12} /> Model Town & Sector 11, Panipat
            </div>
          </div>
        </div>

        {/* Live Duty Switch */}
        <div className="dp-duty-toggle-box">
          <div className="dp-duty-info">
            <span className={`dp-duty-dot ${deliveryOnline ? 'active' : ''}`} />
            <div>
              <strong>{deliveryOnline ? 'Duty Active: Online' : 'Duty Inactive: Offline'}</strong>
              <small>
                {deliveryOnline ? 'Receiving doorstep pickup & drop requests' : 'You are currently on break / offline'}
              </small>
            </div>
          </div>
          <button
            type="button"
            className={`dp-duty-btn ${deliveryOnline ? 'online' : 'offline'}`}
            onClick={async () => {
              const next = !deliveryOnline;
              try {
                await setDriverOnlineApi(next);
                setDeliveryOnline(next);
                notify(next ? 'You are now Online & ready for deliveries!' : 'You went Offline.');
              } catch (err) {
                notify(err instanceof Error ? err.message : 'Unable to change online status.');
              }
            }}
          >
            {deliveryOnline ? 'GO OFFLINE' : 'GO ONLINE'}
          </button>
        </div>
      </div>

      {/* 2. Key Performance Scorecard */}
      <div className="dp-scorecard">
        <div className="dp-score-item">
          <div className="dp-score-val gold">
            <span>★</span> 4.92
          </div>
          <div className="dp-score-lbl">Rating (348)</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">98.4%</div>
          <div className="dp-score-lbl">On-Time Rate</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">{completedCount}</div>
          <div className="dp-score-lbl">Completed</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">{feed?.offers.length ?? 0}</div>
          <div className="dp-score-lbl">Open Offers</div>
        </div>
      </div>

      <DriverWalletAndDocs feed={feed} go={go} />

      {/* 7. Rider Actions & Support Menu */}
      <div className="dp-menu-card">
        <button type="button" onClick={() => go('Discover')}>
          <Icon name="truck" size={17} />
          <div>
            <strong>Active Deliveries & Dispatch Board</strong>
            <small>View pending pickup orders and navigation</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => go('Route')}>
          <Icon name="ruler" size={17} />
          <div>
            <strong>Live Delivery Route Map & Navigation</strong>
            <small>View interactive city delivery routes and live turn navigation</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => go('Earnings')}>
          <Icon name="wallet" size={17} />
          <div>
            <strong>Earnings & Payout Statements</strong>
            <small>Today's earnings, daywise history & monthly totals</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <a
          className="dp-menu-link"
          href="tel:+919812044521"
          onClick={() => notify('Calling Panipat Fleet Dispatcher hotline...')}
        >
          <Icon name="phone" size={17} />
          <div>
            <strong>Fleet Manager Emergency Hotline (SOS)</strong>
            <small>Direct phone support for order issues or accidents</small>
          </div>
          <span className="dp-sos-pill">SOS Call</span>
        </a>

        <button type="button" onClick={() => setModal('Switch account')}>
          <Icon name="profile" size={17} />
          <div>
            <strong>Switch Business Role / Account</strong>
            <small>Change between Customer, Shopkeeper, Delivery</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => go('Landing')}>
          <Icon name="home" size={17} />
          <div>
            <strong>Welcome & Login Portal</strong>
            <small>Return to front gateway</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button
          type="button"
          className="dp-logout-btn"
          onClick={() => {
            void logout('Logged out from Delivery Partner account.');
          }}
        >
          <Icon name="logout" size={17} />
          <div>
            <strong>Log out of Delivery Partner Account</strong>
            <small>End session and return to guest mode</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>
      </div>

      <p className="account-demo">Ook Mart Delivery Fleet Partner App · Panipat v2.4</p>
    </section>
  );
}
