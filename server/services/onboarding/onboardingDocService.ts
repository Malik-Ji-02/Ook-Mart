import type { Knex } from 'knex';
import { withTransaction } from '../../db/knex.js';
import {
  assertUuid36,
  mapNumber,
  mapOptionalString,
  mapOptionalUtcIso,
  mapString,
  newUuid,
  parseDbTimestampToUtcIso,
  pickCol,
} from '../../db/rowMapper.js';
import type { CanonicalRoleCode } from '../../repositories/interfaces.js';
import { AuthError } from '../otpService.js';
import { FileUploadError, type IFileStorage } from './fileStorage.js';
import { recordOnboardingAudit } from './onboardingStateMachine.js';
import { assertNoAadhaarData } from './validators.js';

export const SHOP_DOC_KINDS = ['gstin_cert', 'fssai_cert', 'pan_mask', 'bank_proof', 'shop_photo'] as const;
export const DRIVER_DOC_KINDS = ['dl', 'rc', 'insurance', 'puc', 'selfie', 'pan_mask', 'bank_proof'] as const;

export interface PrivateDocDto {
  id: string;
  scope: 'shop' | 'driver';
  targetId: string;
  docKind: string;
  maskedRef: string | null;
  mimeType: string;
  byteSize: number;
  expiresUtc: string | null;
  revState: string;
  rejectReason: string | null;
  uploadedUtc: string;
  downloadUrl: string;
}

export function mapShopDocDto(r: Record<string, unknown>): PrivateDocDto {
  const id = mapString(pickCol(r, 'id'), 'id');
  return {
    id,
    scope: 'shop',
    targetId: mapString(pickCol(r, 'shop_id'), 'shop_id'),
    docKind: mapString(pickCol(r, 'doc_kind'), 'doc_kind'),
    maskedRef: mapOptionalString(pickCol(r, 'masked_ref')),
    mimeType: mapString(pickCol(r, 'mime_type'), 'mime_type'),
    byteSize: mapNumber(pickCol(r, 'byte_size'), 'byte_size', { isInteger: true }),
    expiresUtc: mapOptionalUtcIso(pickCol(r, 'expires_utc')),
    revState: mapString(pickCol(r, 'rev_state'), 'rev_state'),
    rejectReason: mapOptionalString(pickCol(r, 'reject_reason')),
    uploadedUtc: parseDbTimestampToUtcIso(pickCol(r, 'uploaded_utc')),
    downloadUrl: `/api/docs/shop/${id}`,
  };
}

export function mapDriverDocDto(r: Record<string, unknown>): PrivateDocDto {
  const id = mapString(pickCol(r, 'id'), 'id');
  return {
    id,
    scope: 'driver',
    targetId: mapString(pickCol(r, 'driver_id'), 'driver_id'),
    docKind: mapString(pickCol(r, 'doc_kind'), 'doc_kind'),
    maskedRef: mapOptionalString(pickCol(r, 'masked_ref')),
    mimeType: mapOptionalString(pickCol(r, 'mime_type')) ?? 'image/png',
    byteSize: mapNumber(pickCol(r, 'byte_size') ?? 0, 'byte_size', { isInteger: true }),
    expiresUtc: mapOptionalUtcIso(pickCol(r, 'expires_utc')),
    revState: mapString(pickCol(r, 'verify_state'), 'verify_state'),
    rejectReason: mapOptionalString(pickCol(r, 'reject_reason')),
    uploadedUtc: parseDbTimestampToUtcIso(pickCol(r, 'uploaded_utc')),
    downloadUrl: `/api/docs/driver/${id}`,
  };
}

export class OnboardingDocService {
  constructor(
    private readonly db: Knex,
    private readonly storage: IFileStorage,
  ) {}

