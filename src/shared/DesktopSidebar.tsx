import { useAppContext } from '../app/AppContext';
import { Icon } from './Icon';
import { nav } from './media';

// NOTE: hidden globally via src/mobile.css (`display: none !important`); see docs/DEAD_CODE.md
export function DesktopSidebar() {
  const { page, role, authName, go, setModal } = useAppContext();

  return (
    <aside className="sidebar">
      <button className="brand" onClick={() => go('Discover')}>
        <span className="brand-mark">
          <img src="/ook-mart-logo.svg" alt="Ook Mart" className="brand-mascot-img" />
        </span>
        Ook <span>Mart</span>
        <i />
      </button>
      <div className="workspace-label">YOUR NEIGHBOURHOOD, CONNECTED</div>
      <button className="role-selector" onClick={() => setModal('Switch account')}>
        <span className="role-icon">
          <Icon name="bag" />
        </span>
        <span>
          <small>You’re shopping as</small>
          <strong>{role}</strong>
        </span>
        <Icon name="down" size={15} />
      </button>
      <div className="nav-label">EXPLORE</div>
      <nav>
        <button className={page === 'Landing' ? 'active' : ''} onClick={() => go('Landing')}>
          <Icon name="home" />
          <span>Welcome & Login</span>
        </button>
        {nav.map(([icon, label]) => (
          <button key={label} className={page === label ? 'active' : ''} onClick={() => go(label)}>
            {label === 'Smart Cart AI' ? (
              <img src="/ook-mart-logo.svg" alt="" className="sidebar-mascot-icon" />
            ) : (
              <Icon name={icon} />
            )}
            <span>{label}</span>
            {label === 'Smart Cart AI' && <b className="ai-tag">AI</b>}
            {label === 'Rewards & loyalty' && <i className="nav-dot" />}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="local-card">
          <span className="local-icon">
            <Icon name="shop" size={22} />
          </span>
          <h4>Small shops. Big impact.</h4>
          <p>Every local purchase helps your neighbourhood thrive.</p>
          <button onClick={() => setModal('The local difference')}>
            The local difference <Icon name="arrow" size={14} />
          </button>
        </div>
        <button className="help" onClick={() => setModal('Help & support')}>
          <Icon name="help" size={18} />
          Help & support
        </button>
        <button className="profile" onClick={() => setModal('Switch account')}>
          <span className="avatar">{(authName || 'AS').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}</span>
          <span>
            <strong>{authName || 'Ananya Sharma'}</strong>
            <small>Personal account</small>
          </span>
          <Icon name="down" size={15} />
        </button>
      </div>
    </aside>
  );
}
