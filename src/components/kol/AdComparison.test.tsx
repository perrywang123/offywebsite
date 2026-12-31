import { fireEvent, render, screen } from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import { AdComparison } from "./AdComparison";
afterEach(() => vi.unstubAllGlobals());
it("reads only on request, shows missing sources and clears old numbers on date changes", async () => {
  const load = vi.fn().mockResolvedValue(
    Response.json({
      at: Date.now(),
      events: { PageView: 55, ViewContent: 30, AddToCart: 8, CheckoutReady: 7 },
      partial: true,
      orders: null,
      ads: null,
      adState: "unconfigured",
      shopState: "unavailable",
    }),
  );
  vi.stubGlobal("fetch", load);
  const { rerender } = render(<AdComparison from="2026-12-18" to="2026-12-24" />);
  expect(load).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("三方对账"));
  expect(await screen.findByText(/Shopify 订单读取失败/)).toBeInTheDocument();
  expect(screen.getByText(/Meta 未连接/)).toBeInTheDocument();
  expect(screen.getByText("55")).toBeInTheDocument();
  expect(load.mock.calls[0][0]).toContain("/meta/comparison?from=2026-12-18&to=2026-12-24");
  rerender(<AdComparison from="2026-12-19" to="2026-12-24" />);
  expect(screen.queryByText("55")).toBeNull();
});

it("keeps the file local, waits for confirmation and excludes conflicting orders from the gap", async () => {
  const ad = "987654321234567890";
  const orders = Array.from({ length: 9 }, (_, i) => ({
    number: "#" + (9001 + i),
    currency: i === 8 ? "SGD" : "USD",
    paid: 5000,
    refunded: i === 0 ? 500 : 0,
    offy: i < 7 ? ad : null,
    shopify: i === 6 ? "123456" : null,
    linked: i < 8,
    hasRef: i < 8,
    conflict: false,
    pending: false,
    click: i < 7,
    checkoutClick: i < 7,
  }));
  const load = vi.fn().mockResolvedValue(
    Response.json({
      at: Date.now(),
      events: { PageView: 152, ViewContent: 118, AddToCart: 50, CheckoutReady: 21 },
      orders,
      ads: null,
      adState: "unconfigured",
      shopState: "ready",
    }),
  );
  vi.stubGlobal("fetch", load);
  render(<AdComparison from="2026-12-23" to="2026-12-29" />);
  fireEvent.click(screen.getByText("三方对账"));
  expect(await screen.findByText(/Meta 未连接/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("使用 Meta 导出文件"));
  const csv = [
    "Reporting starts,Reporting ends,Ad ID,Ad name,Amount spent (CNY),Impressions,Link clicks,Website purchases,Attribution setting",
    "2026-12-23,2026-12-29," + ad + ",QA,1200.35,21000,700,17,7-day click",
  ].join("\n");
  const file = Object.assign(new File([csv], "test.csv"), { text: async () => csv });
  fireEvent.change(screen.getByLabelText("选择 Meta 广告报表"), { target: { files: [file] } });
  const confirm = await screen.findByRole("checkbox", { name: /UTC\+8/ });
  const metric = (name: string) =>
    screen.getByText(name, { selector: "span" }).nextElementSibling?.textContent;
  expect(metric("网站购买次数差")).toBe("—");
  fireEvent.click(confirm);
  expect(
    [
      "Meta 网站购买",
      "Shopify 收款订单",
      "已关联 OFFY 结账",
      "与报表广告编号一致",
      "网站购买次数差",
    ].map(metric),
  ).toEqual(["17", "9", "8", "6", "11"]);
  expect(screen.getByText("来源编号冲突")).toBeInTheDocument();
  fireEvent.click(screen.getByText("移除报表"));
  expect(metric("网站购买次数差")).toBe("—");
  expect(load).toHaveBeenCalledTimes(1);
});

it("separates absent click dates, checkout gaps and browser-only ad settings", async () => {
  const id = "1234";
  const load = vi.fn().mockResolvedValue(
    Response.json({
      at: Date.now(),
      events: {},
      orders: [
        {
          number: "#1001",
          currency: "USD",
          paid: 5500,
          refunded: 0,
          linked: false,
          hasRef: false,
          linkState: "noRef",
          channel: "Shop",
        },
        {
          number: "#1002",
          currency: "USD",
          paid: 5500,
          refunded: 0,
          linked: true,
          hasRef: true,
          offy: id,
          click: true,
          checkoutClick: true,
          diagnostics: ["siteLink"],
        },
      ],
      ads: {
        website: true,
        currency: "CNY",
        ads: [{ id, name: "QA", purchases: 3, click7: 2, spend: 100, impressions: 11, clicks: 3 }],
      },
    }),
  );
  vi.stubGlobal("fetch", load);
  render(<AdComparison from="2026-12-21" to="2026-12-27" />);
  fireEvent.click(screen.getByText("三方对账"));
  await screen.findByText("缺少有效点击时间");
  expect(screen.getByRole("option", { name: "Facebook 附加链接（1）" })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("按核对结果筛选"), { target: { value: "siteLink" } });
  expect(screen.queryByText("#1001")).toBeNull();
  expect(screen.getByText("#1002").closest("tr")).toHaveTextContent("Facebook 附加链接");
  const button = screen.getByRole("button", { name: "Facebook 附加链接 1" });
  expect(button).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(button);
  expect(screen.getByText("#1001")).toBeInTheDocument();
  expect(screen.getByText("7 天点击差额").nextElementSibling?.textContent).toBe("—");
  fireEvent.change(screen.getByLabelText("按核对结果筛选"), { target: { value: "missingLink" } });
  expect(screen.queryByText("#1002")).toBeNull();
  expect(screen.getByText("#1001")).toBeInTheDocument();
  const bytes = new TextEncoder().encode(
    "Ad ID\tLink\tURL Tags\na:1234\thttps://isoffy.com/?fbclid=private\tutm_source=meta&utm_medium=paid_social&ad_id={{ad.id}}",
  );
  const file = Object.assign(new File([bytes], "config.csv"), {
    arrayBuffer: async () => bytes.buffer,
  });
  fireEvent.change(screen.getByLabelText("选择 Meta 广告配置"), { target: { files: [file] } });
  expect(await screen.findByText("参数齐全")).toBeInTheDocument();
  expect(document.body.textContent).not.toContain("private");
  expect(load).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
  "explains missing impressions without hiding other metrics (mixed %s)",
  async (mixed) => {
    const idle = { id: "1234", name: "Idle", purchases: 1, spend: 0, clicks: 0, impressions: null };
    const active = { ...idle, id: "5678", name: "Active", spend: 125, clicks: 3, impressions: 25 };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          at: Date.now(),
          shopState: "ready",
          orders: [],
          events: {},
          adState: "ready",
          ads: { currency: "CNY", website: true, ads: mixed ? [idle, active] : [idle] },
        }),
      ),
    );
    render(<AdComparison from="2026-12-21" to="2026-12-27" />);
    fireEvent.click(screen.getByText("三方对账"));
    expect(await screen.findByText(/Meta · 只读接口/)).toBeInTheDocument();
    expect(screen.getByText(/花费 .* · 展示/)).toHaveTextContent(
      mixed ? "展示 25（已知小计，1/2 条）" : "展示 — · 链接点击 0",
    );
    expect(screen.getByText(/Meta 未返回.*展示次数/)).toBeInTheDocument();
    const row = screen.getByRole("row", { name: /Idle/ });
    expect(row.querySelectorAll("td")[3]).toHaveTextContent("—");
  },
);

