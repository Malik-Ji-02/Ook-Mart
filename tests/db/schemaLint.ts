import fs from 'fs';
import path from 'path';
import type { Knex } from 'knex';
import { ORACLE_SQL_RESERVED_WORDS } from '../../server/db/oracleReservedWords.js';

export interface SchemaLintResult {
  tablesChecked: number;
  violations: string[];
}

function checkIdentifier(kind: string, table: string, name: string, violations: string[]) {
  if (name.length > 30) {
    violations.push(`[>30c] ${kind} "${table}.${name}" is ${name.length} chars`);
  }
  if (ORACLE_SQL_RESERVED_WORDS.has(name.toUpperCase())) {
    violations.push(`[RESERVED] ${kind} "${table}.${name}" is an Oracle SQL reserved word`);
  }
}

export async function runSchemaLint(db: Knex): Promise<SchemaLintResult> {
  const violations: string[] = [];

  // 0. Static check: ensure migrations use columnHelpers only and never call raw Knex column types directly
  const migDir = path.resolve(process.cwd(), 'server/db/migrations');
  const migFiles = fs.readdirSync(migDir).filter((f) => f.endsWith('.ts'));
  const rawTypeCallRe = /\.\s*(string|integer|bigInteger|smallint|tinyint|decimal|float|double|text|timestamp|datetime|date|time|boolean|uuid|specificType)\s*\(/g;
  for (const file of migFiles) {
    const content = fs.readFileSync(path.join(migDir, file), 'utf8');
    let match: RegExpExecArray | null;
    while ((match = rawTypeCallRe.exec(content)) !== null) {
      violations.push(`[RAW_TYPE] Migration ${file} calls raw Knex column builder ".${match[1]}()" directly`);
    }
  }

  // 1. Inspect PostgreSQL catalog in schema 'public' (application tables exclude knex_migrations*)
  const tablesRes = await db.raw<{ rows: Array<{ table_name: string }> }>(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
      AND table_name NOT LIKE 'knex_migrations%'
    ORDER BY table_name
  `);
  const tables = tablesRes.rows.map((r) => r.table_name);

  if (tables.length === 0) {
    violations.push('[EMPTY] No application tables found in public schema');
    return { tablesChecked: 0, violations };
  }

  for (const table of tables) {
    checkIdentifier('table', table, table, violations);
  }

  // 2. Columns: <=30c, reserved word, money BIGINT, id CHAR(36), flag check, CHAR length check
  const colsRes = await db.raw<{
    rows: Array<{
      table_name: string;
      column_name: string;
      data_type: string;
      udt_name: string;
      character_maximum_length: number | null;
      is_nullable: string;
    }>;
  }>(`
    SELECT table_name, column_name, data_type, udt_name, character_maximum_length, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name NOT LIKE 'knex_migrations%'
    ORDER BY table_name, ordinal_position
  `);

  const constraintsRes = await db.raw<{
    rows: Array<{
      table_name: string;
      conname: string;
      contype: string;
      def: string;
      cols: string[];
    }>;
  }>(`
    SELECT
      rel.relname::text AS table_name,
      con.conname::text AS conname,
      con.contype::text AS contype,
      pg_get_constraintdef(con.oid) AS def,
      COALESCE(
        ARRAY(
          SELECT att.attname::text
          FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
          JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = k.attnum
          ORDER BY k.ord
        ),
        ARRAY[]::text[]
      ) AS cols
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname NOT LIKE 'knex_migrations%'
      AND con.contype <> 'n' -- exclude PostgreSQL 18 synthetic NOT NULL constraint names (<tbl>_<col>_not_null)
    ORDER BY rel.relname, con.conname
  `);

  const indexesRes = await db.raw<{
    rows: Array<{
      table_name: string;
      index_name: string;
      is_unique: boolean;
      cols: string[];
      col_types: string[];
      col_notnull: boolean[];
    }>;
  }>(`
    SELECT
      tbl.relname::text AS table_name,
      idx.relname::text AS index_name,
      ix.indisunique AS is_unique,
      ARRAY(
        SELECT att.attname::text
        FROM unnest(ix.indkey::int2[]) WITH ORDINALITY AS k(attnum, ord)
        JOIN pg_attribute att ON att.attrelid = tbl.oid AND att.attnum = k.attnum
        ORDER BY k.ord
      ) AS cols,
      ARRAY(
        SELECT typ.typname::text
        FROM unnest(ix.indkey::int2[]) WITH ORDINALITY AS k(attnum, ord)
        JOIN pg_attribute att ON att.attrelid = tbl.oid AND att.attnum = k.attnum
        JOIN pg_type typ ON typ.oid = att.atttypid
        ORDER BY k.ord
      ) AS col_types,
      ARRAY(
        SELECT att.attnotnull
        FROM unnest(ix.indkey::int2[]) WITH ORDINALITY AS k(attnum, ord)
        JOIN pg_attribute att ON att.attrelid = tbl.oid AND att.attnum = k.attnum
        ORDER BY k.ord
      ) AS col_notnull
    FROM pg_index ix
    JOIN pg_class idx ON idx.oid = ix.indexrelid
    JOIN pg_class tbl ON tbl.oid = ix.indrelid
    JOIN pg_namespace nsp ON nsp.oid = tbl.relnamespace
    WHERE nsp.nspname = 'public'
      AND tbl.relname NOT LIKE 'knex_migrations%'
    ORDER BY tbl.relname, idx.relname
  `);

  // Check constraints & indexes naming
  for (const c of constraintsRes.rows) {
    checkIdentifier('constraint', c.table_name, c.conname, violations);
  }
  for (const ix of indexesRes.rows) {
    checkIdentifier('index', ix.table_name, ix.index_name, violations);

    // TEXT / CLOB column must never appear in any index
    ix.col_types.forEach((typ, idx) => {
      if (typ === 'text') {
        violations.push(`[TEXT_INDEX] Index "${ix.index_name}" on "${ix.table_name}" indexes TEXT/CLOB column "${ix.cols[idx]}"`);
      }
    });

    // Composite unique index/constraint must NEVER include a nullable column
    if (ix.is_unique && ix.cols.length > 1) {
      ix.col_notnull.forEach((notNull, idx) => {
        if (!notNull) {
          violations.push(
            `[NULLABLE_COMPOSITE_UNIQUE] Unique index "${ix.index_name}" on "${ix.table_name}" includes nullable column "${ix.cols[idx]}"`,
          );
        }
      });
    }
  }

  // Column checks
  for (const col of colsRes.rows) {
    checkIdentifier('column', col.table_name, col.column_name, violations);

    // Money columns (*_paise) must be BIGINT
    if (col.column_name.endsWith('_paise') && col.data_type !== 'bigint') {
      violations.push(`[MONEY_TYPE] "${col.table_name}.${col.column_name}" is ${col.data_type}, expected bigint`);
    }

    // id columns must be CHAR(36)
    if (col.column_name === 'id' || col.column_name.endsWith('_id')) {
      if (col.data_type !== 'character' || col.character_maximum_length !== 36) {
        violations.push(
          `[UUID_TYPE] "${col.table_name}.${col.column_name}" is ${col.data_type}(${col.character_maximum_length}), expected character(36)`,
        );
      }
    }

    // Flag columns must be SMALLINT with CHECK (col IN (0, 1))
    const isFlagCol =
      col.column_name.startsWith('is_') ||
      col.column_name === 'hsn_conf' ||
      col.column_name === 'own_deliv_only' ||
      col.column_name === 'price_incl_tax' ||
      col.data_type === 'smallint';
    if (isFlagCol) {
      if (col.data_type !== 'smallint') {
        violations.push(`[FLAG_TYPE] "${col.table_name}.${col.column_name}" is ${col.data_type}, expected smallint`);
      }
      const hasZeroOneCheck = constraintsRes.rows.some(
        (c) =>
          c.table_name === col.table_name &&
          c.contype === 'c' &&
          c.def.includes(col.column_name) &&
          (c.def.includes('ARRAY[0, 1]') || /IN\s*\(\s*0\s*,\s*1\s*\)/i.test(c.def)),
      );
      if (!hasZeroOneCheck) {
        violations.push(`[FLAG_CHECK] Flag column "${col.table_name}.${col.column_name}" lacks CHECK (0/1) constraint`);
      }
    }

    // CHAR(N) columns must have an explicit exact-length CHECK constraint so wrong-length values are rejected
    if (col.data_type === 'character') {
      const len = col.character_maximum_length;
      const hasLenCheck = constraintsRes.rows.some(
        (c) =>
          c.table_name === col.table_name &&
          c.contype === 'c' &&
          c.def.includes(col.column_name) &&
          /length\s*\(.*\b(TRIM|btrim)\b/i.test(c.def) &&
          c.def.includes(String(len)),
      );
      if (!hasLenCheck) {
        violations.push(
          `[CHAR_LEN_CHECK] CHAR(${len}) column "${col.table_name}.${col.column_name}" lacks exact-length CHECK constraint`,
        );
      }
    }
  }

  // Foreign keys must each have a supporting index whose leading columns match FK columns
  const fkConstraints = constraintsRes.rows.filter((c) => c.contype === 'f');
  for (const fk of fkConstraints) {
    const tableIndexes = indexesRes.rows.filter((ix) => ix.table_name === fk.table_name);
    const hasSupportingIndex = tableIndexes.some(
      (ix) => fk.cols.length > 0 && fk.cols.every((fkCol, idx) => ix.cols[idx] === fkCol),
    );
    if (!hasSupportingIndex) {
      violations.push(
        `[FK_NO_INDEX] Foreign key "${fk.conname}" (${fk.cols.join(', ')}) on "${fk.table_name}" has no supporting index`,
      );
    }
  }

  return { tablesChecked: tables.length, violations };
}
