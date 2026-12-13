import Ajv2020 from "ajv/dist/2020.js";
import schema from "../../schema/game-record.schema.json" with { type: "json" };
import type { GameRecord } from "../model/game-record.ts";

/**
 * Validates records against schema/game-record.schema.json.
 * Node only (the dev-server endpoint and the tests); the browser never loads ajv.
 */
const ajv = new Ajv2020({ allErrors: true, strict: true });
const check = ajv.compile(schema);

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateRecord(value: unknown): ValidationResult {
  const valid = check(value);
  if (valid) return { valid: true, errors: [] };
  const errors = (check.errors ?? []).map((error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`);
  return { valid: false, errors };
}

export function isGameRecord(value: unknown): value is GameRecord {
  return validateRecord(value).valid;
}
