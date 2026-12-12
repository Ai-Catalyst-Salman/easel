// Writes the document JSON Schema used by Milestone 2 (Supabase JSONB validation)
// and Milestone 3 (export workers). Run: npm run schema
import { writeFileSync, mkdirSync } from "node:fs";
import * as z from "zod";
import { DocumentSchema } from "../lib/schema.ts";

const out = new URL("../../specs/document.schema.json", import.meta.url);
mkdirSync(new URL(".", out), { recursive: true });
const schema = { $id: "https://easel.local/schemas/document.v1.json", title: "Easel Document v1", ...z.toJSONSchema(DocumentSchema, { io: "input" }) };
writeFileSync(out, JSON.stringify(schema, null, 2) + "\n");
console.log("wrote", out.pathname);