it("automatically requests on open and date changes, reports source, and does not query while closed", async () => {
  const load = vi.fn().mockImplementation(async () =>
    Response.json({
      at: Date.now(),
      orders: [],
      events: {},
      shopState: "ready",
      adState: "ready",
      ads: {
        currency: "USD",
        website: true,
        ads: [{ id: "1234", name: "Auto QA", purchases: 0, spend: 0, clicks: 0, impressions: 0 }],
      },
      links: [{ id: "1234", destinations: 1, status: "complete", missing: [] }],
      linkState: "ready",
    }),
  );
  vi.stubGlobal("fetch", load);
  const { rerender } = render(<AdComparison from="2026-12-21" to="2026-12-27" />);
  expect(load).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("三方对账"));
  expect(await screen.findByText(/Meta · 只读接口/)).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/广告链接已读取 1/)).toBeInTheDocument();
  expect(screen.queryByText(/占全部花费/)).toBeNull();
  rerender(<AdComparison from="2026-12-22" to="2026-12-27" />);
  expect(await screen.findByText(/Meta · 只读接口/)).toBeInTheDocument();
  expect(load.mock.calls[1][0]).toContain("from=2026-12-22");
  fireEvent.click(screen.getByText("三方对账"));
  rerender(<AdComparison from="2026-12-23" to="2026-12-27" />);
  expect(load).toHaveBeenCalledTimes(2);
});