  async uploadDocument(params: {
    actorUserId: string;
    scope: 'shop' | 'driver';
    targetId: string;
    docKind: string;
    maskedRef?: string | null;
    expiresUtc?: string | null;
    fileBuffer: Buffer;
  }): Promise<PrivateDocDto> {
    const cleanUid = assertUuid36(params.actorUserId, 'actorUserId');
    const cleanTargetId = assertUuid36(params.targetId, 'targetId');
    const kind = params.docKind.trim();

    assertNoAadhaarData({ docKind: kind, maskedRef: params.maskedRef });

    if (params.scope === 'shop' && !(SHOP_DOC_KINDS as readonly string[]).includes(kind)) {
      throw new AuthError(400, 'INVALID_DOC_KIND', `Unsupported shop doc_kind "${kind}".`);
    }
    if (params.scope === 'driver' && !(DRIVER_DOC_KINDS as readonly string[]).includes(kind)) {
      throw new AuthError(400, 'INVALID_DOC_KIND', `Unsupported driver doc_kind "${kind}".`);
    }

    let parsedExp: Date | null = null;
    if (params.expiresUtc && params.expiresUtc.trim()) {
      const dt = new Date(params.expiresUtc.trim());
      if (Number.isNaN(dt.getTime())) {
        throw new AuthError(400, 'INVALID_EXPIRY_DATE', 'Document expiry must be a valid ISO date.');
      }
      parsedExp = dt;
    }

    if (params.scope === 'shop') {
      const shop = await this.db('shop_store').where({ id: cleanTargetId }).first();
      if (!shop || mapString(pickCol(shop, 'owner_user_id'), 'owner_user_id') !== cleanUid) {
        throw new AuthError(403, 'FORBIDDEN_DOC_OWNER', 'You do not own this shop application.');
      }
    } else {
      const drv = await this.db('driver_profile').where({ id: cleanTargetId }).first();
      if (!drv || mapString(pickCol(drv, 'user_id'), 'user_id') !== cleanUid) {
        throw new AuthError(403, 'FORBIDDEN_DOC_OWNER', 'You do not own this driver profile.');
      }
    }

    let stored;
    try {
      stored = await this.storage.putPrivate(params.fileBuffer);
    } catch (err) {
      if (err instanceof FileUploadError) {
        throw new AuthError(err.statusCode, err.code, err.message);
      }
      throw err;
    }

    const now = new Date();
    const maskedClean = params.maskedRef?.trim() ? params.maskedRef.trim().slice(0, 48) : null;

    return withTransaction(this.db, async (trx) => {
      if (params.scope === 'shop') {
        const existing = await trx('shop_doc')
          .where({ shop_id: cleanTargetId, doc_kind: kind })
          .first();
        const docId = existing ? mapString(pickCol(existing, 'id'), 'id') : newUuid();
        const fields = {
          shop_id: cleanTargetId,
          doc_kind: kind,
          masked_ref: maskedClean,
          obj_key: stored.objKey,
          mime_type: stored.mimeType,
          byte_size: stored.byteSize,
          sha256_hex: stored.sha256Hex,
          expires_utc: parsedExp,
          rev_state: 'pending',
          reject_reason: null,
          reviewer_id: null,
          reviewed_utc: null,
          uploaded_utc: now,
        };
        if (existing) {
          await trx('shop_doc').where({ id: docId }).update(fields);
        } else {
          await trx('shop_doc').insert({ id: docId, ...fields });
        }
        await recordOnboardingAudit(trx, {
          actorUserId: cleanUid,
          entityKind: 'shop_doc',
          entityId: docId,
          actionCode: 'doc.upload',
          payload: { docKind: kind, mimeType: stored.mimeType, byteSize: stored.byteSize },
        });
        const saved = await trx('shop_doc').where({ id: docId }).first();
        return mapShopDocDto(saved!);
      }

      const existing = await trx('driver_doc')
        .where({ driver_id: cleanTargetId, doc_kind: kind })
        .first();
      const docId = existing ? mapString(pickCol(existing, 'id'), 'id') : newUuid();
      const fields = {
        driver_id: cleanTargetId,
        doc_kind: kind,
        masked_ref: maskedClean,
        obj_key: stored.objKey,
        mime_type: stored.mimeType,
        byte_size: stored.byteSize,
        sha256_hex: stored.sha256Hex,
        expires_utc: parsedExp,
        verify_state: 'pending',
        reject_reason: null,
        reviewer_id: null,
        reviewed_utc: null,
        uploaded_utc: now,
      };
      if (existing) {
        await trx('driver_doc').where({ id: docId }).update(fields);
      } else {
        await trx('driver_doc').insert({ id: docId, ...fields });
      }
      await recordOnboardingAudit(trx, {
        actorUserId: cleanUid,
        entityKind: 'driver_doc',
        entityId: docId,
        actionCode: 'doc.upload',
        payload: { docKind: kind, mimeType: stored.mimeType, byteSize: stored.byteSize },
      });
      const saved = await trx('driver_doc').where({ id: docId }).first();
      return mapDriverDocDto(saved!);
    });
  }

