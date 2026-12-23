import type { Knex } from 'knex';
import {
  mapFlag,
  mapNumber,
  mapOptionalString,
  mapString,
  pickCol,
} from '../../db/rowMapper.js';
import type { CanonicalRoleCode } from '../../repositories/interfaces.js';
import { getActiveTrackingTrail } from '../delivery/locationTrackingService.js';
import { readServiceAreaConfig } from '../shopService.js';

export interface RoleMapMarkerDto {
  id: string;
  kind: 'retail_shop' | 'wholesale_shop' | 'drop_point' | 'live_driver' | 'driver_summary';
  title: string;
  subtitle: string;
  lat: number | null;
  lng: number | null;
  stateLabel?: string;
}

export interface RoleMapPolylineDto {
  id: string;
  label: string;
  points: Array<{ lat: number; lng: number }>;
}

export interface RoleMapDataDto {
  role: CanonicalRoleCode;
  center: { lat: number; lng: number };
  markers: RoleMapMarkerDto[];
  polylines: RoleMapPolylineDto[];
  privacyNote: string;
}

export class RoleMapService {
  constructor(
    private readonly db: Knex,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  async getRoleMapData(params: {
    userId: string;
    activeRole: CanonicalRoleCode;
    lat?: number;
    lng?: number;
  }): Promise<RoleMapDataDto> {
    const areaCfg = readServiceAreaConfig(this.env);
    const center = {
      lat: typeof params.lat === 'number' && Number.isFinite(params.lat) ? params.lat : areaCfg.centerLat,
      lng: typeof params.lng === 'number' && Number.isFinite(params.lng) ? params.lng : areaCfg.centerLng,
    };

    const markers: RoleMapMarkerDto[] = [];
    const polylines: RoleMapPolylineDto[] = [];

    if (params.activeRole === 'customer') {
      const shops = await this.db('shop_store')
        .where({ store_kind: 'retail', verify_state: 'verified', app_state: 'approved', is_susp: 0 })
        .limit(40);
      for (const s of shops) {
        markers.push({
          id: mapString(pickCol(s, 'id'), 'id'),
          kind: 'retail_shop',
          title: mapString(pickCol(s, 'store_name'), 'store_name'),
          subtitle: mapOptionalString(pickCol(s, 'addr_line')) || 'Retail Store',
          lat: mapNumber(pickCol(s, 'lat_dec'), 'lat_dec'),
          lng: mapNumber(pickCol(s, 'lng_dec'), 'lng_dec'),
          stateLabel: mapFlag(pickCol(s, 'is_open')) ? 'Open' : 'Closed',
        });
      }
      const activeDelivs = await this.db('delivery_job as j')
        .join('bill_doc as b', 'j.bill_id', 'b.id')
        .join('shop_store as s', 'j.shop_id', 's.id')
        .select('j.id', 'j.deliv_state', 'j.drop_lat', 'j.drop_lng', 'j.drop_addr', 's.store_name')
        .where('b.cust_user_id', params.userId)
        .whereIn('j.deliv_state', ['assigned', 'picked_up']);
      for (const d of activeDelivs) {
        const jid = mapString(pickCol(d, 'id'), 'id');
        markers.push({
          id: `drop-${jid}`,
          kind: 'drop_point',
          title: `Your Delivery (${mapString(pickCol(d, 'store_name'), 'store_name')})`,
          subtitle: mapString(pickCol(d, 'drop_addr'), 'drop_addr'),
          lat: mapNumber(pickCol(d, 'drop_lat'), 'drop_lat'),
          lng: mapNumber(pickCol(d, 'drop_lng'), 'drop_lng'),
        });
        const live = await getActiveTrackingTrail(this.db, jid, mapString(pickCol(d, 'deliv_state'), 'deliv_state'));
        if (live) {
          markers.push({
            id: `drv-${jid}`,
            kind: 'live_driver',
            title: 'Active Rider',
            subtitle: `Last updated ${live.lastPingUtc}`,
            lat: live.latestLat,
            lng: live.latestLng,
          });
          if (live.trail.length >= 2) {
            polylines.push({
              id: `trail-${jid}`,
              label: 'Driver live trail',
              points: live.trail.map((pt) => ({ lat: pt.lat, lng: pt.lng })),
            });
          }
        }
      }
      return {
        role: 'customer',
        center,
        markers,
        polylines,
        privacyNote: 'Showing verified retail stores and your active delivery rider trail.',
      };
    }

    if (params.activeRole === 'shopkeeper') {
      const own = await this.db('shop_store').where({ owner_user_id: params.userId, store_kind: 'retail' }).first();
      if (own) {
        const ownId = mapString(pickCol(own, 'id'), 'id');
        const ownLat = mapNumber(pickCol(own, 'lat_dec'), 'lat_dec');
        const ownLng = mapNumber(pickCol(own, 'lng_dec'), 'lng_dec');
        markers.push({
          id: ownId,
          kind: 'retail_shop',
          title: `${mapString(pickCol(own, 'store_name'), 'store_name')} (Your Shop)`,
          subtitle: mapOptionalString(pickCol(own, 'addr_line')) || '',
          lat: ownLat,
          lng: ownLng,
        });
        const activeJobs = await this.db('delivery_job')
          .where({ shop_id: ownId })
          .whereIn('deliv_state', ['assigned', 'picked_up']);
        for (const j of activeJobs) {
          const jid = mapString(pickCol(j, 'id'), 'id');
          const dLat = mapNumber(pickCol(j, 'drop_lat'), 'drop_lat');
          const dLng = mapNumber(pickCol(j, 'drop_lng'), 'drop_lng');
          markers.push({
            id: `drop-${jid}`,
            kind: 'drop_point',
            title: 'Active Order Drop',
            subtitle: mapString(pickCol(j, 'drop_addr'), 'drop_addr'),
            lat: dLat,
            lng: dLng,
          });
          const live = await getActiveTrackingTrail(this.db, jid, mapString(pickCol(j, 'deliv_state'), 'deliv_state'));
          if (live) {
            markers.push({
              id: `drv-${jid}`,
              kind: 'live_driver',
              title: 'Assigned Driver',
              subtitle: `Active job ${jid.slice(0, 8)}`,
              lat: live.latestLat,
              lng: live.latestLng,
            });
          }
        }
        const wsShops = await this.db('shop_store')
          .where({ store_kind: 'wholesale', verify_state: 'verified', app_state: 'approved', is_susp: 0 })
          .limit(20);
        for (const ws of wsShops) {
          markers.push({
            id: mapString(pickCol(ws, 'id'), 'id'),
            kind: 'wholesale_shop',
            title: `${mapString(pickCol(ws, 'store_name'), 'store_name')} (Wholesaler)`,
            subtitle: mapOptionalString(pickCol(ws, 'addr_line')) || 'Wholesale Hub',
            lat: mapNumber(pickCol(ws, 'lat_dec'), 'lat_dec'),
            lng: mapNumber(pickCol(ws, 'lng_dec'), 'lng_dec'),
          });
        }
      }
      return {
        role: 'shopkeeper',
        center: markers[0]?.lat && markers[0]?.lng ? { lat: markers[0].lat, lng: markers[0].lng } : center,
        markers,
        polylines,
        privacyNote: 'Showing your store, active deliveries, and verified wholesale suppliers.',
      };
    }

    if (params.activeRole === 'driver') {
      const drv = await this.db('driver_profile').where({ user_id: params.userId }).first();
      if (drv) {
        const drvId = mapString(pickCol(drv, 'id'), 'id');
        const jobs = await this.db('delivery_job as j')
          .join('shop_store as s', 'j.shop_id', 's.id')
          .select('j.*', 's.store_name', 's.addr_line as shop_addr', 's.lat_dec as shop_lat', 's.lng_dec as shop_lng')
          .where({ 'j.driver_id': drvId })
          .whereIn('j.deliv_state', ['assigned', 'picked_up']);
        for (const j of jobs) {
          const jid = mapString(pickCol(j, 'id'), 'id');
          const sLat = mapNumber(pickCol(j, 'shop_lat'), 'shop_lat');
          const sLng = mapNumber(pickCol(j, 'shop_lng'), 'shop_lng');
          const dLat = mapNumber(pickCol(j, 'drop_lat'), 'drop_lat');
          const dLng = mapNumber(pickCol(j, 'drop_lng'), 'drop_lng');
          markers.push({
            id: `pick-${jid}`,
            kind: 'retail_shop',
            title: `Pickup: ${mapString(pickCol(j, 'store_name'), 'store_name')}`,
            subtitle: mapOptionalString(pickCol(j, 'shop_addr')) || '',
            lat: sLat,
            lng: sLng,
          });
          markers.push({
            id: `drop-${jid}`,
            kind: 'drop_point',
            title: 'Customer Drop',
            subtitle: mapString(pickCol(j, 'drop_addr'), 'drop_addr'),
            lat: dLat,
            lng: dLng,
          });
          polylines.push({
            id: `route-${jid}`,
            label: mapString(pickCol(j, 'store_name'), 'store_name'),
            points: [{ lat: sLat, lng: sLng }, { lat: dLat, lng: dLng }],
          });
        }
      }
      return { role: 'driver', center, markers, polylines, privacyNote: 'Showing pickup shops and customer drop points for active jobs.' };
    }

    if (params.activeRole === 'wholesaler') {
      const ws = await this.db('shop_store').where({ owner_user_id: params.userId, store_kind: 'wholesale' }).first();
      if (ws) {
        markers.push({
          id: mapString(pickCol(ws, 'id'), 'id'),
          kind: 'wholesale_shop',
          title: `${mapString(pickCol(ws, 'store_name'), 'store_name')} (Your Warehouse)`,
          subtitle: mapOptionalString(pickCol(ws, 'addr_line')) || '',
          lat: mapNumber(pickCol(ws, 'lat_dec'), 'lat_dec'),
          lng: mapNumber(pickCol(ws, 'lng_dec'), 'lng_dec'),
        });
      }
      return {
        role: 'wholesaler',
        center: markers[0]?.lat && markers[0]?.lng ? { lat: markers[0].lat, lng: markers[0].lng } : center,
        markers,
        polylines,
        privacyNote: 'Showing your verified B2B wholesale warehouse location.',
      };
    }

    // Admin role: shops + non-coordinate driver status directory summary (NEVER live driver coordinates)
    const allShops = await this.db('shop_store').select('id', 'store_name', 'store_kind', 'app_state', 'addr_line', 'lat_dec', 'lng_dec');
    for (const s of allShops) {
      markers.push({
        id: mapString(pickCol(s, 'id'), 'id'),
        kind: mapString(pickCol(s, 'store_kind'), 'store_kind') === 'wholesale' ? 'wholesale_shop' : 'retail_shop',
        title: mapString(pickCol(s, 'store_name'), 'store_name'),
        subtitle: mapOptionalString(pickCol(s, 'addr_line')) || '',
        lat: mapNumber(pickCol(s, 'lat_dec'), 'lat_dec'),
        lng: mapNumber(pickCol(s, 'lng_dec'), 'lng_dec'),
        stateLabel: mapOptionalString(pickCol(s, 'app_state')) || 'approved',
      });
    }
    const drivers = await this.db('driver_profile as d')
      .join('app_user as u', 'd.user_id', 'u.id')
      .select('d.id', 'd.veh_kind', 'd.is_online', 'd.app_state', 'u.full_name');
    for (const d of drivers) {
      markers.push({
        id: mapString(pickCol(d, 'id'), 'id'),
        kind: 'driver_summary',
        title: mapString(pickCol(d, 'full_name'), 'full_name'),
        subtitle: `${mapString(pickCol(d, 'veh_kind'), 'veh_kind')} · ${mapFlag(pickCol(d, 'is_online')) ? 'Online' : 'Offline'}`,
        lat: null,
        lng: null,
        stateLabel: mapOptionalString(pickCol(d, 'app_state')) || 'draft',
      });
    }
    return {
      role: 'admin',
      center,
      markers,
      polylines,
      privacyNote: 'Admin overview excludes all live driver GPS coordinates by privacy policy.',
    };
  }
}