it("refreshes every five visible minutes, stops on close and drops stale results on failure", async () => {
  vi.useFakeTimers();
  const { act } = await import("@testing-library/react");
  try {
    const load = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          at: Date.now(),
          orders: [],
          events: { PageView: 121 },
          shopState: "ready",
          ads: null,
        }),
      )
      .mockRejectedValue(new Error("internal"));
    vi.stubGlobal("fetch", load);
    render(<AdComparison from="2026-12-21" to="2026-12-27" />);
    fireEvent.click(screen.getByText("三方对账"));
    await act(() => vi.advanceTimersByTimeAsync(5));
    expect(screen.getByText("121")).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(300000));
    expect(screen.queryByText("121")).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByText("三方对账"));
    await act(() => vi.advanceTimersByTimeAsync(600000));
    expect(load).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});
it("keeps unconnected OFFY evidence unknown instead of claiming all Shopify orders lacked links", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({
      at: Date.now(),
      orders: [
        { number: "#123", currency: "USD", paid: 900, refunded: 0, hasRef: true, linked: false },
      ],
      events: {},
      shopState: "ready",
      ads: null,
      offyState: "unavailable",
    }),
  );
  render(<AdComparison from="2026-12-21" to="2026-12-27" />);
  fireEvent.click(screen.getByText("三方对账"));
  expect((await screen.findByText("#123")).closest("tr")).toHaveTextContent("待连接 OFFY");
  expect(screen.getByText("未关联结账", { selector: "span" }).nextElementSibling).toHaveTextContent(
    "—",
  );
  expect(screen.queryByText(/仅未关联结账/)).toBeNull();
});
it("finds a specific order across pages and preserves its verification state", async () => {
  const orders = Array.from({ length: 23 }, (_, i) => ({
    number: "#" + (1542 + i),
    currency: "USD",
    paid: 500,
    refunded: 0,
    linked: false,
    click: false,
    hasRef: false,
  }));
  vi.stubGlobal("fetch", async () =>
    Response.json({ at: Date.now(), orders, events: {}, shopState: "ready", ads: null }),
  );
  render(<AdComparison initiallyOpen from="2026-12-21" to="2026-12-27" />);
  const field = await screen.findByRole("searchbox", { name: "查找订单号" });
  fireEvent.change(field, { target: { value: "1564" } });
  expect(screen.getByText("#1564")).toBeInTheDocument();
  expect(screen.queryByText("#1554")).toBeNull();
  fireEvent.change(field, { target: { value: "#1554" } });
  expect(screen.getByText("#1554")).toBeInTheDocument();
  expect(screen.queryByText("#1564")).toBeNull();
});

it("discards a late earlier period and skips polling in a hidden tab", async () => {
  const { act } = await import("@testing-library/react");
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  try {
    let done!: (r: Response) => void;
    const response = (n: number) =>
      Response.json({
        at: Date.now(),
        orders: [],
        events: { PageView: n },
        ads: null,
        shopState: "ready",
      });
    const load = vi
      .fn()
      .mockImplementationOnce(() => new Promise<Response>((resolve) => (done = resolve)))
      .mockImplementation(async () => response(333));
    vi.stubGlobal("fetch", load);
    const { rerender } = render(<AdComparison initiallyOpen from="2026-12-21" to="2026-12-27" />);
    await act(() => vi.advanceTimersByTimeAsync(10));
    rerender(<AdComparison initiallyOpen from="2026-12-22" to="2026-12-27" />);
    await act(() => vi.advanceTimersByTimeAsync(10));
    await act(async () => done(response(111)));
    expect(screen.queryByText("111")).toBeNull();
    expect(screen.getByText("333")).toBeInTheDocument();
    hidden.mockReturnValue(true);
    await act(() => vi.advanceTimersByTimeAsync(600000));
    expect(load).toHaveBeenCalledTimes(2);
    hidden.mockReturnValue(false);
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(load).toHaveBeenCalledTimes(3);
  } finally {
    hidden.mockRestore();
    vi.useRealTimers();
  }
});

it("counts only readable destinations, keeps current report visible, and labels unknown posts", async () => {
  const ids = ["501", "502", "503"];
  vi.stubGlobal("fetch", async () =>
    Response.json({
      at: Date.now(),
      orders: [],
      events: {},
      shopState: "ready",
      ads: {
        website: true,
        currency: "CNY",
        ads: ids.map((id) => ({
          id,
          name: "Ad " + id,
          impressions: 1,
          purchases: 0,
          clicks: 0,
          spend: 0,
        })),
      },
      linkState: "partial",
      links: ids.map((id, i) => ({
        id,
        status: ["complete", "unknown", "absent"][i],
        archived: i === 0,
        destinations: i === 0 ? 1 : 0,
        missing: [],
      })),
    }),
  );
  render(<AdComparison initiallyOpen from="2026-12-21" to="2026-12-27" />);
  await screen.findByText(/Meta · 只读接口/);
  fireEvent.click(screen.getByText(/广告链接已读取 1 \/ 3/));
  expect(screen.getByText("已归档")).toBeInTheDocument();
  expect(screen.getByText("目标地址待核对")).toBeInTheDocument();
  expect(screen.getByText("接口未返回")).toBeInTheDocument();
});

