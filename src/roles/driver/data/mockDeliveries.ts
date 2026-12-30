import type { DriverJobDto } from '../../../data/deliveryApi';

export interface DeliveryRouteItem {
  id: string;
  orderNumber: string;
  shopName: string;
  shopAddress: string;
  shopCoords: [number, number];
  shopPhone: string;
  customerName: string;
  customerAddress: string;
  customerCoords: [number, number];
  customerPhone: string;
  payout: number;
  paymentType: 'Prepaid';
  orderTotal: number;
  itemsSummary: string;
  distanceKm: number;
  etaMins: number;
  specialNote?: string;
  routeCoords: [number, number][];
  delivState: string;
}

function distanceKm(a: [number, number], b: [number, number]): number {
  const rad = (n: number) => (n * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function mapDriverJobsToRoutes(
  jobs: DriverJobDto[],
  riderCoords?: { lat: number; lng: number },
): DeliveryRouteItem[] {
  const origin: [number, number] | null = riderCoords ? [riderCoords.lat, riderCoords.lng] : null;
  return jobs
    .filter((job) => job.delivState === 'assigned' || job.delivState === 'picked_up')
    .map((job) => {
      const shopCoords: [number, number] = [job.shopLat, job.shopLng];
      const customerCoords: [number, number] = [job.dropLat, job.dropLng];
      const routeCoords = origin ? [origin, shopCoords, customerCoords] : [shopCoords, customerCoords];
      const distance = (origin ? distanceKm(origin, shopCoords) : 0) + distanceKm(shopCoords, customerCoords);
      const etaAt = job.etaUtc ? Date.parse(job.etaUtc) : Number.NaN;
      const etaMins = Number.isFinite(etaAt) ? Math.max(0, Math.ceil((etaAt - Date.now()) / 60_000)) : 0;
      return {
        id: job.id,
        orderNumber: job.billNo || `#${job.id.slice(0, 8)}`,
        shopName: job.storeName,
        shopAddress: job.shopAddr,
        shopCoords,
        shopPhone: '',
        customerName: 'Customer',
        customerAddress: job.dropAddr,
        customerCoords,
        customerPhone: '',
        payout: Math.round(job.feePaise / 100),
        paymentType: 'Prepaid' as const,
        orderTotal: Math.round(job.totalPaise / 100),
        itemsSummary: `Order ${job.billNo || job.id.slice(0, 8)}`,
        distanceKm: Math.round(distance * 10) / 10,
        etaMins,
        routeCoords,
        delivState: job.delivState,
      };
    });
}
