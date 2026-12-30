import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addHouseholdListItemApi,
  createHouseholdListApi,
  deleteHouseholdListItemApi,
  fetchCustomerPantryForecastApi,
  fetchHouseholdListsApi,
  toggleHouseholdListItemApi,
  updateHouseholdListApi,
  type CustomerPantryForecastDto,
  type HouseholdListDto,
} from '../../../data/intelligenceApi';
import { Button, ButtonRow, Modal, TextField } from '../../../ui';
import { useI18n } from '../../../i18n/I18nContext';

interface Props {
  onAddListToCart: (items: { name: string; qty: number }[]) => void;
  onCompareWithAi: (listItems: string[]) => void;
  notify: (msg: string) => void;
}

export default function HouseholdPlannerView({ onAddListToCart, onCompareWithAi, notify }: Props) {
  const { t, formatPaise } = useI18n();
  const [forecast, setForecast] = useState<CustomerPantryForecastDto | null>(null);
  const [lists, setLists] = useState<HouseholdListDto[]>([]);
  const [activeListId, setActiveListId] = useState<string>('');
  const [budgetRupeesInput, setBudgetRupeesInput] = useState<string>('');
  const [newItemText, setNewItemText] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [listTitle, setListTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [loading, setLoading] = useState<boolean>(true);

  const selectedRef = useRef(activeListId);
  selectedRef.current = activeListId;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const loadData = useCallback(async (preferredId?: string) => {
    setLoading(true);
    try {
      const [fc, ls] = await Promise.all([
        fetchCustomerPantryForecastApi(),
        fetchHouseholdListsApi(),
      ]);
      setForecast(fc);
      const loadedLists = ls.lists || [];
      setLists(loadedLists);
      if (loadedLists.length > 0) {
        const selected = loadedLists.find((l) => l.id === (preferredId || selectedRef.current)) || loadedLists[0];
        setActiveListId(selected.id);
        setBudgetRupeesInput(String(Math.round(selected.budgetPaise / 100)));
      }
    } catch (err) {
      notifyRef.current(err instanceof Error ? err.message : 'Could not load planner data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeList = lists.find((l) => l.id === activeListId) || lists[0] || null;
  const monthlySpentPaise = forecast?.monthlySpentPaise ?? 0;
  const monthlyBudgetPaise = activeList?.budgetPaise ?? 0;
  const budgetRemainingPaise = Math.max(0, monthlyBudgetPaise - monthlySpentPaise);
  const budgetPercent = monthlyBudgetPaise > 0
    ? Math.min(100, Math.round((monthlySpentPaise / monthlyBudgetPaise) * 100))
    : 0;

  async function handleSaveBudget() {
    if (!activeList) return;
    const rupees = Number(budgetRupeesInput);
    if (!Number.isFinite(rupees) || rupees < 100) { notify('Enter a budget of at least ₹100.'); return; }
    try {
      await updateHouseholdListApi(activeList.id, { budgetPaise: Math.round(rupees * 100) });
      notify('Monthly budget updated on server.');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update budget.');
    }
  }

  async function handleAddItem() {
    if (!activeList || !newItemText.trim()) return;
    try {
      await addHouseholdListItemApi(activeList.id, { itemLabel: newItemText.trim(), qty: 1 });
      setNewItemText('');
      await loadData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add item.');
    }
  }

  async function handleCreateList() {
    const title = listTitle.trim();
    if (title.length < 2 || title.length > 80) {
      setCreateError(t('planner.titleError')); return;
    }
    setCreating(true); setCreateError('');
    try {
      const res = await createHouseholdListApi(title);
      setActiveListId(res.list.id);
      setCreateOpen(false); setListTitle('');
      await loadData(res.list.id);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : t('planner.createError'));
    } finally { setCreating(false); }
  }

  return (
    <div className="household-planner-view" data-testid="household-planner-view">
      <div className="page-heading">
        <div>
          <span className="eyebrow">HOUSEHOLD ESSENTIALS &amp; BUDGET</span>
          <h1>{t('planner.title')}</h1>
          <p>{t('planner.sub')}</p>
        </div>
      </div>

      <div
        style={{
          background: '#ffffff',
          border: '1.5px solid #dce6cf',
          borderRadius: '14px',
          padding: '20px',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 700, letterSpacing: '0.8px' }}>
              MONTHLY PAID SPEND VS BUDGET
            </div>
            <div style={{ fontSize: '26px', fontWeight: 800, color: '#1a492b', marginTop: '4px' }}>
              {formatPaise(monthlySpentPaise)}{' '}
              <span style={{ fontSize: '14px', color: 'var(--text-muted)', fontWeight: 500 }}>{monthlyBudgetPaise > 0 ? '/ ' + formatPaise(monthlyBudgetPaise) : t('planner.noBudget')}</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <label style={{ fontSize: '11.5px', color: '#425b3f' }}>
              {t('planner.budgetLabel')}:
              <input
                type="number"
                min={100}
                disabled={!activeList}
                value={budgetRupeesInput}
                onChange={(e) => setBudgetRupeesInput(e.target.value)}
                style={{ width: '90px', marginLeft: '6px', padding: '4px 8px', borderRadius: '6px', border: '1px solid #c5d1ba' }}
              />
            </label>
            <button type="button" className="outline" disabled={!activeList} style={{ fontSize: '11.5px', padding: '5px 10px' }} onClick={() => { void handleSaveBudget(); }}>
              {t('planner.saveBudgetBtn')}
            </button>
          </div>
        </div>

        <div style={{ width: '100%', height: '9px', background: '#eef2e6', borderRadius: '10px', overflow: 'hidden', marginBottom: '8px' }}>
          <div style={{ width: `${budgetPercent}%`, height: '100%', background: budgetPercent > 85 ? '#c6503b' : '#407c3c' }} />
        </div>
        <div style={{ fontSize: '11.5px', color: '#5b6f55' }}>
          {monthlyBudgetPaise > 0 ? formatPaise(budgetRemainingPaise) + ' ' + t('planner.remaining') : t('planner.noBudgetHint')}
        </div>
      </div>

      {/* Pantry Replenishment Cycles */}
      <div style={{ background: '#ffffff', border: '1.5px solid #dce6cf', borderRadius: '14px', padding: '18px', marginBottom: '20px' }}>
        <h3 style={{ margin: '0 0 8px', fontSize: '15px', color: '#174026' }}>Pantry Replenishment Cycles</h3>
        {loading ? (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Loading pantry history…</div>
        ) : !forecast?.hasEnoughData && (forecast?.items.length ?? 0) === 0 ? (
          <div data-testid="pantry-thin-data" style={{ fontSize: '12.5px', color: '#5b6f54', background: '#f7faf3', padding: '10px 12px', borderRadius: '8px' }}>
            {t('planner.thinData')}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {forecast!.items.map((item) => (
              <div
                key={item.catItemId}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', borderBottom: '1px solid #eef2e7', paddingBottom: '8px' }}
              >
                <div>
                  <strong style={{ fontSize: '13px', color: '#174026' }}>{item.itemName}</strong>{' '}
                  <small style={{ color: 'var(--text-muted)' }}>({item.packLabel})</small>
                  <div style={{ fontSize: '11px', color: item.status === 'reorder_soon' ? '#9e3b24' : '#586e51' }}>
                    {item.avgCycleDays !== null
                      ? `Avg cycle ${item.avgCycleDays}d · ${item.daysRemaining ?? 0}d left · ${item.bestShopName || 'Nearby shop'}`
                      : `Purchased ${item.purchaseCount}× · Not enough data for cycle`}
                  </div>
                </div>
                <button
                  type="button"
                  className="outline"
                  style={{ fontSize: '11px', padding: '4px 10px' }}
                  onClick={() => {
                    onAddListToCart([{ name: item.itemName, qty: 1 }]);
                    notify(`Added ${item.itemName} for quick restock.`);
                  }}
                >
                  Re-order
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Server-Backed Household Lists */}
      <div style={{ background: '#ffffff', border: '1.5px solid #dce6cf', borderRadius: '14px', padding: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {lists.map((l) => (
              <button
                key={l.id}
                type="button"
                className={activeList?.id === l.id ? 'primary' : 'outline'}
                style={{ fontSize: '12px', padding: '5px 12px' }}
                onClick={() => {
                  setActiveListId(l.id);
                  setBudgetRupeesInput(String(Math.round(l.budgetPaise / 100)));
                }}
              >
                {l.title} ({l.items.length})
              </button>
            ))}
            <button type="button" className="outline" style={{ fontSize: '12px', padding: '5px 10px' }} onClick={() => { setCreateError(''); setCreateOpen(true); }}>
              + List
            </button>
          </div>
          {activeList && activeList.items.length > 0 && (
            <button
              type="button"
              className="primary"
              style={{ fontSize: '12px', padding: '6px 12px' }}
              onClick={() => onCompareWithAi(activeList.items.map((it) => it.itemLabel))}
            >
              Optimize via Smart Cart
            </button>
          )}
        </div>

        {!activeList && <p>{t('planner.createFirst')}</p>}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
          <input
            type="text"
            data-testid="planner-add-item-input"
            value={newItemText}
            onChange={(e) => setNewItemText(e.target.value)}
            placeholder={t('planner.addListItemPlaceholder')}
            style={{ flex: 1, padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5c0', fontSize: '12.5px' }}
          />
          <button type="button" disabled={!activeList} data-testid="planner-add-item-btn" className="primary" onClick={() => { void handleAddItem(); }}>
            {t('planner.addItemBtn')}
          </button>
        </div>

        {activeList && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {activeList.items.map((item) => (
              <div
                key={item.id}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', background: '#f8faf4', borderRadius: '8px' }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer', textDecoration: item.isChecked ? 'line-through' : 'none', color: item.isChecked ? '#83917c' : '#174026' }}>
                  <input
                    type="checkbox"
                    checked={item.isChecked}
                    onChange={(e) => {
                      void toggleHouseholdListItemApi(item.id, e.target.checked).then(() => loadData());
                    }}
                  />
                  <span>
                    {item.itemLabel} {item.sizeLabel ? `(${item.sizeLabel})` : ''} × {item.qty}
                  </span>
                </label>
                <button
                  type="button"
                  className="outline"
                  style={{ fontSize: '10.5px', padding: '2px 8px' }}
                  onClick={() => {
                    void deleteHouseholdListItemApi(item.id).then(() => loadData());
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      {createOpen && <Modal title={t('planner.newList')} onClose={() => setCreateOpen(false)}
        footer={<ButtonRow><Button variant="secondary" onClick={() => setCreateOpen(false)}>{t('planner.cancel')}</Button>
          <Button loading={creating} onClick={() => { void handleCreateList(); }}>{t('planner.create')}</Button></ButtonRow>}>
        <TextField label={t('planner.listName')} value={listTitle} maxLength={80} error={createError}
          onChange={e => { setListTitle(e.target.value); setCreateError(''); }} />
      </Modal>}
    </div>
  );
}
