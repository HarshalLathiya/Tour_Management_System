import type { QueryResultRow } from "pg";
import pool from "../database/db";
import type { Db } from "../database/db";

/** Column names cannot be bound as parameters, so only plain identifiers may reach the SQL text. */
const column = (name: string): string => {
  if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error(`Invalid column name: ${name}`);
  return name;
};

const definedEntries = (data: object): [string, unknown][] =>
  Object.entries(data).filter(([, value]) => value !== undefined);

/** Shared single-table operations. Pass a transaction client as `db` to join a transaction. */
export class BaseModel<Row extends QueryResultRow = QueryResultRow> {
  constructor(protected readonly tableName: string) {}

  async findById(id: number, db: Db = pool): Promise<Row | null> {
    const { rows } = await db.query<Row>(`SELECT * FROM ${this.tableName} WHERE id = $1`, [id]);
    return rows[0] ?? null;
  }

  async create(data: object, db: Db = pool): Promise<Row> {
    const entries = definedEntries(data);
    const { rows } = await db.query<Row>(
      `INSERT INTO ${this.tableName} (${entries.map(([key]) => column(key)).join(", ")})
       VALUES (${entries.map((_, index) => `$${index + 1}`).join(", ")}) RETURNING *`,
      entries.map(([, value]) => value)
    );
    return rows[0];
  }

  /** Update the given fields. Returns the row unchanged when there is nothing to set. */
  async updateById(id: number, data: object, db: Db = pool): Promise<Row | null> {
    const entries = definedEntries(data);
    if (entries.length === 0) return this.findById(id, db);
    const { rows } = await db.query<Row>(
      `UPDATE ${this.tableName}
       SET ${entries.map(([key], index) => `${column(key)} = $${index + 1}`).join(", ")}
       WHERE id = $${entries.length + 1} RETURNING *`,
      [...entries.map(([, value]) => value), id]
    );
    return rows[0] ?? null;
  }

  async deleteById(id: number, db: Db = pool): Promise<boolean> {
    const { rowCount } = await db.query(`DELETE FROM ${this.tableName} WHERE id = $1`, [id]);
    return rowCount === 1;
  }
}
