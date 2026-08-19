import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const migration = readFileSync(
  resolve(root, "supabase/migrations/20260818151309_phase_1_foundation.sql"),
  "utf8",
).toLowerCase();
const clientSource = readFileSync(resolve(root, "lib/supabase/client.ts"), "utf8");

describe("Phase 1 database security baseline", () => {
  it("enables RLS and scopes profile reads to the authenticated owner", () => {
    expect(migration).toContain("alter table public.profiles enable row level security");
    expect(migration).toContain("to authenticated");
    expect(migration).toContain("(select auth.uid()) = id");
  });

  it("does not grant clients permission to update roles", () => {
    expect(migration).toContain("grant update (display_name)");
    expect(migration).not.toMatch(/grant update\s+on table public\.profiles to authenticated/);
  });

  it("does not reference the service role key in the browser client", () => {
    expect(clientSource).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});
