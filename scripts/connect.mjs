// Shared by the scripts in this folder: reads .env.local and opens the database.
import { existsSync } from "node:fs";
import pg from "pg";

export function readSettings() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
}

export async function connect() {
  readSettings();
  const address = process.env.DATABASE_URL;
  if (!address) {
    console.error("DATABASE_URL is empty. Run “npm run setup”, then paste the address into .env.local.");
    process.exit(1);
  }
  const client = new pg.Client({ connectionString: address });
  await client.connect();
  console.log(`Database: ${new URL(address).hostname}`);
  return client;
}
