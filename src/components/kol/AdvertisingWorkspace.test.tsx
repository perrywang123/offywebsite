import { render, screen, within, fireEvent } from "@testing-library/react";
import { vi, afterEach, it, expect } from "vitest";
import { AdvertisingWorkspace } from "./AdvertisingWorkspace";
afterEach(() => vi.unstubAllGlobals());
const id = "122211122211122211";
const ad = {
  id,
  name: "测试广告",
  spend: 10001,
  impressions: 2500,
  clicks: 27,
  purchases: 4,
  attribution: "7d",
};
const order = {
  currency: "USD",
  paid: 1545,
  refunded: 0,
  hasRef: true,
  linked: true,
  offy: id,
  click: true,
  checkoutClick: true,
  diagnostics: ["siteLink"],
};
function setup(body: object) {
  const get = vi.fn(async () =>
    Response.json({
      at: Date.now(),
      events: { PageView: 25, ViewContent: 20, AddToCart: 10, CheckoutReady: 8 },
      shopState: "ready",
      adState: "ready",
      ...body,
    }),
  );
  vi.stubGlobal("fetch", get);
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  render(<AdvertisingWorkspace />);
  return get;
}
it("starts automatic comparison, drills from spend to verified orders and separates conflicting evidence", async () => {
  const get = setup({
    ads: { currency: "CNY", website: true, ads: [ad] },
    orders: [
      { ...order, number: "#881" },
      { ...order, number: "#882", currency: "SGD" },
      {
        ...order,
        number: "#883",
        paid: 5500,
        conflict: true,
        shopifyFirst: id,
        shopifyLast: "777788889999",
      },
    ],
  });
  const table = within(await screen.findByRole("table", { name: "广告明细" }));
  expect(get).toHaveBeenCalledWith(
    expect.stringContaining("/meta/comparison?from="),
    expect.objectContaining({
      headers: expect.objectContaining({ "x-offy-report": "comparison" }),
    }),
  );
  expect(table.queryByText("#883")).toBeNull();
  expect(table.getByText(/USD 15.45/)).toBeInTheDocument();
  expect(table.getByText(/SGD 15.45/)).toBeInTheDocument();
  fireEvent.click(table.getByText("#881"));
  expect(screen.getByRole("dialog")).toHaveTextContent("Facebook 附加链接");
  fireEvent.click(screen.getByLabelText("关闭详情"));
  fireEvent.click(screen.getByRole("tab", { name: "订单归因" }));
  fireEvent.change(screen.getByLabelText("搜索订单号"), { target: { value: "883" } });
  fireEvent.click(screen.getByRole("button", { name: "#883" }));
  const d = screen.getByRole("dialog");
  expect(d).toHaveTextContent("来源冲突");
  expect(d).toHaveTextContent("8889999");
  expect(d).not.toHaveTextContent(id);
  expect(get).toHaveBeenCalledTimes(1);
});
it("distinguishes missing permissions from no spend and refuses to assign absent OFFY evidence", async () => {
  setup({
    ads: null,
    adState: "unconfigured",
    orders: [{ ...order, number: "#884" }],
    offyState: "unavailable",
  });
  expect(await screen.findByText(/Meta 未连接/, { selector: ".source-notice" })).toBeVisible();
  expect(screen.queryByText("本期无花费")).toBeNull();
  expect(screen.getByTestId("matched-orders")).toHaveTextContent("—");
});
it("distinguishes valid zero spend from a failed read", async () => {
  setup({ ads: { currency: "CNY", website: true, ads: [] }, orders: [] });
  expect(await screen.findByText("本期无花费")).toBeVisible();
  expect(screen.getByTestId("matched-orders")).toHaveTextContent("0");
});
it("keeps public health and traffic controls separate and does not report incomplete seven-day rows as a total", async () => {
  const get = setup({
    ads: {
      currency: "CNY",
      website: true,
      ads: [
        { ...ad, click7: 2 },
        { ...ad, id: "778899", name: "第二条广告" },
      ],
    },
    orders: [],
  });
  await screen.findByRole("table", { name: "广告明细" });
  fireEvent.click(screen.getByRole("button", { name: "7 天点击" }));
  expect(screen.getByText("网站购买 · 已知小计")).toBeVisible();
  expect(get).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("tab", { name: "站内漏斗" }));
  expect(screen.getByText(/筛选范围/).closest("details")).not.toHaveAttribute("open");
  expect(screen.queryByText("查订单来源")).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "追踪健康" }));
  expect(screen.getByText("加购与购买追踪")).toBeVisible();
  expect(screen.getByRole("heading", { name: "广告链接核对" })).toBeVisible();
  expect(await screen.findByText(/Meta 暂未返回质量数据/)).toBeVisible();
  expect(get).toHaveBeenCalledTimes(2);
});
it("switches dates without retaining a previous order or fabricating links when one source fails", async () => {
  const get = setup({
    ads: { currency: "CNY", website: true, ads: [ad] },
    orders: [{ ...order, number: "#900" }],
  });
  const grid = within(await screen.findByRole("table", { name: "广告明细" }));
  expect(grid.getByText("#900")).toBeVisible();
  get.mockResolvedValueOnce(
    Response.json({
      at: Date.now(),
      offyState: "unavailable",
      ads: { currency: "CNY", website: true, ads: [ad] },
      orders: [{ ...order, number: "#901", linked: false, offy: null }],
    }),
  );
  fireEvent.change(screen.getByLabelText("选择报表时段，北京时间"), {
    target: { value: "previous" },
  });
  expect(screen.queryByText("#900")).toBeNull();
  expect(await screen.findByText(/OFFY 结账记录待连接/)).toBeVisible();
  expect(screen.getByTestId("matched-orders")).toHaveTextContent("—");
  fireEvent.click(screen.getByRole("tab", { name: "订单归因" }));
  fireEvent.click(screen.getByRole("button", { name: "#901" }));
  expect(screen.getByRole("dialog")).not.toHaveTextContent("仅有点击线索");
});
it("counts positive click purchases separately from complete sparse rows and keeps zero-spend matches visible", async () => {
  setup({
    ads: {
      currency: "CNY",
      website: true,
      ads: [
        { ...ad, spend: 0, click7: 0, purchases: 0 },
        { ...ad, id: "8888888", click7: 3 },
      ],
    },
    orders: [{ ...order, number: "#905" }],
  });
  const table = within(await screen.findByRole("table", { name: "广告明细" }));
  fireEvent.click(screen.getByRole("button", { name: "7 天点击" }));
  expect(screen.getByText("1 条广告有点击归因购买")).toBeVisible();
  expect(screen.queryByText("网站购买 · 已知小计")).toBeNull();
  expect(table.getByText("#905")).toBeVisible();
});
