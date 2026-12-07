import type { Knex } from 'knex';
import { assertUuid36, newUuid, toDbFlag, toDbString } from '../db/rowMapper.js';

export abstract class BaseRepo {
  protected readonly db: Knex;

  constructor(db: Knex) {
    this.db = db;
  }

  protected conn(trx?: Knex.Transaction): Knex | Knex.Transaction {
    return trx ?? this.db;
  }

  protected nowUtc(): Date {
    return new Date();
  }

  protected ensureUuid(val: string | undefined, fieldName = 'id'): string {
    return val ? assertUuid36(val, fieldName) : newUuid();
  }

  protected normStr(val: string | null | undefined): string | null {
    return toDbString(val);
  }

  protected normFlag(val: boolean | number | undefined, defaultVal: boolean): 0 | 1 {
    return toDbFlag(val ?? defaultVal);
  }
}
