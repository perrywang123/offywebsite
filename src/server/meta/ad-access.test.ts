// @vitest-environment node
import { expect, it, vi } from "vitest";
import { checkAdGrant, fetchCreativeLinks } from "./ad-access";
const config = { account: "789", version: "v26.0", token: "not-real" };
const tags = "utm_medium=paid&utm_source=facebook&utm_content={{ad.id}}";
const url = "https://isoffy.com/products/test?fbclid=never-show";
it("accepts only the dedicated reader and pins the optional system identity", async () => {
  const ok = (...grants: string[]) =>
    Response.json({ data: grants.map((permission) => ({ permission, status: "granted" })) });
  const r = vi
    .fn()
    .mockResolvedValueOnce(ok("public_profile", "ads_read"))
    .mockResolvedValueOnce(Response.json({ id: "25" }));
  await checkAdGrant(config, "25", r);
  expect(r.mock.calls.map((c) => new URL(c[0]).pathname)).toEqual([
    "/v26.0/me/permissions",
    "/v26.0/me",
  ]);
  for (const resp of [
    ok("ads_read", "ads_management"),
    ok("public_profile"),
    Response.json({ data: [], paging: { next: "evil" } }),
    new Response("private", { status: 401 }),
  ]) {
    await expect(checkAdGrant(config, undefined, async () => resp)).rejects.toThrow("ad_grant");
  }
  await expect(
    checkAdGrant(
      config,
      "25",
      vi
        .fn()
        .mockResolvedValueOnce(ok("ads_read"))
        .mockResolvedValueOnce(Response.json({ id: "26" })),
    ),
  ).rejects.toThrow("ad_grant");
});
it("reduces only reported account creatives, supports video, carousel and dynamic URLs without following links", async () => {
  const get = vi.fn().mockResolvedValueOnce(
    Response.json({
      data: [
        {
          id: "11",
          account_id: "789",
          creative: {
            url_tags: tags,
            object_story_spec: {
              link_data: { link: url, child_attachments: [{ link: "https://isoffy.com/second" }] },
            },
          },
        },
        {
          id: "12",
          account_id: "789",
          creative: { asset_feed_spec: { link_urls: [{ website_url: url }] } },
        },
        {
          id: "13",
          account_id: "789",
          creative: {
            url_tags: tags,
            object_story_spec: { video_data: { call_to_action: { value: { link: url } } } },
          },
        },
        { id: "14", account_id: "789", creative: { url_tags: tags, object_story_id: "123" } },
        { id: "15", account_id: "789", creative: { url_tags: tags, link_url: url + "&ad_id=16" } },
      ],
    }),
  );
  const a = await fetchCreativeLinks(config, ["11", "12", "13", "14", "15", "16"], get);
  expect(a.map((x) => x.status)).toEqual([
    "complete",
    "missing",
    "complete",
    "unknown",
    "conflict",
    "absent",
  ]);
  expect(a[0].destinations).toBe(2);
  expect(JSON.stringify(a)).not.toMatch(/not-real|https|fbclid|never-show|{{ad/);
  expect(get).toHaveBeenCalledTimes(2);
  const [target, init] = get.mock.calls[0];
  const parsed = new URL(target);
  expect(parsed.origin + parsed.pathname).toBe("https://graph.facebook.com/v26.0/act_789/ads");
  expect(parsed.searchParams.get("filtering")).toContain("11");
  expect(init).toMatchObject({ method: "GET", redirect: "error", cache: "no-store" });
  expect(target).not.toContain("not-real");
});
it("reads existing post buttons and URL tags without double counting or exposing destinations", async () => {
  const button = (link: string) => ({ call_to_action: { value: { link } } });
  const get = vi.fn().mockResolvedValueOnce(
    Response.json({
      data: [
        { ...button(url), url_tags: tags },
        { ...button(url), object_story_spec: { link_data: { link: url } } },
        button("https://www.instagram.com/brand"),
        { ...button(url + "&ad_id=777"), link_url: url, url_tags: tags },
      ].map((creative, i) => ({ id: String(i + 1), account_id: "789", creative })),
    }),
  );
  const links = await fetchCreativeLinks(config, ["1", "2", "3", "4"], get);
  expect(new URL(get.mock.calls[0][0]).searchParams.get("fields")).toContain("call_to_action");
  expect(links.map((a) => [a.destinations, a.status])).toEqual([
    [1, "complete"],
    [1, "missing"],
    [0, "external"],
    [2, "conflict"],
  ]);
  expect(get).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(links)).not.toMatch(/https|fbclid|never-show|{{ad/);
});
it("only asks for missing reported creatives in the same account's archives", async () => {
  const creative = { link_url: url, url_tags: tags };
  const row = { account_id: "789", id: "3", creative };
  const get = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: [row] }))
    .mockResolvedValueOnce(
      Response.json({ data: [{ ...row, id: "1", effective_status: "ARCHIVED" }] }),
    );
  const links = await fetchCreativeLinks(config, ["1", "2", "3"], get);
  expect(links).toMatchObject([
    { id: "1", status: "complete", archived: true },
    { id: "2", status: "absent" },
    { id: "3", status: "complete" },
  ]);
  expect(get).toHaveBeenCalledTimes(2);
  const [target, init] = get.mock.calls[1];
  const u = new URL(target);
  expect(u.origin + u.pathname).toBe("https://graph.facebook.com/v26.0/act_789/ads");
  expect(u.searchParams.get("fields")).toContain("effective_status");
  expect(JSON.parse(u.searchParams.get("filtering")!)).toEqual([
    { field: "ad.id", operator: "IN", value: ["1", "2"] },
    { field: "effective_status", operator: "IN", value: ["ARCHIVED"] },
  ]);
  expect(init).toMatchObject({ method: "GET", redirect: "error", cache: "no-store" });
});
it("discards an invalid or incomplete archive response without disturbing active ads", async () => {
  const row = {
    account_id: "789",
    id: "2",
    creative: { link_url: url },
    effective_status: "ARCHIVED",
  };
  for (const reply of [
    new Response("unavailable", { status: 503 }),
    Response.json({ data: [{ ...row, account_id: "8" }] }),
    Response.json({ data: [{ ...row, effective_status: "PAUSED" }] }),
    Response.json({ data: [row, { ...row, id: "9" }] }),
    Response.json({ data: [row], paging: { next: "https://external.test/ignore" } }),
    Response.json({ data: [row, row] }),
  ]) {
    const get = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ data: [{ id: "1", account_id: "789", creative: { link_url: url } }] }),
      )
      .mockResolvedValueOnce(reply);
    const links = await fetchCreativeLinks(config, ["1", "2"], get);
    expect(links.map((a) => a.status)).toEqual(["missing", "absent"]);
    expect(get).toHaveBeenCalledTimes(2);
  }
});
it("never accepts wrong accounts, duplicate ad IDs, unrelated rows or incomplete pages", async () => {
  const row = { id: "123", account_id: "789", creative: { link_url: url } };
  for (const body of [
    { data: [{ ...row, account_id: "0" }] },
    { data: [row, row] },
    { data: [{ ...row, id: "9" }] },
    { data: [], paging: { next: "https://external.test/?token=bad" } },
  ]) {
    const f = vi.fn().mockResolvedValue(Response.json(body));
    await expect(fetchCreativeLinks(config, ["123"], f)).rejects.toThrow();
    expect(f).toHaveBeenCalledTimes(1);
  }
});

it("does not turn Graph throttling or server outages into a grant error", async () => {
  for (const status of [429, 503]) {
    await expect(
      checkAdGrant(config, undefined, async () => new Response("private", { status })),
    ).rejects.toThrow("ad_request");
  }
});
