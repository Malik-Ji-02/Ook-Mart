import { useEffect, useState } from 'react';
import { adminReq, formatInr } from './adminApi';

interface AnalyticsDto {
  salesTodayPaise: number;
  sales7dPaise: number;
  sales30dPaise: number;
  billsTotal: number;
  newUsers30d: number;
  activeShops: number;
  driversOnline: number;
  pendingApplications: number;
  openComplaints: number;
  failedEnrichJobs: number;
  charts: {
    revenuePerDay: Array<{ day: string; revenuePaise: number }>;
    billsPerDay: Array<{ day: string; count: number }>;
    signupsPerDay: Array<{ day: string; count: number }>;
    topShops: Array<{ shopId: string; shopName: string; revenuePaise: number; bills: number }>;
  };
}

function MiniBarChart({ title, bars }: { title: string; bars: Array<{ label: string; value: number; fmt?: string }> }) {
  const maxVal = Math.max(1, ...bars.map((b) => b.value));
  return (
    <div className="adm-card">
      <small style={{ fontWeight: 600, marginBottom: '10px', color: '#143620' }}>{title}</small>
      <svg viewBox="0 0 280 96" style={{ width: '100%', height: '96px', display: 'block' }} role="img" aria-label={title}>
        {bars.map((b, idx) => {
          const w = Math.max(8, Math.floor(260 / Math.max(1, bars.length)) - 3);
          const x = idx * (w + 3) + 6;
          const h = Math.max(3, Math.round((b.value / maxVal) * 70));
          return (
            <g key={b.label}>
              <rect x={x} y={80 - h} width={w} height={h} rx="2" fill="#26603a" />
              <title>{`${b.label}: ${b.fmt ?? b.value}`}</title>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AdminOverviewSection() {
  const [data, setData] = useState<AnalyticsDto | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    adminReq<AnalyticsDto>('/api/admin/analytics').then(setData).catch((e) => setErr(e.message));
  }, []);

  if (err) return <div className="adm-card" role="alert">{err}</div>;
  if (!data) return <div className="adm-card">Loading platform overview…</div>;

  return (
    <div data-testid="admin-overview-section">
      <div className="adm-grid">
        <div className="adm-card"><small>Sales Today</small><strong>{formatInr(data.salesTodayPaise)}</strong></div>
        <div className="adm-card"><small>Sales (7d)</small><strong>{formatInr(data.sales7dPaise)}</strong></div>
        <div className="adm-card"><small>Sales (30d)</small><strong>{formatInr(data.sales30dPaise)}</strong></div>
        <div className="adm-card"><small>Total Bills</small><strong>{data.billsTotal}</strong></div>
        <div className="adm-card"><small>New Users (30d)</small><strong>{data.newUsers30d}</strong></div>
        <div className="adm-card"><small>Active Shops</small><strong>{data.activeShops}</strong></div>
        <div className="adm-card"><small>Drivers Online</small><strong>{data.driversOnline}</strong></div>
        <div className="adm-card"><small>Pending Applications</small><strong>{data.pendingApplications}</strong></div>
        <div className="adm-card"><small>Open Complaints</small><strong>{data.openComplaints}</strong></div>
        <div className="adm-card"><small>Failed Enrich Jobs</small><strong>{data.failedEnrichJobs}</strong></div>
      </div>

      <div className="adm-charts">
        <MiniBarChart
          title="Revenue Per Day (14d)"
          bars={data.charts.revenuePerDay.map((d) => ({ label: d.day, value: d.revenuePaise, fmt: formatInr(d.revenuePaise) }))}
        />
        <MiniBarChart
          title="Bills Per Day (14d)"
          bars={data.charts.billsPerDay.map((d) => ({ label: d.day, value: d.count }))}
        />
        <MiniBarChart
          title="User Signups Per Day (14d)"
          bars={data.charts.signupsPerDay.map((d) => ({ label: d.day, value: d.count }))}
        />
      </div>

      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr><th>Top Shops (30d)</th><th>Paid Bills</th><th>Revenue</th></tr>
          </thead>
          <tbody>
            {data.charts.topShops.length === 0 ? (
              <tr><td colSpan={3}>No paid bills in the last 30 days.</td></tr>
            ) : (
              data.charts.topShops.map((s) => (
                <tr key={s.shopId}>
                  <td><strong>{s.shopName}</strong></td>
                  <td>{s.bills}</td>
                  <td>{formatInr(s.revenuePaise)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
