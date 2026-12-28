import { useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  ButtonRow,
  Card,
  Checkbox,
  Chip,
  ConfirmDialog,
  DataTable,
  Drawer,
  EmptyState,
  ErrorState,
  FormGrid,
  FormSection,
  KpiCard,
  Modal,
  NumberField,
  OrderCard,
  PageHeader,
  ProductCard,
  QtyStepper,
  RadioCards,
  SegmentedControl,
  SelectField,
  SkeletonCard,
  StatGrid,
  Stepper,
  StickyActionBar,
  Switch,
  Tabs,
  TextArea,
  TextField,
} from './index';

export function UiGalleryPage() {
  const [text, setText] = useState('Basmati Rice');
  const [price, setPrice] = useState('120');
  const [unit, setUnit] = useState('kg');
  const [notes, setNotes] = useState('');
  const [agree, setAgree] = useState(true);
  const [visible, setVisible] = useState(true);
  const [mode, setMode] = useState<'delivery' | 'pickup'>('delivery');
  const [range, setRange] = useState<'today' | '7d' | '30d'>('7d');
  const [qty, setQty] = useState(2);
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="ui-page ui-stack" data-testid="ui-gallery-page">
      <PageHeader
        title="Ook Mart UI Gallery"
        subtitle="Design tokens, accessible form controls, overlays, cards & Hindi expansion preview"
        actions={<Avatar initials="OM" label="Ook Mart" />}
      />

      <StatGrid>
        <KpiCard label="Revenue" value="₹12,450" hint="+14% vs last week" />
        <KpiCard label="Orders" value={28} />
        <KpiCard label="Low Stock" value={3} />
        <KpiCard label="Active Buyers" value={9} />
      </StatGrid>

      <FormSection title="Buttons & Controls" description="Minimum 44px touch targets with 12px gaps">
        <ButtonRow align="start">
          <Button variant="primary">Save changes</Button>
          <Button variant="secondary">Cancel</Button>
          <Button variant="ghost">Details</Button>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>Delete</Button>
          <Button variant="primary" loading>Saving</Button>
        </ButtonRow>
        <Tabs
          value={range}
          onChange={setRange}
          items={[
            { value: 'today', label: 'Today' },
            { value: '7d', label: '7 days' },
            { value: '30d', label: '30 days' },
          ]}
        />
        <SegmentedControl
          value={range}
          onChange={setRange}
          options={[
            { value: 'today', label: 'Today' },
            { value: '7d', label: '7D' },
            { value: '30d', label: '30D' },
          ]}
        />
        <FormGrid cols={2}>
          <TextField label="Product name" value={text} onChange={(e) => setText(e.target.value)} required />
          <NumberField label="Selling price" prefix="₹" decimal value={price} onChange={(e) => setPrice(e.target.value)} />
          <SelectField
            label="Unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            options={[
              { value: 'kg', label: 'Kilogram (kg)' },
              { value: 'pack', label: 'Pack' },
            ]}
          />
          <QtyStepper value={qty} onChange={setQty} />
        </FormGrid>
        <TextArea label="Order notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional instructions" />
        <Checkbox label="Confirm GST rate" checked={agree} onChange={setAgree} />
        <Switch label="Visible in store" hint="Customers can browse this item" checked={visible} onChange={setVisible} />
        <RadioCards
          value={mode}
          onChange={setMode}
          options={[
            { value: 'delivery', title: 'Home delivery', subtitle: 'Delivered by rider' },
            { value: 'pickup', title: 'Store pickup', subtitle: 'Collect at counter' },
          ]}
        />
      </FormSection>

      <Card className="ui-stack-sm">
        <Stepper step={1} steps={['Items', 'Buyer', 'Payment']} />
        <ButtonRow align="start">
          <Chip active>All</Chip>
          <Chip>In stock</Chip>
          <Badge tone="success">Approved</Badge>
          <Badge tone="warning">Pending</Badge>
        </ButtonRow>
      </Card>

      <div className="ui-product-grid">
        <ProductCard title="Basmati Rice" subtitle="India Gate · 1 kg" priceText="₹120" mrpText="₹135" badge={<Badge tone="success">In stock</Badge>} />
        <SkeletonCard />
      </div>

      <OrderCard title="Bill #INV-204" subtitle="Ananya · 2 items" status={<Badge tone="info">Verified</Badge>} totalText="₹480" />
      <EmptyState title="No pending orders" message="New orders appear here automatically." />
      <ErrorState message="Could not load data." onRetry={() => {}} />

      <DataTable
        rowKey={(r) => r.id}
        rows={[
          { id: '1', name: 'Verma Kirana', state: 'Approved', total: '₹4,200' },
          { id: '2', name: 'Sharma Mart', state: 'Pending', total: '₹1,150' },
        ]}
        columns={[
          { key: 'name', header: 'Shop', render: (r) => r.name, sortValue: (r) => r.name },
          { key: 'state', header: 'Status', render: (r) => <Badge tone="success">{r.state}</Badge> },
          { key: 'total', header: 'Volume', render: (r) => r.total },
        ]}
      />

      <StickyActionBar left={<Button variant="secondary" onClick={() => setDrawerOpen(true)}>Open Drawer</Button>}>
        <Button variant="primary" onClick={() => setModalOpen(true)}>Open Modal</Button>
      </StickyActionBar>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Sample Modal" footer={<Button onClick={() => setModalOpen(false)}>Done</Button>}>
        <p className="ui-page-sub">Opaque surface, focus trap, Escape support, and safe bottom-sheet adaptation on mobile.</p>
      </Modal>
      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Sample Drawer">
        <p className="ui-page-sub">Right-side admin detail drawer.</p>
      </Drawer>
      <ConfirmDialog open={confirmOpen} title="Delete item?" message="This action cannot be undone." danger onConfirm={() => setConfirmOpen(false)} onCancel={() => setConfirmOpen(false)} />
    </div>
  );
}
