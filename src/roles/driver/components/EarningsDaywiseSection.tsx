import { DayEarnings } from '../data/mockEarnings';
import { EarningsIcon as Icon } from './EarningsIcon';

interface Props {
  pastDays: DayEarnings[];
  maxDayVal: number;
  expandedDayId: string | null;
  setExpandedDayId: (id: string | null) => void;
}

export function EarningsDaywiseSection({
  pastDays,
  maxDayVal,
  expandedDayId,
  setExpandedDayId,
}: Props) {
  return (
    <section className="earnings-daywise-section">
      <div className="section-title-wrap">
        <div>
          <span className="eyebrow">DAY BY DAY BREAKDOWN</span>
          <h2 className="section-heading-h2">Daywise Earnings History</h2>
          <p className="section-subtext">Past 7 days delivery payout logs and shift hours</p>
        </div>
        <span className="week-range-pill">Past 7 Days</span>
      </div>

      {/* Visual Weekly Bar Chart */}
      <div className="daywise-chart-card">
        <div className="chart-card-title">
          <span>Weekly Earnings Visualizer</span>
          <small>Tap a bar to inspect day</small>
        </div>
        <div className="bars-container">
          {pastDays
            .slice()
            .reverse()
            .map((d) => {
              const heightPct = Math.round((d.baseTotal / maxDayVal) * 100);
              const isSelected = expandedDayId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  className={`bar-column-btn ${isSelected ? 'selected' : ''} ${
                    d.isToday ? 'is-today' : ''
                  }`}
                  onClick={() => setExpandedDayId(d.id)}
                >
                  <span className="bar-amt-tag">₹{d.baseTotal}</span>
                  <div className="bar-tube-wrap">
                    <div
                      className="bar-tube-fill"
                      style={{ height: `${Math.max(18, heightPct)}%` }}
                    />
                  </div>
                  <span className="bar-day-label">
                    {d.isToday ? 'Today' : d.dayName.slice(0, 3)}
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {/* Detailed Daywise Cards List */}
      <div className="daywise-cards-list">
        {pastDays.map((day) => {
          const isExpanded = expandedDayId === day.id;
          return (
            <article
              key={day.id}
              className={`daywise-card ${day.isToday ? 'is-today-card' : ''} ${
                isExpanded ? 'is-expanded' : ''
              }`}
            >
              <div
                className="dw-card-header"
                onClick={() => setExpandedDayId(isExpanded ? null : day.id)}
                role="button"
                tabIndex={0}
              >
                <div className="dw-date-col">
                  <div className="dw-day-name">
                    <strong>{day.dayName}</strong>
                    {day.isToday && <span className="dw-today-badge">Active</span>}
                  </div>
                  <span className="dw-date-str">{day.dateStr}</span>
                </div>

                <div className="dw-amount-col">
                  <strong className="dw-total-amt">
                    ₹{day.baseTotal.toLocaleString('en-IN')}
                  </strong>
                  <span className="dw-trips-sub">
                    {day.tripsBase} trips · {day.hours}
                  </span>
                </div>

                <span className="dw-expand-toggle">
                  <Icon name={isExpanded ? 'chevronUp' : 'chevronDown'} size={16} />
                </span>
              </div>

              {/* Day Tags */}
              <div className="dw-tags-row">
                <span className="dw-chip">Base ₹{day.basePay}</span>
                <span className="dw-chip">Surge ₹{day.surge}</span>
                <span className="dw-chip tips">Tips ₹{day.tipsBase}</span>
                {day.bonus > 0 && <span className="dw-chip bonus">+₹{day.bonus} Bonus</span>}
                <span className={`dw-status-pill ${day.statusType}`}>
                  <Icon name={day.statusType === 'settled' ? 'check' : 'clock'} size={12} />
                  {day.status}
                </span>
              </div>

              {/* Expandable Trips Breakdown */}
              {isExpanded && (
                <div className="dw-trips-drawer">
                  <div className="dw-trips-head">
                    <span>Recent Orders Completed on this Shift:</span>
                    <small>{day.trips.length} sampled</small>
                  </div>
                  <div className="dw-trips-list">
                    {day.trips.map((trip) => (
                      <div key={trip.orderId} className="dw-trip-row">
                        <div className="dw-trip-left">
                          <span className="dw-trip-id">#{trip.orderId}</span>
                          <div>
                            <strong>{trip.shop}</strong>
                            <small>➔ {trip.area}</small>
                          </div>
                        </div>
                        <div className="dw-trip-right">
                          <strong className="dw-trip-fare">₹{trip.fare}</strong>
                          {trip.tip ? (
                            <small className="dw-trip-tip">+₹{trip.tip} tip</small>
                          ) : null}
                          <span className="dw-trip-time">{trip.time}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
