import { z } from 'zod';

export const decimal = z.string().regex(/^\d{1,10}(?:\.\d{1,4})?$/);
export const lineSchema = z.object({
  id: z.string().trim().min(1).max(80), description: z.string().trim().min(1).max(400),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY']),
  basis: z.enum(['fixed', 'unit', 'hourly', 'recurring']),
  quantity: decimal.nullable().default(null), unit: z.string().max(80).default(''),
  rate: decimal.nullable().default(null), period: z.string().trim().max(80).default(''),
  confirmed: z.boolean().default(false), assumptions: z.string().max(1200).default(''),
  evidence: z.array(z.object({ sourceId: z.string().trim().min(1).max(100), quote: z.string().trim().min(1).max(16000) })).max(12).default([]),
});
export const quoteFields = ['client', 'deliverables', 'responsibilities', 'exclusions', 'schedule', 'payment', 'taxes', 'acceptance'];
export const fields = Object.fromEntries(quoteFields.map((key) => [key, z.string().trim().max(4000).default('')]));
export const quoteInput = z.object({
  mode: z.enum(['prepare', 'check']).optional(),
  lines: z.array(lineSchema).max(30).refine((lines) => new Set(lines.map(({ id }) => id)).size === lines.length).optional(),
  fields: z.object(Object.fromEntries(quoteFields.map((key) => [key, z.string().trim().max(4000).optional()]))).optional(), ready: z.boolean().optional(),
  project: z.object({ projectId: z.string().min(1), versionId: z.string().min(1) }).nullable().optional(),
});

const count = z.number().int().min(0).max(999_999_999_999);
export const deliveryRow = z.object({
  id: z.string().trim().min(1).max(80), item: z.string().trim().min(1).max(240),
  ordered: count.nullable(), received: count.nullable(), damaged: count.nullable(),
  orderUnit: z.string().trim().max(80), receivingUnit: z.string().trim().max(80),
  orderPack: z.number().int().min(1).max(1000).nullable().default(null),
  receivedPack: z.number().int().min(1).max(1000).nullable().default(null),
  baseUnit: z.string().trim().max(80).default(''),
});
export const deliveryInput = z.object({
  rows: z.array(deliveryRow).max(30).refine((rows) => new Set(rows.map(({ id }) => id)).size === rows.length),
});
export const linkDecision = z.enum(['open', 'confirmed', 'rejected']);
export const interviewInput = z.object({
  caseId: z.literal('studio-lockup').optional(), decision: linkDecision.optional(),
  actor: z.string().trim().min(1).max(80).optional(),
});
export const editableOutputs = z.object({
  report: z.string().max(16000).optional(), supplierMessage: z.string().max(16000).optional(),
  activity: z.string().max(16000).optional(), followUpQuestion: z.string().max(16000).optional(),
});
