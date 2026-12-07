import { useAppContext } from '../app/AppContext';
import { Icon } from './Icon';

export function AuthPage() {
  const {
    go,
    authMode,
    setAuthMode,
    authRole,
    setAuthRole,
    authPhone,
    setAuthPhone,
    authPassword,
    setAuthPassword,
    authName,
    setAuthName,
    authShopName,
    setAuthShopName,
    authVehicle,
    setAuthVehicle,
    authGst,
    setAuthGst,
    loginWithRole,
    notify,
  } = useAppContext();

  // MOCK: replaced in WP-3 (OTP / password verification via backend API)
  return (
    <div className="auth-page">
      <div className="auth-top-bar">
        <button className="auth-back-btn" onClick={() => go('Landing')}>
          <Icon name="chevron" size={14} style={{ transform: 'rotate(180deg)' }} /> Back to Home
        </button>
        <div className="auth-brand-pill">
          <img src="/ook-mart-logo.svg" alt="Ook Mart" />
          <span>Ook <strong>Mart</strong></span>
        </div>
      </div>

      <div className="auth-card">
        <div className="auth-mode-switch">
          <button
            type="button"
            className={`auth-mode-tab ${authMode === 'login' ? 'active' : ''}`}
            onClick={() => setAuthMode('login')}
          >
            <Icon name="profile" size={15} /> Log In
          </button>
          <button
            type="button"
            className={`auth-mode-tab ${authMode === 'signup' ? 'active' : ''}`}
            onClick={() => setAuthMode('signup')}
          >
            <Icon name="plus" size={15} /> Sign Up
          </button>
        </div>

        <form className="auth-form" onSubmit={(e) => { e.preventDefault(); loginWithRole(authRole, authName); }}>
          <div className="auth-field">
            <label htmlFor="auth-role-select">
              <strong>Select Account Role</strong>
              <small>Choose the role you are {authMode === 'login' ? 'logging in' : 'signing up'} for</small>
            </label>
            <div className="auth-select-wrapper">
              <select
                id="auth-role-select"
                value={authRole}
                onChange={(e) => setAuthRole(e.target.value as any)}
                className="auth-role-dropdown"
              >
                <option value="customer">🛒 customer</option>
                <option value="shopkeeper">🏪 shopkeeper</option>
                <option value="delivery guy">🛵 delivery guy</option>
                <option value="wholesale shopkeeper">📦 wholesale shopkeeper</option>
              </select>
              <Icon name="down" size={16} />
            </div>
          </div>

          <div className="auth-role-info-card">
            <span className="role-info-emoji">
              {authRole === 'customer' ? '🛒' : authRole === 'shopkeeper' ? '🏪' : authRole === 'delivery guy' ? '🛵' : '📦'}
            </span>
            <div className="role-info-text">
              <strong>{authRole.toUpperCase()} ROLE</strong>
              <p>
                {authRole === 'customer' && 'Shop fresh daily essentials, compare prices with Smart Cart AI, and track live deliveries.'}
                {authRole === 'shopkeeper' && 'Manage your store inventory, accept customer orders, and set live delivery radius.'}
                {authRole === 'delivery guy' && 'Receive delivery pickup requests, view distance & navigation route to shops, and earn per drop.'}
                {authRole === 'wholesale shopkeeper' && 'Supply bulk inventory to retail stores, manage B2B trade orders, and issue GST invoices.'}
              </p>
            </div>
          </div>

          {authMode === 'signup' && (
            <div className="auth-field">
              <label><strong>Full Name</strong></label>
              <input
                className="auth-input"
                value={authName}
                onChange={(e) => setAuthName(e.target.value)}
                placeholder="e.g. Ananya Sharma"
                required
              />
            </div>
          )}

          {authMode === 'signup' && authRole === 'shopkeeper' && (
            <div className="auth-field">
              <label><strong>Store Name & Area</strong></label>
              <input
                className="auth-input"
                value={authShopName}
                onChange={(e) => setAuthShopName(e.target.value)}
                placeholder="e.g. Sharma General Store, Model Town"
                required
              />
            </div>
          )}

          {authMode === 'signup' && authRole === 'delivery guy' && (
            <div className="auth-field">
              <label><strong>Vehicle & License</strong></label>
              <input
                className="auth-input"
                value={authVehicle}
                onChange={(e) => setAuthVehicle(e.target.value)}
                placeholder="e.g. Motorcycle (Hero Splendor HR-06)"
                required
              />
            </div>
          )}

          {authMode === 'signup' && authRole === 'wholesale shopkeeper' && (
            <div className="auth-field">
              <label><strong>Wholesale Firm & GSTIN</strong></label>
              <input
                className="auth-input"
                value={authGst}
                onChange={(e) => setAuthGst(e.target.value)}
                placeholder="e.g. Bharat Wholesale (06AAAAA0000A1Z5)"
                required
              />
            </div>
          )}

          <div className="auth-field">
            <label><strong>Mobile Phone Number</strong></label>
            <div className="auth-input-wrapper">
              <span className="auth-input-prefix">+91</span>
              <input
                type="tel"
                className="auth-input with-prefix"
                value={authPhone}
                onChange={(e) => setAuthPhone(e.target.value)}
                placeholder="98123 45678"
                maxLength={10}
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label><strong>Password</strong></label>
            <input
              type="password"
              className="auth-input"
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />
          </div>

          <div className="auth-options-row">
            <label className="auth-remember-label">
              <input type="checkbox" defaultChecked /> Remember me
            </label>
            <button type="button" className="auth-forgot-link" onClick={() => notify('Password reset link sent via SMS')}>
              Forgot password?
            </button>
          </div>

          <button type="submit" className="auth-submit-btn">
            <span>{authMode === 'login' ? `Log In as ${authRole}` : `Create ${authRole} Account`}</span>
            <Icon name="arrow" size={16} />
          </button>
        </form>

        <div className="auth-divider">
          <span>OR 1-CLICK DEMO ACCESS</span>
        </div>

        <div className="auth-demo-grid">
          <button type="button" className="auth-demo-btn" onClick={() => loginWithRole('customer')}>
            <strong>🛒 Customer</strong>
            <small>Ananya Sharma</small>
          </button>
          <button type="button" className="auth-demo-btn" onClick={() => loginWithRole('shopkeeper')}>
            <strong>🏪 Shopkeeper</strong>
            <small>Sharma General Store</small>
          </button>
          <button type="button" className="auth-demo-btn" onClick={() => loginWithRole('delivery guy')}>
            <strong>🛵 Delivery Guy</strong>
            <small>Vikas Kumar</small>
          </button>
          <button type="button" className="auth-demo-btn" onClick={() => loginWithRole('wholesale shopkeeper')}>
            <strong>📦 Wholesale Shop</strong>
            <small>Bharat Wholesale</small>
          </button>
        </div>
      </div>
    </div>
  );
}
