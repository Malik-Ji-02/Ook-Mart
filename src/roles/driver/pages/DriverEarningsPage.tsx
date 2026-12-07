import { useState } from 'react';
import { EarningsDaywiseSection } from '../components/EarningsDaywiseSection';
import { EarningsIcon as Icon } from '../components/EarningsIcon';
import { EarningsMonthlySection } from '../components/EarningsMonthlySection';
import { buildPastDays } from '../data/mockEarnings';

interface DriverEarningsProps {
  riderName: string;
  completedDeliveries: string[];
  deliveryOnline: boolean;
  notify: (msg: string) => void;
  go: (page: string) => void;
}

export function DriverEarningsPage({
  riderName,
  completedDeliveries,
  deliveryOnline,
  notify,
  go,
}: DriverEarningsProps) {
  const [expandedDayId, setExpandedDayId] = useState<string | null>('day-0');
  const [withdrawing, setWithdrawing] = useState(false);
  const [customWithdrawDone, setCustomWithdrawDone] = useState(false);

  // Dynamic Session Additions
  const extraTrips = completedDeliveries.length;
  const extraMoney = extraTrips * 45;
  const extraTips = extraTrips * 15;

  // MOCK: replaced in WP-8c (today & monthly payout totals from server)
  const todayTotal = 1240 + extraMoney;
  const todayTrips = 14 + extraTrips;
  const todayBasePay = 840 + extraTrips * 30;
  const todaySurge = 210;
  const todayTips = 90 + extraTips;
  const todayBonus = 100;
  const todayTarget = 18;
  const todayTargetPct = Math.min(100, Math.round((todayTrips / todayTarget) * 100));

  const pastDays = buildPastDays(todayTotal, todayTrips, todayBasePay, todaySurge, todayTips, todayBonus);

  const monthBaseTotal = 34850;
  const monthTotal = monthBaseTotal + extraMoney;
  const monthTrips = 438 + extraTrips;
  const monthHours = '186.4 hrs';
  const monthTips = 2640 + extraTips;
  const monthSurgeAndBonus = 5820;
  const monthAlreadySettled = 30300;
  const availableToWithdraw = customWithdrawDone ? 0 : 4550 + extraMoney;

  function handleInstantWithdraw() {
    if (availableToWithdraw <= 0) {
      notify('All available earnings have already been transferred to your linked bank account.');
      return;
    }
    setWithdrawing(true);
    setTimeout(() => {
      setWithdrawing(false);
      setCustomWithdrawDone(true);
      notify(
        `🎉 Instant Payout of ₹${availableToWithdraw.toLocaleString('en-IN')} sent to ${riderName}'s linked HDFC Bank A/c (•••• 4092) via IMPS!`
      );
    }, 900);
  }

  function handleDownloadStatement() {
    notify('📄 Preparing October–November 2026 Earnings & TDS Statement PDF...');
    setTimeout(() => {
      notify('✅ Statement downloaded: OokMart_Partner_Earnings_OctNov2026.pdf');
    }, 1200);
  }

  const maxDayVal = Math.max(...pastDays.map((d) => d.baseTotal));

  return (
    <div className="delivery-earnings-page">
      {/* SECTION 1: DAILY EARNINGS AT THE TOP */}
      <section className="earnings-top-section">
        <div className="earnings-hero-card">
          <div className="eh-kicker-row">
            <span className="eh-badge">
              <Icon name="wallet" size={14} /> LIVE FLEET WALLET
            </span>
            <span className={`eh-online-pill ${deliveryOnline ? 'online' : 'offline'}`}>
              <span className="eh-dot" />
              {deliveryOnline ? 'Duty Online' : 'Duty Offline'}
            </span>
          </div>

          <div className="eh-amount-block">
            <span className="eh-label">TODAY'S TOTAL EARNINGS</span>
            <div className="eh-value-wrap">
              <span className="eh-currency">₹</span>
              <h1 className="eh-amount">{todayTotal.toLocaleString('en-IN')}</h1>
            </div>
            <p className="eh-subtext">
              Updated live from Panipat dispatch · {todayTrips} trips completed today
            </p>
          </div>

          <div className="eh-metrics-grid">
            <div className="eh-metric-tile">
              <div className="eh-tile-icon">
                <Icon name="truck" size={15} />
              </div>
              <div className="eh-tile-content">
                <strong>{todayTrips}</strong>
                <small>Completed Trips</small>
              </div>
            </div>
            <div className="eh-metric-tile">
              <div className="eh-tile-icon">
                <Icon name="clock" size={15} />
              </div>
              <div className="eh-tile-content">
                <strong>5h 45m</strong>
                <small>Online Hours</small>
              </div>
            </div>
            <div className="eh-metric-tile">
              <div className="eh-tile-icon">
                <Icon name="spark" size={15} />
              </div>
              <div className="eh-tile-content">
                <strong>₹{todayTips}</strong>
                <small>Direct Tips (100%)</small>
              </div>
            </div>
          </div>

          <div className="eh-breakdown-card">
            <div className="eh-breakdown-head">
              <span>Today's Earning Components</span>
              <span className="eh-breakdown-total">₹{todayTotal}</span>
            </div>
            <div className="eh-breakdown-rows">
              <div className="eh-breakdown-row">
                <span>Base Delivery Fare ({todayTrips} orders)</span>
                <strong>₹{todayBasePay}</strong>
              </div>
              <div className="eh-breakdown-row">
                <span>Distance Surge & Fuel Allowance</span>
                <strong>₹{todaySurge}</strong>
              </div>
              <div className="eh-breakdown-row">
                <span>Customer Doorstep Tips (100% to you)</span>
                <strong className="text-green">₹{todayTips}</strong>
              </div>
              <div className="eh-breakdown-row">
                <span>Lunch Peak Multiplier Bonus</span>
                <strong className="text-green">₹{todayBonus}</strong>
              </div>
            </div>
          </div>

          <div className="eh-target-box">
            <div className="eh-target-head">
              <div>
                <strong>Daily Target: 18 Deliveries</strong>
                <small>Unlock ₹200 evening peak incentive</small>
              </div>
              <span className="eh-target-pct">{todayTargetPct}%</span>
            </div>
            <div className="eh-progress-track">
              <div className="eh-progress-fill" style={{ width: `${todayTargetPct}%` }} />
            </div>
            <div className="eh-target-footer">
              <small>
                {todayTrips >= todayTarget
                  ? '🎉 Daily target achieved! ₹200 bonus credited.'
                  : `Just ${todayTarget - todayTrips} more delivery to unlock ₹200 bonus!`}
              </small>
            </div>
          </div>

          <div className="eh-actions-bar">
            <button
              type="button"
              className="eh-withdraw-btn"
              disabled={withdrawing || availableToWithdraw <= 0}
              onClick={handleInstantWithdraw}
            >
              <Icon name="bank" size={16} />
              <span>
                {withdrawing
                  ? 'Processing Transfer...'
                  : availableToWithdraw > 0
                  ? `Instant Withdraw ₹${availableToWithdraw.toLocaleString('en-IN')}`
                  : 'All Earnings Settled'}
              </span>
            </button>
            <button
              type="button"
              className="eh-route-btn"
              onClick={() => go('Route')}
            >
              <Icon name="truck" size={16} />
              <span>Live Route Map</span>
            </button>
          </div>
        </div>
      </section>

      <EarningsDaywiseSection
        pastDays={pastDays}
        maxDayVal={maxDayVal}
        expandedDayId={expandedDayId}
        setExpandedDayId={setExpandedDayId}
      />

      <EarningsMonthlySection
        monthTotal={monthTotal}
        monthTrips={monthTrips}
        monthHours={monthHours}
        monthTips={monthTips}
        monthSurgeAndBonus={monthSurgeAndBonus}
        monthAlreadySettled={monthAlreadySettled}
        availableToWithdraw={availableToWithdraw}
        withdrawing={withdrawing}
        onWithdraw={handleInstantWithdraw}
        onDownloadStatement={handleDownloadStatement}
        go={go}
      />
    </div>
  );
}
