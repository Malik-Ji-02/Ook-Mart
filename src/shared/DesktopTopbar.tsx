import { useAppContext } from '../app/AppContext';
import { Icon } from './Icon';

// NOTE: hidden globally via src/mobile.css (`display: none !important`); see docs/DEAD_CODE.md
export function DesktopTopbar() {
  const { address, search, setSearch, setPage, setModal, count } = useAppContext();

  return (
    <header className="topbar">
      <button className="location" onClick={() => setModal('Delivery location')}>
        <span className="pin-circle">
          <Icon name="pin" />
        </span>
        <span>
          <small>YOUR NEIGHBOURHOOD</small>
          <strong>
            {address}
            <Icon name="down" size={13} />
          </strong>
        </span>
      </button>
      <div className="global-search">
        <Icon name="search" size={19} />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            if (e.target.value) setPage('Search');
          }}
          placeholder="Search products, brands or nearby shops"
        />
        <kbd>⌘ K</kbd>
      </div>
      <div className="top-actions">
        <button className="notification" aria-label="Notifications" onClick={() => setModal('Notifications')}>
          <Icon name="bell" />
          <i />
        </button>
        <span className="top-divider" />
        <button className="basket-button" onClick={() => setModal('Your basket')}>
          <Icon name="bag" size={18} />
          My basket<span>{count}</span>
        </button>
      </div>
    </header>
  );
}