it("prioritizes paid incomplete website configurations without counting unknown links as missing", async () => {
  const ads = [1000, 500, 700, 300, 0, 500].map((spend, i) => ({
    id: String(8100 + i),
    name: "同名",
    spend,
    clicks: 1,
    impressions: 5,
    purchases: 1,
    attribution: "7d_click",
  }));
  const links = ["complete", "conflict", "missing", "unknown", "missing", "external"]
    .map((status, i) => ({
      id: ads[i].id,
      status,
      missing: status === "missing" ? ["ad_id"] : [],
      destinations: i === 2 ? 3 : 1,
      archived: i === 1,
    }))
    .reverse();
  const load = vi.fn().mockImplementation(async () =>
    Response.json({
      at: Date.now(),
      ads: { ads, currency: "CNY", website: true },
      links,
      linkState: "partial",
      adState: "ready",
      orders: null,
      shopState: "unavailable",
      events: {},
    }),
  );
  vi.stubGlobal("fetch", load);
  render(<AdComparison initiallyOpen from="2026-12-21" to="2026-12-27" />);
  fireEvent.click(await screen.findByText(/逐条检查广告 URL 参数/));
  expect(await screen.findByRole("region", { name: "有花费广告复核" })).toHaveTextContent(
    "5 条广告有花费，2 条需复核 · CNY 12.00",
  );
  expect(screen.getByText(/占全部花费/)).toHaveTextContent("40.0%");
  expect(screen.getByText(/1 条有花费的广告未能核实/)).toHaveTextContent("CNY 3.00");
  const table = screen.getByRole("table", { name: "广告链接检查" });
  const ids = () =>
    Array.from(
      table.querySelectorAll("tbody tr"),
      (row) => row.querySelector("td")!.textContent?.match(/81\d\d/)?.[0],
    );
  expect(ids()).toEqual(["8100", "8102", "8101", "8105", "8103", "8104"]);
  const toggle = screen.getByRole("checkbox", { name: "只看有花费且需复核的广告" });
  fireEvent.click(toggle);
  expect(ids()).toEqual(["8102", "8101"]);
  expect(table).toHaveTextContent("已归档");
  fireEvent.click(toggle);
  expect(ids()).toHaveLength(6);
  expect(load).toHaveBeenCalledTimes(1);
});

it("distinguishes blocked API access, preserves Shopify and does not show a misleading spend share", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({
      at: Date.now(),
      ads: null,
      links: null,
      orders: [],
      shopState: "ready",
      offyState: "unavailable",
      adState: "blocked",
    }),
  );
  render(<AdComparison initiallyOpen from="2026-12-21" to="2026-12-27" />);
  expect(await screen.findByText("API 访问受限")).toBeInTheDocument();
  expect(screen.getByText(/5258005/)).toHaveTextContent("验证");
  expect(screen.getByText("0 笔收款")).toBeInTheDocument();
  expect(screen.queryByText(/占全部花费|核对系统用户/)).toBeNull();
});

it("keeps unknown paid coverage separate when only unpaid links could be checked", async () => {
  const ads = [1250, 0].map((spend, i) => ({
    id: String(70 + i),
    name: "Ad",
    spend,
    clicks: 0,
    impressions: 0,
    purchases: 0,
    attribution: "7d_click",
  }));
  vi.stubGlobal("fetch", async () =>
    Response.json({
      at: Date.now(),
      ads: { ads, currency: "USD", website: true },
      links: [{ id: "71", status: "missing", missing: ["utm_medium"], destinations: 2 }],
      linkState: "partial",
      shopState: "ready",
      orders: [],
      events: {},
      adState: "ready",
    }),
  );
  render(<AdComparison initiallyOpen from="2026-12-21" to="2026-12-27" />);
  fireEvent.click(await screen.findByText(/广告链接已读取/));
  expect(await screen.findByText(/1 条有花费的广告未能核实/)).toHaveTextContent("USD 12.50");
  expect(screen.queryByText(/占全部花费|只看有花费/)).toBeNull();
});
