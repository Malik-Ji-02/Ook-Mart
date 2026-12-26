import { useCallback, useState, type FormEvent } from 'react';
import { adminLogin, adminReauth, setAdminToken } from './adminApi';
import { AdminOpsSections } from './AdminOpsSections';
import { AdminOverviewSection } from './AdminOverviewSection';
import { AdminDriversSection, AdminShopsSection, AdminUsersSection } from './AdminPeopleSections';

const SECTIONS = [
  ['overview', 'Overview'],
  ['users', 'Users'],
  ['shops', 'Shops & Wholesalers'],
  ['drivers', 'Drivers'],
  ['bills', 'Orders & Bills'],
  ['deliveries', 'Deliveries & Dispatch'],
  ['catalog', 'Catalog & Moderation'],
  ['wholesale', 'Wholesale'],
  ['tickets', 'Complaints / Support'],
  ['audit', 'Audit Logs'],
  ['enrichment', 'Enrichment Jobs'],
  ['settings', 'Platform Settings'],
] as const;

type SectionId = (typeof SECTIONS)[number][0];

export function AdminApp() {
  const [adminUser, setAdminUser] = useState<{ id: string; fullName: string; phoneE164: string } | null>(null);
  const [section, setSection] = useState<SectionId>('overview');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loginErr, setLoginErr] = useState('');
  const [toast, setToast] = useState('');
  const [reauthPrompt, setReauthPrompt] = useState<{
    label: string;
    fn: (reason: string) => Promise<void>;
  } | null>(null);
  const [reauthPw, setReauthPw] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [reauthErr, setReauthErr] = useState('');

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginErr('');
    try {
      const user = await adminLogin(phone, password);
      setAdminUser(user);
      setPassword('');
    } catch (err) {
      setLoginErr(err instanceof Error ? err.message : 'Login failed.');
    }
  };

  const runDestructive = useCallback((label: string, fn: (reason: string) => Promise<void>) => {
    setReauthPw('');
    setReasonInput('');
    setReauthErr('');
    setReauthPrompt({ label, fn });
  }, []);

  const confirmDestructive = async (e: FormEvent) => {
    e.preventDefault();
    if (!reauthPrompt) return;
    setReauthErr('');
    try {
      await adminReauth(reauthPw);
      await reauthPrompt.fn(reasonInput);
      setReauthPrompt(null);
      notify(`${reauthPrompt.label} completed.`);
    } catch (err) {
      setReauthErr(err instanceof Error ? err.message : 'Authorization failed.');
    }
  };

  if (!adminUser) {
    return (
      <div className="adm-login-wrap" data-testid="admin-login-page">
        <form className="adm-login-card" onSubmit={handleLogin}>
          <h1 style={{ margin: '0 0 6px', fontSize: '20px', color: '#143620' }}>Ook Mart Admin Console</h1>
          <p style={{ margin: '0 0 18px', fontSize: '12.5px', color: '#5c6e5e' }}>
            Restricted to authorized operators created via <code>npm run admin:create</code>.
          </p>
          <label style={{ display: 'block', marginBottom: '12px', fontSize: '12.5px' }}>
            Mobile Number
            <input
              className="adm-input"
              style={{ width: '100%', marginTop: '4px' }}
              id="admin-phone-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919000000001"
              required
            />
          </label>
          <label style={{ display: 'block', marginBottom: '14px', fontSize: '12.5px' }}>
            Password
            <input
              className="adm-input"
              style={{ width: '100%', marginTop: '4px' }}
              id="admin-password-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {loginErr && <p role="alert" style={{ color: '#b42318', fontSize: '12.5px' }}>{loginErr}</p>}
          <button type="submit" className="adm-btn" style={{ width: '100%' }} data-testid="admin-login-submit">
            Sign in to Admin Console
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="adm-shell" data-testid="admin-console-shell">
      <aside className="adm-sidebar">
        <div className="adm-brand">
          Ook Mart Admin
          <small>{adminUser.fullName}</small>
        </div>
        {SECTIONS.map(([id, label]) => (
          <button
            key={id}
            className={`adm-nav-btn ${section === id ? 'active' : ''}`}
            data-testid={`admin-nav-${id}`}
            onClick={() => setSection(id)}
          >
            {label}
          </button>
        ))}
        <button
          className="adm-nav-btn"
          style={{ marginTop: 'auto', color: '#fca5a5' }}
          onClick={() => {
            void fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
            setAdminToken(null);
            setAdminUser(null);
          }}
        >
          Log out
        </button>
      </aside>

      <main className="adm-main">
        <div className="adm-header">
          <h1>{SECTIONS.find(([id]) => id === section)?.[1]}</h1>
          {toast && <span className="adm-badge">{toast}</span>}
        </div>
        {section === 'overview' && <AdminOverviewSection />}
        {section === 'users' && <AdminUsersSection runDestructive={runDestructive} notify={notify} />}
        {section === 'shops' && <AdminShopsSection runDestructive={runDestructive} notify={notify} />}
        {section === 'drivers' && <AdminDriversSection runDestructive={runDestructive} notify={notify} />}
        {!['overview', 'users', 'shops', 'drivers'].includes(section) && (
          <AdminOpsSections section={section} runDestructive={runDestructive} notify={notify} />
        )}
      </main>

      {reauthPrompt && (
        <div className="adm-modal-bg" onClick={() => setReauthPrompt(null)}>
          <form className="adm-modal" onClick={(e) => e.stopPropagation()} onSubmit={confirmDestructive}>
            <h2 style={{ margin: '0 0 8px', fontSize: '17px' }}>Confirm: {reauthPrompt.label}</h2>
            <p style={{ fontSize: '12.5px', color: '#5c6e5e' }}>Enter a reason and re-enter your admin password.</p>
            <input
              className="adm-input"
              style={{ width: '100%', marginBottom: '10px' }}
              placeholder="Reason (3–240 chars)"
              value={reasonInput}
              onChange={(e) => setReasonInput(e.target.value)}
              required
              minLength={3}
            />
            <input
              className="adm-input"
              style={{ width: '100%', marginBottom: '10px' }}
              type="password"
              placeholder="Admin password"
              value={reauthPw}
              onChange={(e) => setReauthPw(e.target.value)}
              required
            />
            {reauthErr && <p role="alert" style={{ color: '#b42318', fontSize: '12px' }}>{reauthErr}</p>}
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button type="button" className="adm-btn outline" onClick={() => setReauthPrompt(null)}>Cancel</button>
              <button type="submit" className="adm-btn danger">Confirm</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
