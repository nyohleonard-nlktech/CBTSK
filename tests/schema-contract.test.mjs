import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const migration = readFileSync(join(process.cwd(), "database/migrations/0001_initial_schema.sql"), "utf8");

function tableDefinition(name) {
  const match = migration.match(new RegExp("CREATE TABLE " + name + "\\(([\\s\\S]*?)\\);", "i"));
  assert.ok(match, "missing CREATE TABLE for " + name);
  return match[1];
}

test("applicants can create more than one application over time", () => {
  const sql = tableDefinition("applications");
  assert.match(sql, /applicant_user_id\s+text\s+NOT NULL/i);
  assert.doesNotMatch(sql, /UNIQUE\s*\(\s*applicant_user_id\s*\)/i);
  assert.match(sql, /cycle_id\s+uuid\s+NOT NULL/i);
});

test("uploaded documents remain quarantined until a scanner approves them", () => {
  const sql = tableDefinition("application_documents");
  assert.match(sql, /scan_status\s+text\s+NOT NULL\s+DEFAULT ['"]quarantined['"]/i);
  assert.match(sql, /quarantined.*scanning.*clean.*infected/i);
});

test("payment callbacks have an idempotency key", () => {
  const sql = tableDefinition("payment_events");
  assert.match(sql, /provider_event_id\s+text\s+NOT NULL\s+UNIQUE/i);
  assert.match(sql, /processed_at\s+timestamptz/i);
});

test("admission decision and institutional validation are separate states", () => {
  const sql = tableDefinition("admission_decisions");
  assert.match(sql, /decision\s+text\s+NOT NULL/i);
  assert.match(sql, /validation_status\s+text\s+NOT NULL\s+DEFAULT ['"]pending['"]/i);
  assert.match(sql, /validated_by\s+text/i);
});

test("student conversion is idempotently tied to one source application", () => {
  const sql = tableDefinition("students");
  assert.match(sql, /source_application_id\s+uuid\s+NOT NULL\s+UNIQUE/i);
  assert.match(sql, /matricule\s+text\s+NOT NULL\s+UNIQUE/i);
});

test("privileged roles are explicit and are not assigned by the schema seed", () => {
  const sql = tableDefinition("roles");
  assert.match(sql, /applicant.*student.*lecturer.*registrar.*finance.*admin/i);
  assert.match(migration, /INSERT INTO roles\(/i);
  assert.doesNotMatch(migration, /INSERT INTO user_role_assignments/i);
});