  async readAuthorizedDocument(params: {
    scope: 'shop' | 'driver';
    docId: string;
    actorUserId: string;
    actorRole: CanonicalRoleCode;
  }): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    const cleanDocId = assertUuid36(params.docId, 'docId');
    const cleanUid = assertUuid36(params.actorUserId, 'actorUserId');

    let ownerUserId = '';
    let objKey = '';
    let mimeType = 'application/octet-stream';
    let docKind = 'doc';

    if (params.scope === 'shop') {
      const row = await this.db('shop_doc as d')
        .join('shop_store as s', 'd.shop_id', 's.id')
        .select('d.obj_key', 'd.mime_type', 'd.doc_kind', 's.owner_user_id')
        .where('d.id', cleanDocId)
        .first();
      if (!row) throw new AuthError(404, 'DOC_NOT_FOUND', 'Document not found.');
      ownerUserId = mapString(pickCol(row, 'owner_user_id'), 'owner_user_id');
      objKey = mapString(pickCol(row, 'obj_key'), 'obj_key');
      mimeType = mapString(pickCol(row, 'mime_type'), 'mime_type');
      docKind = mapString(pickCol(row, 'doc_kind'), 'doc_kind');
    } else {
      const row = await this.db('driver_doc as d')
        .join('driver_profile as p', 'd.driver_id', 'p.id')
        .select('d.obj_key', 'd.mime_type', 'd.doc_kind', 'p.user_id')
        .where('d.id', cleanDocId)
        .first();
      if (!row) throw new AuthError(404, 'DOC_NOT_FOUND', 'Document not found.');
      ownerUserId = mapString(pickCol(row, 'user_id'), 'user_id');
      objKey = mapString(pickCol(row, 'obj_key'), 'obj_key');
      mimeType = mapOptionalString(pickCol(row, 'mime_type')) ?? 'image/png';
      docKind = mapString(pickCol(row, 'doc_kind'), 'doc_kind');
    }

    if (params.actorRole !== 'admin' && ownerUserId !== cleanUid) {
      throw new AuthError(403, 'FORBIDDEN_DOC_ACCESS', 'Private documents are accessible only to the owner or an admin.');
    }

    const buffer = await this.storage.getPrivate(objKey);
    await this.db('audit_event').insert({
      id: newUuid(),
      actor_user_id: cleanUid,
      entity_kind: `${params.scope}_doc`,
      entity_id: cleanDocId,
      action_code: 'doc.download',
      payload_json: JSON.stringify({ scope: params.scope, actorRole: params.actorRole, docKind }),
      created_utc: new Date(),
    });

    const ext = mimeType === 'application/pdf' ? 'pdf' : mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png';
    return { buffer, mimeType, fileName: `${params.scope}-${docKind}-${cleanDocId.slice(0, 8)}.${ext}` };
  }
}
