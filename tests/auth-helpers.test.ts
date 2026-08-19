import { describe, expect, it } from "vitest";
import { isUserRole, roleLabel, USER_ROLES } from "@/lib/auth/roles";
import { safeRedirectPath } from "@/lib/auth/redirect";

describe("role helpers", () => {
  it("accepts every controlled warehouse role", () => {
    USER_ROLES.forEach((role) => expect(isUserRole(role)).toBe(true));
  });

  it("rejects missing, unknown, and differently-cased roles", () => {
    [undefined, null, "admin", "OWNER", 1].forEach((role) => expect(isUserRole(role)).toBe(false));
  });

  it("formats role labels without changing authorization values", () => {
    expect(roleLabel("WAREHOUSE_MANAGER")).toBe("WAREHOUSE MANAGER");
  });
});

describe("safeRedirectPath", () => {
  it("keeps application-local paths", () => {
    expect(safeRedirectPath("/dashboard?tab=stock")).toBe("/dashboard?tab=stock");
  });

  it("blocks absolute and protocol-relative redirects", () => {
    expect(safeRedirectPath("https://example.com")).toBe("/dashboard");
    expect(safeRedirectPath("//example.com")).toBe("/dashboard");
  });
});
