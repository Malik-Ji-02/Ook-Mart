import { useEffect, useState } from 'react';
import { useAppContext } from '../../../app/AppContext';
import { fetchDriverDispatchApi, setDriverOnlineApi, type DriverFeedDto } from '../../../data/deliveryApi';
import { AccountSecurityPanel } from '../../../shared/AccountSecurityPanel';
import { HelpComplaintsPanel } from '../../../shared/HelpComplaintsPanel';
import { Icon } from '../../../shared/Icon';
import { DriverProfileEditor } from '../components/DriverProfileEditor';
import { DriverWalletAndDocs } from '../components/DriverWalletAndDocs';

export function DriverProfilePage() {
  const {
    authName,
    deliveryOnline,
    setDeliveryOnline,
    go,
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
              {(feed?.profile.fullName || authName || 'Driver').split(' ').map((n) => n[0]).slice(0, 2).join('')}
            </span>
            <span className={`dp-status-badge ${deliveryOnline ? 'online' : 'offline'}`} />
          </div>
          <div className="dp-identity">
            <div className="dp-title-row">
              <h1>{feed?.profile.fullName || authName || 'Driver'}</h1>
              <span className="dp-verified-badge">
                <Icon name="shield" size={12} />
                {feed ? feed.profile.isSusp ? 'Suspended' : feed.profile.isApproved ? 'Approved' : 'Verification pending' : 'Loading profile'}
              </span>
            </div>
            <p className="dp-sub">
              <span>🛵 Delivery Partner</span>
              <span className="dp-sep">•</span>
              {feed?.profile.id && <span>ID: …{feed.profile.id.slice(-8)}</span>}
            </p>
            <div className="dp-hub-tag">
              <Icon name="pin" size={12} /> {feed?.profile.vehKind || 'Vehicle not set'} · {feed?.profile.vehRegNo || 'Registration not set'}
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
            <div className="dp-score-val">—</div>
          <div className="dp-score-lbl">Rating not tracked</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">—</div>
          <div className="dp-score-lbl">On-time rate not tracked</div>
        </div>
        <div className="dp-score-item">
          <div className="dp-score-val">{completedCount}</div>
          <div className="dp-score-lbl">Recent completed</div>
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
            <small>View your assigned pickup and drop-off points</small>
          </div>
          <Icon name="chevron" size={16} />
        </button>

        <button type="button" onClick={() => go('Earnings')}>
          <Icon name="wallet" size={17} />
          <div>
            <strong>Earnings & Payout Statements</strong>
            <small>View your live payout ledger</small>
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

      <DriverProfileEditor />
      <AccountSecurityPanel />
      <HelpComplaintsPanel notify={notify} />

      <p className="account-demo">Ook Mart Delivery Partner</p>
    </section>
  );
}
