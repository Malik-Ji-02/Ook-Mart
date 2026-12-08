import type { Knex } from 'knex';

function assertIdentifierLimit(name: string, label: string): string {
  if (name.length > 30) {
    throw new Error(`${label} identifier "${name}" exceeds 30 characters (${name.length}).`);
  }
  return name;
}

export interface ColOpts {
  nullable?: boolean;
}

/** 36-character UUID identifier (CHAR(36)) with exact-length CHECK constraint. */
export function id(
  t: Knex.CreateTableBuilder,
  tableShort: string,
  col = 'id',
  opts: ColOpts & { primary?: boolean } = {},
): Knex.ColumnBuilder {
  const c = t.specificType(assertIdentifierLimit(col, 'Column'), 'CHAR(36)');
  if (opts.nullable) {
    c.nullable();
  } else {
    c.notNullable();
  }
  if (opts.primary) {
    c.primary();
  }
  const ckName = assertIdentifierLimit(`ck_${tableShort}_${col}_len`, 'Constraint');
  const checkSql = opts.nullable
    ? `${col} IS NULL OR LENGTH(TRIM(${col})) = 36`
    : `LENGTH(TRIM(${col})) = 36`;
  t.check(checkSql, [], ckName);
  return c;
}

/** Fixed-length CHAR(N) column with exact-length CHECK constraint to avoid silent padding mismatches. */
export function fixedChar(
  t: Knex.CreateTableBuilder,
  tableShort: string,
  col: string,
  length: number,
  opts: ColOpts = {},
): Knex.ColumnBuilder {
  const c = t.specificType(assertIdentifierLimit(col, 'Column'), `CHAR(${length})`);
  if (opts.nullable) {
    c.nullable();
  } else {
    c.notNullable();
  }
  const ckName = assertIdentifierLimit(`ck_${tableShort}_${col}_len`, 'Constraint');
  const checkSql = opts.nullable
    ? `${col} IS NULL OR LENGTH(TRIM(${col})) = ${length}`
    : `LENGTH(TRIM(${col})) = ${length}`;
  t.check(checkSql, [], ckName);
  return c;
}

/** Money stored strictly as BIGINT integer paise. */
export function money(
  t: Knex.CreateTableBuilder,
  col: string,
  opts: ColOpts & { defaultZero?: boolean } = {},
): Knex.ColumnBuilder {
  const c = t.bigInteger(assertIdentifierLimit(col, 'Column'));
  if (opts.defaultZero) c.defaultTo(0);
  return opts.nullable ? c.nullable() : c.notNullable();
}

/** Rates & discounts stored as integer basis points (INT). */
export function bps(
  t: Knex.CreateTableBuilder,
  col: string,
  opts: ColOpts & { defaultZero?: boolean } = {},
): Knex.ColumnBuilder {
  const c = t.integer(assertIdentifierLimit(col, 'Column'));
  if (opts.defaultZero) c.defaultTo(0);
  return opts.nullable ? c.nullable() : c.notNullable();
}

/** Non-money integer column (quantities, sequences, ranks, points). */
export function intCol(
  t: Knex.CreateTableBuilder,
  col: string,
  opts: ColOpts & { defaultZero?: boolean } = {},
): Knex.ColumnBuilder {
  const c = t.integer(assertIdentifierLimit(col, 'Column'));
  if (opts.defaultZero) c.defaultTo(0);
  return opts.nullable ? c.nullable() : c.notNullable();
}

/** Boolean flag stored as SMALLINT 0/1 with explicit CHECK constraint. */
export function flag(
  t: Knex.CreateTableBuilder,
  tableShort: string,
  col: string,
  defaultVal = false,
): Knex.ColumnBuilder {
  assertIdentifierLimit(col, 'Column');
  const c = t.smallint(col).notNullable().defaultTo(defaultVal ? 1 : 0);
  const ckName = assertIdentifierLimit(`ck_${tableShort}_${col}`, 'Constraint');
  t.check(`${col} IN (0, 1)`, [], ckName);
  return c;
}

/** UTC timestamp column. */
export function utcTimestamp(
  t: Knex.CreateTableBuilder,
  knex: Knex,
  col: string,
  opts: ColOpts & { defaultNow?: boolean } = {},
): Knex.ColumnBuilder {
  const c = t.timestamp(assertIdentifierLimit(col, 'Column'), { useTz: true });
  if (opts.defaultNow) c.defaultTo(knex.fn.now());
  return opts.nullable ? c.nullable() : c.notNullable();
}

/** Coordinates stored cleanly without engine-specific geo extensions. */
export function latLng(t: Knex.CreateTableBuilder, col: string, opts: ColOpts = {}): Knex.ColumnBuilder {
  const c = t.decimal(assertIdentifierLimit(col, 'Column'), 9, 6);
  return opts.nullable ? c.nullable() : c.notNullable();
}

/** Large text column (TEXT -> Oracle CLOB; never filter, sort, group, or index). */
export function bigText(t: Knex.CreateTableBuilder, col: string, opts: ColOpts = {}): Knex.ColumnBuilder {
  const c = t.text(assertIdentifierLimit(col, 'Column'));
  return opts.nullable ? c.nullable() : c.notNullable();
}

/** Variable-length string column (VARCHAR / VARCHAR2). */
export function str(
  t: Knex.CreateTableBuilder,
  col: string,
  maxLen: number,
  opts: ColOpts = {},
): Knex.ColumnBuilder {
  const c = t.string(assertIdentifierLimit(col, 'Column'), maxLen);
  return opts.nullable ? c.nullable() : c.notNullable();
}

/** Foreign key reference helper paired with caller-defined supporting index. */
export function fkRef(
  t: Knex.CreateTableBuilder,
  col: string,
  refTable: string,
  refCol = 'id',
  fkName?: string,
): void {
  const constraintName = fkName ? assertIdentifierLimit(fkName, 'Foreign key') : undefined;
  const builder = t.foreign(col, constraintName).references(refCol).inTable(refTable);
  void builder;
}

/** Named CHECK constraint helper enforcing <= 30 char identifier length. */
export function checkConstraint(
  t: Knex.CreateTableBuilder | Knex.AlterTableBuilder,
  name: string,
  expr: string,
): void {
  t.check(expr, [], assertIdentifierLimit(name, 'Constraint'));
}
