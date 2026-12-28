import { capiMetaEvent } from "@/lib/meta/events";
export async function deliver(
  payload: unknown,
  config: { endpoint: string; token: string; testCode?: string },
  fetcher: typeof fetch = fetch,
): Promise<{ ok: boolean; retryable?: boolean; error?: string }> {
  // Re-check the decrypted payload independently of the outbox row.
  if (
    !payload ||
    typeof payload !== "object" ||
    !("event_name" in payload) ||
    typeof payload.event_name !== "string" ||
    !capiMetaEvent(payload.event_name) ||
    !("event_id" in payload) ||
    typeof payload.event_id !== "string" ||
    !payload.event_id.trim()
  ) {
    return { ok: false, retryable: false, error: "invalid_delivery_event" };
  }
  try {
    const response = await fetcher(config.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.token}` },
      body: JSON.stringify({
        data: [payload],
        ...(config.testCode ? { test_event_code: config.testCode } : {}),
      }),
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    if (!response.ok)
      return {
        ok: false,
        retryable: response.status === 429 || response.status >= 500,
        error: `http_${response.status}`,
      };
    const body = await response.json();
    return body?.events_received === 1 && !body.error
      ? { ok: true }
      : { ok: false, retryable: false, error: "meta_rejected" };
  } catch {
    return { ok: false, retryable: true, error: "transport_unavailable" };
  }
}
