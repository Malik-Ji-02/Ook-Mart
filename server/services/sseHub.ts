import type { Response } from 'express';
import type { CanonicalRoleCode } from '../repositories/interfaces.js';

export type SseEventType =
  | 'shop.status'
  | 'inventory.updated'
  | 'inv:updated'
  | 'tier.updated'
  | 'bill:submitted'
  | 'bill:updated'
  | 'bill:payment_pending'
  | 'bill:paid'
  | 'application.updated'
  | 'driver.status'
  | 'delivery:offer'
  | 'delivery:updated'
  | 'delivery:failed'
  | 'delivery:location'
  | 'wholesale:updated'
  | 'services.updated'
  | 'service_request.updated'
  | 'ticket.updated'
  | 'catalog.updated'
  | 'config.updated'
  | 'banner:changed';

export interface SseClient {
  id: string;
  userId: string;
  activeRole: CanonicalRoleCode;
  ownedShopIds: Set<string>;
  res: Response;
  heartbeatTimer: ReturnType<typeof setInterval>;
}

/**
 * In-process SSE hub broadcasting scoped real-time updates to connected clients.
 * For single-instance v1 deployments; replace with Redis Pub/Sub before multi-node scaleout.
 */
export class SseHub {
  private readonly clients = new Map<string, SseClient>();
  private nextId = 1;

  register(params: {
    userId: string;
    activeRole: CanonicalRoleCode;
    ownedShopIds: string[];
    res: Response;
  }): () => void {
    const id = `sse-${this.nextId++}`;
    const { res } = params;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const heartbeatTimer = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        cleanup();
      }
    }, 25_000);
    if (typeof heartbeatTimer.unref === 'function') {
      heartbeatTimer.unref();
    }

    const client: SseClient = {
      id,
      userId: params.userId,
      activeRole: params.activeRole,
      ownedShopIds: new Set(params.ownedShopIds),
      res,
      heartbeatTimer,
    };
    this.clients.set(id, client);

    const cleanup = () => {
      clearInterval(heartbeatTimer);
      this.clients.delete(id);
    };

    res.on('close', cleanup);
    return cleanup;
  }

  emitPublicRetail(event: SseEventType, payload: Record<string, unknown>): void {
    const line = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients.values()) {
      try {
        client.res.write(line);
      } catch {
        // ignore broken pipe; close handler cleans up
      }
    }
  }

  emitTierUpdated(params: {
    shopId: string;
    custUserId: string;
    payload: Record<string, unknown>;
  }): void {
    const line = `event: tier.updated\ndata: ${JSON.stringify(params.payload)}\n\n`;
    for (const client of this.clients.values()) {
      const isTargetCustomer = client.userId === params.custUserId;
      const isShopOwner = client.ownedShopIds.has(params.shopId);
      if (isTargetCustomer || isShopOwner || client.activeRole === 'admin') {
        try {
          client.res.write(line);
        } catch {
          // ignore broken pipe
        }
      }
    }
  }

  emitToShop(shopId: string, event: SseEventType, payload: Record<string, unknown>): void {
    const line = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients.values()) {
      if (client.ownedShopIds.has(shopId) || client.activeRole === 'admin') {
        try {
          client.res.write(line);
        } catch {
          // ignore broken pipe
        }
      }
    }
  }

  emitToUser(userId: string, event: SseEventType, payload: Record<string, unknown>): void {
    const line = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients.values()) {
      if (client.userId === userId) {
        try {
          client.res.write(line);
        } catch {
          // ignore broken pipe
        }
      }
    }
  }

  emitApplicationUpdated(userId: string, payload: Record<string, unknown>): void {
    const line = `event: application.updated\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of this.clients.values()) {
      if (client.userId === userId || client.activeRole === 'admin') {
        try {
          client.res.write(line);
        } catch {
          // ignore broken pipe
        }
      }
    }
  }

  emitDeliveryEvent(params: {
    event: 'delivery:offer' | 'delivery:updated' | 'delivery:failed' | 'delivery:location';
    shopId: string;
    custUserId?: string | null;
    driverUserIds?: string[];
    payload: Record<string, unknown>;
  }): void {
    const line = `event: ${params.event}\ndata: ${JSON.stringify(params.payload)}\n\n`;
    const drvSet = new Set(params.driverUserIds ?? []);
    for (const client of this.clients.values()) {
      const isShopOwner = client.ownedShopIds.has(params.shopId);
      const isCustomer = Boolean(params.custUserId && client.userId === params.custUserId);
      const isTargetDriver = drvSet.has(client.userId);
      if (isShopOwner || isCustomer || isTargetDriver) {
        try {
          client.res.write(line);
        } catch {
          // ignore broken pipe
        }
      }
    }
  }

  emitBillEvent(params: {
    event: 'bill:submitted' | 'bill:updated' | 'bill:payment_pending' | 'bill:paid';
    shopId: string;
    custUserId?: string | null;
    payload: Record<string, unknown>;
  }): void {
    const line = `event: ${params.event}\ndata: ${JSON.stringify(params.payload)}\n\n`;
    for (const client of this.clients.values()) {
      const isShopOwner = client.ownedShopIds.has(params.shopId);
      const isBillCustomer = Boolean(params.custUserId && client.userId === params.custUserId);
      if (isShopOwner || isBillCustomer || client.activeRole === 'admin') {
        try {
          client.res.write(line);
        } catch {
          // ignore broken pipe
        }
      }
    }
  }

  clientCount(): number {
    return this.clients.size;
  }

  closeUserConnections(userId: string): number {
    let closed = 0;
    for (const [id, client] of this.clients.entries()) {
      if (client.userId === userId) {
        clearInterval(client.heartbeatTimer);
        try {
          client.res.end();
        } catch {
          // ignore
        }
        this.clients.delete(id);
        closed += 1;
      }
    }
    return closed;
  }
}
