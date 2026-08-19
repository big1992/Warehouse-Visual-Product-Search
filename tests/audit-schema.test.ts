import { describe, expect, it } from "vitest";
import { parseAuditQuery } from "@/lib/audit/schema";

describe("audit query parsing", () => {
  it("normalizes exact filters and a complete cursor", () => {
    expect(parseAuditQuery({
      action: " PACK ",
      entity_type: "PACKING_ITEM",
      before_created_at: "2026-08-19T12:00:00.000Z",
      before_id: "11111111-1111-4111-8111-111111111111",
    })).toEqual({
      action: "PACK",
      entityType: "PACKING_ITEM",
      beforeCreatedAt: "2026-08-19T12:00:00.000Z",
      beforeId: "11111111-1111-4111-8111-111111111111",
    });
  });

  it("drops malformed or partial cursor input", () => {
    expect(parseAuditQuery({ action: ["PICK", "PACK"], before_created_at: "not-a-date" })).toEqual({
      action: null,
      entityType: null,
      beforeCreatedAt: null,
      beforeId: null,
    });
  });
});
