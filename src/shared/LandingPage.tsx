import { useAppContext } from '../app/AppContext';
import { Icon } from './Icon';

export function LandingPage() {
  const { go, setAuthMode, loginWithRole } = useAppContext();

  return (
    <div className="landing-page">
      <div className="landing-top-nav">
        <div className="landing-brand">
          <img src="/ook-mart-logo.svg" alt="Ook Mart" className="landing-brand-logo" />
          <span>Ook <strong>Mart</strong><i /></span>
        </div>
        <button className="landing-guest-link" onClick={() => go('Discover')}>
          Browse as Guest →
        </button>
      </div>

      <div className="landing-hero">
        <div className="landing-mascot-spotlight">
          <img src="/ook-mart-logo.svg" alt="Ook Mart Mascot" />
        </div>
        <div className="landing-kicker"><span /> YOUR NEIGHBOURHOOD, CONNECTED</div>
        <h1>A little more local.<br />A lot more <em>savings.</em></h1>
        <p>Fresh groceries, familiar shops, Smart Cart AI comparison, and real-time live GPS distance in Panipat.</p>
      </div>

      <div className="landing-perks-grid">
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="shop" size={18} /></div>
          <strong>Local Shops</strong>
          <span>Direct access to trusted stores around your corner</span>
        </div>
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="spark" size={18} /></div>
          <strong>Smart Cart AI</strong>
          <span>Compare complete basket totals across shops</span>
        </div>
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="ruler" size={18} /></div>
          <strong>Live Distance</strong>
          <span>Accurate road distance & delivery times in Panipat</span>
        </div>
        <div className="landing-perk-card">
          <div className="perk-icon-box"><Icon name="truck" size={18} /></div>
          <strong>Fast Delivery</strong>
          <span>Neighbourhood delivery right to your doorstep in 20-30m</span>
        </div>
      </div>

      <div className="landing-actions">
        <button className="btn-landing-login" onClick={() => { setAuthMode('login'); go('Auth'); }}>
          <Icon name="profile" size={18} />
          <span>Log In to Ook Mart</span>
          <Icon name="arrow" size={16} />
        </button>
        <button className="btn-landing-signup" onClick={() => { setAuthMode('signup'); go('Auth'); }}>
          <Icon name="plus" size={18} />
          <span>Create Account / Sign Up</span>
        </button>
        <button className="btn-landing-browse" onClick={() => go('Discover')}>
          <span>Explore Marketplace as Guest</span>
          <Icon name="arrow" size={14} />
        </button>
      </div>

      {import.meta.env.DEV && (
        <div className="landing-role-portal-box">
          <div className="role-portal-header">
            <strong>Log in directly by role:</strong>
            <small>1-tap demo sign in</small>
          </div>
          <div className="landing-role-chips">
            <button className="role-chip-btn" onClick={() => loginWithRole('customer')}>
              <span className="role-chip-icon">🛒</span>
              <span>Customer</span>
            </button>
            <button className="role-chip-btn" onClick={() => loginWithRole('shopkeeper')}>
              <span className="role-chip-icon">🏪</span>
              <span>Shopkeeper</span>
            </button>
            <button className="role-chip-btn" onClick={() => loginWithRole('driver')}>
              <span className="role-chip-icon">🛵</span>
              <span>Delivery Partner</span>
            </button>
            <button className="role-chip-btn" onClick={() => loginWithRole('wholesaler')}>
              <span className="role-chip-icon">📦</span>
              <span>Wholesaler</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
