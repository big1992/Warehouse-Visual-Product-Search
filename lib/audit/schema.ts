import { z } from "zod";

const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

const auditQuerySchema = z.object({
  action: z.string().trim().max(100).optional().transform((value) => value || null),
  entity_type: z.string().trim().max(100).optional().transform((value) => value || null),
  before_created_at: z.string().datetime({ offset: true }).optional(),
  before_id: z.string().uuid().optional(),
}).superRefine((value, context) => {
  if (Boolean(value.before_created_at) !== Boolean(value.before_id)) {
    context.addIssue({ code: "custom", message: "Audit cursor ไม่ครบถ้วน" });
  }
});

export type AuditQuery = {
  action: string | null;
  entityType: string | null;
  beforeCreatedAt: string | null;
  beforeId: string | null;
};

export function parseAuditQuery(params: Record<string, string | string[] | undefined>): AuditQuery {
  const parsed = auditQuerySchema.safeParse({
    action: first(params.action),
    entity_type: first(params.entity_type),
    before_created_at: first(params.before_created_at),
    before_id: first(params.before_id),
  });
  if (!parsed.success) return { action: null, entityType: null, beforeCreatedAt: null, beforeId: null };
  return {
    action: parsed.data.action,
    entityType: parsed.data.entity_type,
    beforeCreatedAt: parsed.data.before_created_at ?? null,
    beforeId: parsed.data.before_id ?? null,
  };
}
