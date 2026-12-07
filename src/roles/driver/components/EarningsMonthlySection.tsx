import { EarningsIcon as Icon } from './EarningsIcon';

interface Props {
  monthTotal: number;
  monthTrips: number;
  monthHours: string;
  monthTips: number;
  monthSurgeAndBonus: number;
  monthAlreadySettled: number;
  availableToWithdraw: number;
  withdrawing: boolean;
  onWithdraw: () => void;
  onDownloadStatement: () => void;
  go: (page: string) => void;
}

export function EarningsMonthlySection({
  monthTotal,
  monthTrips,
  monthHours,
  monthTips,
  monthSurgeAndBonus,
  monthAlreadySettled,
  availableToWithdraw,
  withdrawing,
  onWithdraw,
  onDownloadStatement,
  go,
}: Props) {
  return (
    <section className="earnings-monthly-section">
      <div className="section-title-wrap">
        <div>
          <span className="eyebrow">MONTHLY REVENUE & SETTLEMENT</span>
          <h2 className="section-heading-h2">Total Monthly Earnings</h2>
          <p className="section-subtext">Cumulative payout for October & November 2026</p>
        </div>
        <span className="month-badge">Month Total</span>
      </div>

      {/* Grand Monthly Overview Hero Card */}
      <div className="monthly-grand-card">
        <div className="mg-top-row">
          <span className="mg-kicker">MONTHLY ACCUMULATED EARNINGS</span>
          <span className="mg-tier-badge">
            <Icon name="spark" size={13} /> Platinum Fleet Rider (Top 5%)
          </span>
        </div>

        <div className="mg-amount-wrap">
          <span className="mg-symbol">₹</span>
          <span className="mg-amount">{monthTotal.toLocaleString('en-IN')}</span>
        </div>
        <p className="mg-sub">
          Total verified earnings from {monthTrips} completed deliveries across Panipat
        </p>

        {/* 4-Stat Monthly Grid */}
        <div className="mg-stats-grid">
          <div className="mg-stat-tile">
            <span className="mg-tile-lbl">Total Trips</span>
            <strong className="mg-tile-val">{monthTrips}</strong>
            <small className="mg-tile-sub">100% successful drops</small>
          </div>
          <div className="mg-stat-tile">
            <span className="mg-tile-lbl">Duty Logged</span>
            <strong className="mg-tile-val">{monthHours}</strong>
            <small className="mg-tile-sub">Avg 6.2 hrs/day</small>
          </div>
          <div className="mg-stat-tile">
            <span className="mg-tile-lbl">Customer Tips</span>
            <strong className="mg-tile-val text-green">
              ₹{monthTips.toLocaleString('en-IN')}
            </strong>
            <small className="mg-tile-sub">Zero platform cut</small>
          </div>
          <div className="mg-stat-tile">
            <span className="mg-tile-lbl">Surge & Bonus</span>
            <strong className="mg-tile-val text-blue">
              ₹{monthSurgeAndBonus.toLocaleString('en-IN')}
            </strong>
            <small className="mg-tile-sub">Weekly milestones</small>
          </div>
        </div>

        {/* Monthly Bank Settlement Details */}
        <div className="mg-settlement-card">
          <div className="mg-settlement-head">
            <div className="mg-bank-info">
              <div className="mg-bank-icon">
                <Icon name="bank" size={20} />
              </div>
              <div>
                <strong>HDFC Bank A/C •••• 4092</strong>
                <small>IFSC: HDFC0001248 · Model Town Branch, Panipat</small>
              </div>
            </div>
            <span className="mg-verified-tag">
              <Icon name="check" size={12} /> Verified UPI
            </span>
          </div>

          <div className="mg-payout-lines">
            <div className="mg-payout-row">
              <span>Total Month Gross Earnings</span>
              <strong>₹{monthTotal.toLocaleString('en-IN')}</strong>
            </div>
            <div className="mg-payout-row">
              <span>Already Transferred to Bank Account</span>
              <strong className="text-green">
                ₹{monthAlreadySettled.toLocaleString('en-IN')}
              </strong>
            </div>
            <div className="mg-payout-row">
              <span>TDS Deducted (Sec 194C @ 1%)</span>
              <span>₹{(monthTotal * 0.01).toFixed(2)}</span>
            </div>
            <div className="mg-payout-row highlight">
              <span>Current Unsettled / Available Balance</span>
              <strong className="text-highlight">
                ₹{availableToWithdraw.toLocaleString('en-IN')}
              </strong>
            </div>
          </div>

          <div className="mg-cycle-note">
            <Icon name="info" size={15} />
            <span>
              Standard auto-settlement cycle executes every Monday at 08:00 AM IST. You can also
              request instant withdrawals anytime.
            </span>
          </div>
        </div>

        {/* Monthly Actions */}
        <div className="mg-bottom-actions">
          <button
            type="button"
            className="mg-action-btn primary"
            disabled={withdrawing || availableToWithdraw <= 0}
            onClick={onWithdraw}
          >
            <Icon name="bank" size={16} />
            <span>
              {availableToWithdraw > 0
                ? `Withdraw Balance (₹${availableToWithdraw.toLocaleString('en-IN')})`
                : 'Balance Transferred'}
            </span>
          </button>

          <button
            type="button"
            className="mg-action-btn outline"
            onClick={onDownloadStatement}
          >
            <Icon name="download" size={16} />
            <span>Download Monthly Statement (PDF)</span>
          </button>
        </div>
      </div>

      {/* Back to Dispatch orders link */}
      <div className="earnings-footer-nav">
        <button
          type="button"
          className="ef-nav-btn"
          onClick={() => go('Discover')}
        >
          <Icon name="truck" size={16} />
          <span>Go to Active Dispatch Orders</span>
        </button>
        <button
          type="button"
          className="ef-nav-btn"
          onClick={() => go('Account')}
        >
          <Icon name="wallet" size={16} />
          <span>View Partner Profile & KYC</span>
        </button>
      </div>
    </section>
  );
}
