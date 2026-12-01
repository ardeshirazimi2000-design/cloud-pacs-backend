import "dotenv/config";
import { readFile } from "node:fs/promises";
import { pool } from "./db.js";

try {
  await pool.query(await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"));
  console.log("Database schema applied");
} finally {
  await pool.end();
}
