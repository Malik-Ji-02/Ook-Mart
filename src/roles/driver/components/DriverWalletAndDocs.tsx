import { Icon } from '../../../shared/Icon';

interface Props {
  authName: string;
  authVehicle: string;
  completedDeliveries: string[];
  go: (page: string) => void;
  notify: (msg: string) => void;
}

export function DriverWalletAndDocs({
  authName,
  authVehicle,
  completedDeliveries,
  go,
  notify,
}: Props) {
  // MOCK: replaced in WP-8a / WP-8c (verified KYC docs, wallet & shift prefs from server)
  return (
    <>
      {/* 3. Earnings & Wallet Hub */}
      <div className="dp-section-card dp-wallet-card">
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="chart" size={17} />
            <span>Earnings & Payout Wallet</span>
          </div>
          <span className="dp-pill green">Instant UPI Ready</span>
        </div>

        <div className="dp-earnings-highlight">
          <div className="dp-earnings-main">
            <small>TODAY'S EARNINGS</small>
            <h2>₹{1240 + completedDeliveries.length * 45}</h2>
            <span className="dp-breakdown-sub">
              Base pay ₹980 + Distance bonus ₹170 + Tips ₹{90 + completedDeliveries.length * 45}
            </span>
          </div>
          <button
            type="button"
            className="dp-withdraw-btn"
            onClick={() =>
              notify(`🎉 Instant UPI Payout of ₹4,890 sent to ${authName || 'Vikas'}'s linked HDFC Bank account!`)
            }
          >
            Withdraw ₹4,890
          </button>
        </div>

        <div className="dp-wallet-grid">
          <div className="dp-wallet-tile">
            <small>Pending Weekly Payout</small>
            <strong>₹4,890</strong>
            <span>Auto-transfers every Tuesday</span>
          </div>
          <div className="dp-wallet-tile">
            <small>Floating Cash (COD)</small>
            <strong className="text-amber">₹450</strong>
            <span>Collected from Order #1045</span>
          </div>
        </div>

        <div className="dp-bank-row">
          <div className="dp-bank-info">
            <Icon name="check" size={14} />
            <span>Linked: <b>HDFC Bank (***4821)</b> · vikas.kumar@okhdfcbank</span>
          </div>
          <button
            type="button"
            className="dp-text-link"
            onClick={() => notify('Bank account details are verified by Ook Mart Fleet.')}
          >
            Edit UPI
          </button>
        </div>

        <div style={{ marginTop: '10px' }}>
          <button
            type="button"
            className="primary wide"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '10px 14px', borderRadius: '10px' }}
            onClick={() => go('Earnings')}
          >
            <Icon name="chart" size={16} />
            <span>View Daywise & Monthly Earnings ➜</span>
          </button>
        </div>
      </div>

      {/* 4. Vehicle & KYC Documentation */}
      <div className="dp-section-card">
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="bike" size={17} />
            <span>Vehicle & Driving Compliance</span>
          </div>
          <span className="dp-pill blue">100% Verified</span>
        </div>

        <div className="dp-doc-list">
          <div className="dp-doc-item">
            <div className="dp-doc-left">
              <span className="dp-doc-icon"><Icon name="bike" size={16} /></span>
              <div>
                <strong>{authVehicle || 'Hero Splendor Plus (HR-06-AB-1234)'}</strong>
                <small>Assigned delivery two-wheeler · White & Blue</small>
              </div>
            </div>
            <span className="dp-status-tag verified">Verified</span>
          </div>

          <div className="dp-doc-item">
            <div className="dp-doc-left">
              <span className="dp-doc-icon"><Icon name="shield" size={16} /></span>
              <div>
                <strong>Driving License: DL-HR06-2021004921</strong>
                <small>Valid till 28 Nov 2036 · Transport / Motorcycle</small>
              </div>
            </div>
            <span className="dp-status-tag verified">Active</span>
          </div>

          <div className="dp-doc-item">
            <div className="dp-doc-left">
              <span className="dp-doc-icon"><Icon name="check" size={16} /></span>
              <div>
                <strong>Commercial Insurance & Pollution (PUC)</strong>
                <small>National Insurance #NIC-9924-M · Valid till Nov 2027</small>
              </div>
            </div>
            <span className="dp-status-tag verified">Valid</span>
          </div>

          <div className="dp-doc-item">
            <div className="dp-doc-left">
              <span className="dp-doc-icon"><Icon name="profile" size={16} /></span>
              <div>
                <strong>Identity & Background Check</strong>
                <small>Aadhaar UIDAI linked · Police verification cleared</small>
              </div>
            </div>
            <span className="dp-status-tag verified">Passed</span>
          </div>
        </div>
      </div>

      {/* 5. Safety Gear & Fleet Kit */}
      <div className="dp-section-card">
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="shield" size={17} />
            <span>Safety Gear & Insurance Cover</span>
          </div>
          <span className="dp-pill green">Inspected</span>
        </div>

        <div className="dp-gear-grid">
          <div className="dp-gear-item">
            <span className="dp-gear-icon">🎒</span>
            <div className="dp-gear-info">
              <strong>Ook Thermal Box #TB-884</strong>
              <small>Food-grade insulation</small>
            </div>
            <span className="dp-gear-check">✓</span>
          </div>
          <div className="dp-gear-item">
            <span className="dp-gear-icon">🧥</span>
            <div className="dp-gear-info">
              <strong>Rain Poncho & Night Vest</strong>
              <small>High-vis neon reflective</small>
            </div>
            <span className="dp-gear-check">✓</span>
          </div>
          <div className="dp-gear-item">
            <span className="dp-gear-icon">🛡️</span>
            <div className="dp-gear-info">
              <strong>₹5 Lakh Accidental Cover</strong>
              <small>Bharti AXA Fleet Policy</small>
            </div>
            <span className="dp-gear-check">✓</span>
          </div>
          <div className="dp-gear-item">
            <span className="dp-gear-icon">📱</span>
            <div className="dp-gear-info">
              <strong>Handlebar Phone Mount</strong>
              <small>Bike handlebar safe mount</small>
            </div>
            <span className="dp-gear-check">✓</span>
          </div>
        </div>
      </div>

      {/* 6. Shift & Working Zone */}
      <div className="dp-section-card">
        <div className="dp-card-head">
          <div className="dp-card-title">
            <Icon name="clock" size={17} />
            <span>Shift & Zone Preferences</span>
          </div>
          <button
            type="button"
            className="dp-text-link"
            onClick={() => notify('Operating zone set to Model Town & Sector 11 Panipat.')}
          >
            Manage
          </button>
        </div>

        <div className="dp-pref-rows">
          <div className="dp-pref-row">
            <span>Operating Shift</span>
            <strong>Morning (07:30 AM – 03:30 PM)</strong>
          </div>
          <div className="dp-pref-row">
            <span>Assigned Sector</span>
            <strong>Model Town, Sector 11 & GT Road (Panipat)</strong>
          </div>
          <div className="dp-pref-row">
            <span>Max Delivery Radius</span>
            <strong>5.0 km operating radius</strong>
          </div>
          <div className="dp-pref-row">
            <span>GPS Navigation Mode</span>
            <strong>Google Maps (Two-Wheeler Route)</strong>
          </div>
        </div>
      </div>
    </>
  );
}
