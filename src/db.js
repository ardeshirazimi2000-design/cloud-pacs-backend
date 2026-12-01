import pg from "pg";
const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 15,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: true } : undefined
});

export async function query(text, params = []) {
  return pool.query(text, params);
}
