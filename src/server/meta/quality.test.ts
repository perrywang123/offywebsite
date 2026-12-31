// @vitest-environment node
import { it, expect, vi } from "vitest";
import { readEventQuality } from "./quality";
const config = { account: "123", token: "test-token", version: "v26.0", pixel: "456" };
it("restricts dataset diagnostics to named events and valid percentages over read-only GET", async () => {
  const get = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: [{ permission: "ads_read", status: "granted" }] }))
    .mockResolvedValueOnce(
      Response.json({
        web: [
          {
            event_name: "AddToCart",
            event_coverage: { percentage: 0 },
            dedupe_key_feedback: [
              {
                dedupe_key: "event_id",
                overall_browser_coverage_from_dedupe_key: { percentage: 87.1 },
              },
            ],
            private: "secret",
          },
          { event_name: "Purchase", event_coverage: { percentage: 140 } },
          { event_name: "Other" },
        ],
      }),
    );
  expect(await readEventQuality(config, get)).toEqual([
    { name: "AddToCart", coverage: 0, browserId: 87.1 },
    { name: "Purchase", coverage: null, browserId: null },
  ]);
  expect(get).toHaveBeenLastCalledWith(
    expect.stringContaining("/dataset_quality?"),
    expect.objectContaining({ method: "GET", cache: "no-store", redirect: "error" }),
  );
  expect(get.mock.calls[1][0]).not.toContain("test-token");
});
it("refuses management grants and does not claim a zero measurement", async () => {
  const get = vi
    .fn()
    .mockResolvedValue(
      Response.json({ data: [{ permission: "ads_management", status: "granted" }] }),
    );
  expect(await readEventQuality(config, get)).toBeNull();
  expect(get).toHaveBeenCalledTimes(1);
});
it("rejects caller-selected datasets, does not forward an API error and never caches health results", async () => {
  const runtime = await import("./runtime");
  const { metaAdminGet } = await import("./admin");
  const { testDb } = await import("../kol/test-db");
  const db = testDb();
  const mock = vi.spyOn(runtime, "getMetaDb").mockReturnValue(db);
  try {
    const path = "https://admin.example/api/admin/kol/meta/quality";
    const headers = { "x-offy-report": "quality" };
    for (const req of [new Request(path), new Request(path + "?dataset_id=other", { headers })]) {
      const response = await metaAdminGet(req, ["meta", "quality"]);
      expect(response.status).toBe(400);
      expect(response.headers.get("cache-control")).toContain("no-store");
    }
    const get = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ data: [{ permission: "ads_read", status: "granted" }] }),
      )
      .mockResolvedValueOnce(Response.json({ error: { message: "private" } }, { status: 429 }));
    expect(await readEventQuality(config, get)).toBeNull();
  } finally {
    mock.mockRestore();
    db.$client.close();
  }
});
