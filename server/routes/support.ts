import { Router } from 'express';
import type { Knex } from 'knex';
import {
  mapOptionalString,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
  toDbString,
} from '../db/rowMapper.js';
import {
  handleRouteError,
  type AuthenticatedRequest,
  type AuthMiddlewareSet,
} from '../middleware/auth.js';
import { AuthError } from '../services/otpService.js';

export function createSupportRouter(db: Knex, auth: AuthMiddlewareSet): Router {
  const router = Router();

  router.post('/support/tickets', auth.requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
      const detail = typeof body.detail === 'string' ? body.detail.trim() : '';
      const billId = typeof body.billId === 'string' && body.billId.trim().length === 36 ? body.billId.trim() : null;
      if (subject.length < 3 || subject.length > 140) {
        throw new AuthError(400, 'INVALID_SUBJECT', 'Subject must be 3 to 140 characters.');
      }
      const id = newUuid();
      const now = new Date();
      await db('support_ticket').insert({
        id,
        user_id: req.auth!.userId,
        role_code: req.auth!.activeRole,
        bill_id: billId,
        subject,
        detail: toDbString(detail ? detail.slice(0, 2000) : null),
        ticket_state: 'open',
        admin_note: null,
        resolved_by: null,
        created_utc: now,
        updated_utc: now,
      });
      res.status(201).json({
        success: true,
        data: {
          ticket: {
            id,
            roleCode: req.auth!.activeRole,
            billId,
            subject,
            detail: detail || null,
            ticketState: 'open',
            adminNote: null,
            createdUtc: now.toISOString(),
          },
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.get('/support/tickets/mine', auth.requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const rows = await db('support_ticket')
        .where({ user_id: req.auth!.userId })
        .orderBy('created_utc', 'desc')
        .limit(50);
      res.json({
        success: true,
        data: {
          tickets: rows.map((r) => ({
            id: mapString(pickCol(r, 'id'), 'id'),
            roleCode: mapString(pickCol(r, 'role_code'), 'role_code'),
            billId: mapOptionalString(pickCol(r, 'bill_id')),
            subject: mapString(pickCol(r, 'subject'), 'subject'),
            detail: mapOptionalString(pickCol(r, 'detail')),
            ticketState: mapString(pickCol(r, 'ticket_state'), 'ticket_state'),
            adminNote: mapOptionalString(pickCol(r, 'admin_note')),
            createdUtc: parseDbTimestampToUtcIso(pickCol(r, 'created_utc')),
          })),
        },
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  return router;
}
