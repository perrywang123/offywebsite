// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { deliver } from "./transport";
describe("CAPI bounded delivery", () => {
  it("accepts only acknowledged events, does not expose response/token in errors", async () => {
    const send = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ events_received: 1, fbtrace_id: "trace" }), { status: 200 }),
      );
    expect(
      await deliver(
        { event_name: "AddToCart", event_id: "a" },
        { endpoint: "https://graph.facebook.com/v24.0/123/events", token: "private-token" },
        send,
      ),
    ).toEqual({ ok: true });
    expect(send.mock.calls[0][1].headers.Authorization).toBe("Bearer private-token");
    expect(
      await deliver(
        { event_name: "AddToCart", event_id: "a" },
        { endpoint: "https://graph.facebook.com/v24.0/123/events", token: "secret" },
        vi.fn().mockResolvedValue(new Response("secret details", { status: 503 })),
      ),
    ).toEqual({ ok: false, retryable: true, error: "http_503" });
    expect(
      await deliver(
        { event_name: "AddToCart", event_id: "a" },
        { endpoint: "https://graph.facebook.com/v24.0/123/events", token: "secret" },
        vi
          .fn()
          .mockResolvedValue(
            new Response(JSON.stringify({ error: { message: "secret" } }), { status: 200 }),
          ),
      ),
    ).toEqual({ ok: false, retryable: false, error: "meta_rejected" });
  });
});

it.each(["Purchase", "InitiateCheckout", "CheckoutReady", "ViewContent", undefined])(
  "blocks decoded %s payloads before network I/O",
  async (event_name) => {
    const fetcher = vi.fn();
    expect(
      await deliver(
        { event_name, event_id: "a" },
        { endpoint: "https://invalid.test", token: "unused" },
        fetcher,
      ),
    ).toMatchObject({ ok: false, retryable: false });
    expect(fetcher).not.toHaveBeenCalled();
  },
);
