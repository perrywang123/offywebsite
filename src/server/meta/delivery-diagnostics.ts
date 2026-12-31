import { z } from "zod";

// Only closed categories and scalar response evidence may cross the replica boundary.
const traceId = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);
const timestamp = z.number().int().min(0).max(8640000000000000);
const code = z.number().int().min(0).max(2147483647);
const category = z.enum([
  "deduplication",
  "browser_id",
  "click_id",
  "timing",
  "matching",
  "product",
  "other",
]);
const diagnostic = z.strictObject({
  startedAt: timestamp,
  elapsedMs: code,
  mode: z.enum(["live", "test", "simulation"]),
  version: z
    .string()
    .regex(/^v\d{1,3}\.0$/)
    .nullable(),
  pixelId: z
    .string()
    .regex(/^\d{5,30}$/)
    .nullable(),
  eventIdMatches: z.boolean().nullable(),
  signals: z.strictObject({
    agent: z.boolean(),
    ip: z.boolean(),
    externalId: z.boolean(),
    fbp: z.boolean(),
    fbc: z.boolean(),
  }),
  outcome: z.enum([
    "accepted",
    "rejected",
    "http_error",
    "invalid_response",
    "timeout",
    "transport_error",
  ]),
  httpStatus: z.number().int().min(100).max(599).nullable(),
  received: code.nullable(),
  traceId: traceId.nullable(),
  code: code.nullable(),
  subcode: code.nullable(),
  messageCount: code.nullable(),
  categories: z.array(category).max(category.options.length),
});
const history = z.strictObject({
  ingestedAt: timestamp.nullable(),
  attempts: z
    .array(diagnostic.extend({ attempt: z.number().int().min(1).max(5) }))
    .min(1)
    .max(5),
});
export type DeliveryDiagnostic = z.infer<typeof diagnostic>;
export function readDelivery(dataJson: string) {
  try {
    return history.safeParse(JSON.parse(dataJson)?._capi).data ?? null;
  } catch {
    return null;
  }
}

// A leased job owns the only update. The encrypted outbound payload is independent
// of data_json, and the latter is stripped of _capi before any bulk admin response.
export function withDelivery(
  job: { attempts: number; dataJson?: string; dueAt?: number; name?: string },
  detail?: DeliveryDiagnostic,
) {
  if (!detail || job.name !== "AddToCart" || !job.dataJson) return;
  try {
    const data = JSON.parse(job.dataJson);
    if (!data || typeof data !== "object" || Array.isArray(data)) return;
    const previous = history.safeParse(data._capi).data;
    const next = history.safeParse({
      // On retries dueAt is the backoff deadline, never the original ingress time.
      ingestedAt: job.attempts === 1 ? (job.dueAt ?? null) : (previous?.ingestedAt ?? null),
      attempts: [...(previous?.attempts ?? []), { ...detail, attempt: job.attempts }],
    });
    if (next.success) return JSON.stringify({ ...data, _capi: next.data });
  } catch {
    // Optional evidence must not invalidate an acknowledgement.
  }
}
function fields(item: unknown): Record<string, unknown> {
  return item && typeof item === "object" && !Array.isArray(item)
    ? (item as Record<string, unknown>)
    : {};
}
function classify(message: unknown): z.infer<typeof category> {
  const value = typeof message === "string" ? message : fields(message).message;
  if (typeof value !== "string") return "other";
  const text = value.slice(0, 512);
  if (/dedup|event[_ ]?id/i.test(text)) return "deduplication";
  if (/\b_?fbp\b/i.test(text)) return "browser_id";
  if (/\b_?fbc\b|fbclid/i.test(text)) return "click_id";
  if (/event[_ ]?time|timestamp/i.test(text)) return "timing";
  if (/user_data|client_ip_address|client_user_agent|external_id/i.test(text)) return "matching";
  if (/content_ids?|currency|custom_data/i.test(text)) return "product";
  return "other";
}
const numeric = (n: unknown) => code.safeParse(n).data ?? null;
export function deliveryDiagnostic(
  payload: unknown,
  config: { endpoint: string; token: string; testCode?: string; expectedEventId?: string },
  startedAt: number,
  outcome: DeliveryDiagnostic["outcome"],
  response?: Response,
  body?: unknown,
): DeliveryDiagnostic | undefined {
  try {
    const event = fields(payload),
      user = fields(event.user_data);
    const endpoint = new URL(config.endpoint);
    const [, version, pixelId] =
      endpoint.pathname.match(/^\/(v\d{1,3}\.0)\/(\d{5,30})\/events$/) ?? [];
    const data = fields(body),
      error = fields(data.error);
    const trace = traceId.safeParse(
      data.fbtrace_id ?? error.fbtrace_id ?? response?.headers.get("x-fb-trace-id"),
    ).data;
    const messages = Array.isArray(data.messages) ? data.messages : null;
    const isPrivate =
      trace &&
      [
        config.token,
        config.testCode,
        event.event_id,
        user.fbp,
        user.fbc,
        user.client_user_agent,
        ...(Array.isArray(user.external_id) ? user.external_id : []),
      ].some((value) => value === trace);
    return diagnostic.safeParse({
      startedAt,
      elapsedMs: Math.max(0, Date.now() - startedAt),
      version: version ?? null,
      pixelId: pixelId ?? null,
      mode:
        endpoint.origin !== "https://graph.facebook.com"
          ? "simulation"
          : config.testCode
            ? "test"
            : "live",
      eventIdMatches: config.expectedEventId ? event.event_id === config.expectedEventId : null,
      signals: {
        agent: !!user.client_user_agent,
        ip: !!user.client_ip_address,
        externalId: !!user.external_id,
        fbp: !!user.fbp,
        fbc: !!user.fbc,
      },
      outcome,
      httpStatus: response?.status ?? null,
      received: numeric(data.events_received),
      traceId: isPrivate ? null : (trace ?? null),
      code: numeric(error.code),
      subcode: numeric(error.error_subcode),
      messageCount: messages?.length ?? null,
      categories: [...new Set(messages?.slice(0, 16).map(classify))],
    }).data;
  } catch {
    return undefined;
  }
}
