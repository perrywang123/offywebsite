import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, it, vi, expect } from "vitest";
import { SeriesEditor } from "./SeriesEditor";
const pool = ["Princess", "Holiday", "Bags"].map((name, i) => ({
  id: String(i + 1),
  name,
  core: i < 2,
  slug: name.toLowerCase(),
  cover: "/assets/hero/hero-brand.jpg",
  items: [],
  tagline: "",
}));
const live = [
  { id: "1", visible: true },
  { id: "2", visible: true },
];
const initial = { pool, live, revision: 0, previous: null, market: "US", products: [] };
const close = HTMLDialogElement.prototype.close;
const showModal = HTMLDialogElement.prototype.showModal;
beforeEach(() => {
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  HTMLDialogElement.prototype.close = close;
  HTMLDialogElement.prototype.showModal = showModal;
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});
function mount(request: (path: string, body?: unknown, signal?: AbortSignal) => Promise<unknown>) {
  return render(
    <SeriesEditor
      account="local"
      siteUrl="http://localhost"
      request={request}
      onSessionExpired={vi.fn()}
    />,
  );
}
it("edits only a draft, compares published and confirms a single ID-only publication", async () => {
  const rows = [
    { id: "2", visible: true },
    { id: "1", visible: false },
    { id: "3", visible: true },
  ];
  const request = vi
    .fn()
    .mockResolvedValueOnce(initial)
    .mockResolvedValueOnce({ revision: 1, live: rows, previous: live });
  mount(request);
  fireEvent.click(await screen.findByRole("switch", { name: "展示 Princess" }));
  fireEvent.keyDown(screen.getByLabelText("拖动 Holiday 排序"), { key: "ArrowUp" });
  fireEvent.click(screen.getByLabelText("启用 Bags"));
  fireEvent.click(screen.getByText("加入草稿"));
  fireEvent.click(screen.getByText("商品分类"));
  const tabNames = () =>
    within(screen.getByRole("navigation", { name: "Categories" }))
      .getAllByRole("link")
      .map((a) => a.textContent);
  expect(tabNames()).toEqual(["All", "Holiday", "Bags"]);
  fireEvent.change(screen.getByLabelText("比较版本"), { target: { value: "live" } });
  expect(tabNames()).toEqual(["All", "Princess", "Holiday"]);
  fireEvent.click(screen.getByRole("button", { name: "保存并发布" }));
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("确认发布"));
  await waitFor(() => expect(request).toHaveBeenLastCalledWith("series", { revision: 0, rows }));
  expect(await screen.findByText("已发布")).toBeInTheDocument();
  expect(tabNames()).toEqual(["All", "Holiday", "Bags"]);
});
it("keeps the current draft on version conflict and offers a deliberate reload", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(initial)
    .mockRejectedValueOnce(Object.assign(Error("其他窗口已发布"), { status: 409 }));
  mount(request);
  fireEvent.click(await screen.findByRole("switch", { name: "展示 Holiday" }));
  fireEvent.click(screen.getByText("保存并发布"));
  fireEvent.click(screen.getByText("确认发布"));
  expect(await screen.findByRole("alert")).toHaveTextContent("其他窗口已发布");
  expect(screen.getByText("保存并发布")).toBeDisabled();
  expect(screen.getByRole("switch", { name: "展示 Holiday" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
});

it("removes stale preview facts on a failed market read, retaining only the draft for retry", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(initial)
    .mockRejectedValueOnce(Error("unavailable"))
    .mockResolvedValueOnce({ ...initial, market: "TH" });
  mount(request);
  fireEvent.click(await screen.findByRole("switch", { name: "展示 Holiday" }));
  fireEvent.change(screen.getByLabelText("预览市场"), { target: { value: "TH" } });
  expect(await screen.findByRole("alert")).toHaveTextContent("已保留草稿");
  expect(screen.queryByRole("region", { name: "前台预览" })).not.toBeInTheDocument();
  expect(screen.queryByText("保存并发布")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("重新读取"));
  expect(await screen.findByLabelText("预览市场")).toHaveValue("TH");
  expect(screen.getByRole("switch", { name: "展示 Holiday" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
});

it("previews collection detail art separately and does not turn navigation into a product grouping", async () => {
  const products = ["Tote", "Sticker"].map((title) => ({
    title,
    handle: title.toLowerCase(),
    series: "merch",
    merch: true,
    status: "sale",
  }));
  const request = vi.fn().mockResolvedValue({
    ...initial,
    products,
    live: [...live, { id: "3", visible: true }],
    pool: pool.map((c) => ({
      ...c,
      heroImage: "/assets/hero/hero-02.jpg",
      items: c.id === "3" ? ["tote"] : [],
    })),
  });
  const { container } = mount(request);
  await screen.findByRole("switch", { name: "展示 Bags" });
  const preview = within(screen.getByRole("region", { name: "前台预览" }));
  fireEvent.click(preview.getByRole("heading", { name: "Bags" }));
  expect(container.querySelector(".sf-hero.large img")).toHaveAttribute(
    "src",
    "http://localhost/assets/hero/hero-02.jpg",
  );
  fireEvent.click(preview.getByText("Tote"));
  expect(preview.queryByText("Sticker")).not.toBeInTheDocument();
  fireEvent.click(preview.getByText("商品分类"));
  fireEvent.click(preview.getByText("Tote"));
  expect(preview.getByText("Sticker")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("switch", { name: "展示 Bags" }));
  expect(preview.queryByText("Bags")).not.toBeInTheDocument();
  expect(preview.getByText("Sticker")).toBeInTheDocument();
});
it("ranks members separately, compares actual global positions, simulates and confirms one collection only", async () => {
  const products = ["Mint", "Bunny", "Sold"].map((title, i) => ({
    id: String(i + 1),
    title,
    handle: title.toLowerCase(),
    series: "princess",
    price: "$30",
    status: i === 2 ? "hold" : "sale",
    merch: false,
  }));
  const data = {
    ...initial,
    products,
    orders: {},
    pool: [{ ...pool[0], items: ["bunny", "sold", "mint"] }, pool[1]],
  };
  const request = vi
    .fn()
    .mockResolvedValueOnce(data)
    .mockResolvedValueOnce({ revision: 1, live: ["1", "2", "3"], previous: [] });
  mount(request);
  fireEvent.click(await screen.findByRole("button", { name: "Princess 商品排序" }));
  const preview = within(screen.getByRole("region", { name: "前台预览" }));
  const names = () => preview.getAllByRole("heading", { level: 4 }).map((h) => h.textContent);
  expect(names()).toEqual(["Bunny", "Mint", "Sold"]);
  fireEvent.change(screen.getByRole("searchbox", { name: "搜索商品" }), {
    target: { value: "mint" },
  });
  expect(screen.getByRole("button", { name: /^本系列\s*02$/ })).toBeEnabled();
  expect(screen.getByRole("button", { name: /^All Products\s*01$/ })).toBeEnabled();
  fireEvent.click(screen.getByLabelText("置顶 Mint"));
  expect(names()).toEqual(["Mint", "Bunny", "Sold"]);
  fireEvent.click(screen.getByText("模拟售罄"));
  expect(names()).toEqual(["Bunny", "Mint", "Sold"]);
  fireEvent.click(preview.getByRole("button", { name: "All Products" }));
  expect(names()).toEqual(["Mint", "Bunny", "Sold"]);
  fireEvent.click(preview.getByRole("button", { name: "首页圆图" }));
  expect(
    preview
      .getAllByRole("link")
      .filter((a) => a.closest(".roster"))
      .map((a) => a.querySelector("span:last-child")?.textContent),
  ).toEqual(["Mint", "Bunny", "Sold"]);
  fireEvent.click(screen.getByRole("button", { name: "保存并发布" }));
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("确认发布"));
  await waitFor(() =>
    expect(request).toHaveBeenLastCalledWith("series/products", {
      collectionId: "1",
      revision: 0,
      market: "US",
      ids: ["1", "2", "3"],
      sources: { "1": "US", "2": "US", "3": "US" },
    }),
  );
  await waitFor(() => expect(screen.getByRole("button", { name: "保存并发布" })).toBeDisabled());
  expect(names()).toEqual(["Mint", "Bunny", "Sold"]);
});

it("recovers the latest order after another publisher wins without discarding navigation edits", async () => {
  const data = {
    ...initial,
    orders: {},
    pool: [{ ...pool[0], items: ["a", "b"] }, pool[1]],
    products: ["a", "b"].map((handle, i) => ({
      id: String(i + 1),
      handle,
      title: handle,
      series: "princess",
      status: "sale",
    })),
  };
  const request = vi
    .fn()
    .mockResolvedValueOnce(data)
    .mockRejectedValueOnce(Object.assign(Error("版本冲突"), { status: 409 }))
    .mockResolvedValueOnce({
      ...data,
      orders: { "1": { revision: 1, live: ["2", "1"], previous: [] } },
    });
  mount(request);
  fireEvent.click(await screen.findByRole("switch", { name: "展示 Holiday" }));
  fireEvent.click(screen.getByLabelText("Princess 商品排序"));
  fireEvent.click(screen.getByLabelText("置顶 b"));
  fireEvent.click(screen.getByText("保存并发布"));
  fireEvent.click(screen.getByText("确认发布"));
  fireEvent.click(await screen.findByText("载入最新版本"));
  fireEvent.click(screen.getByText("确认"));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
  expect(await screen.findByText("已发布")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByLabelText("置顶 b")).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "系列管理" }));
  expect(screen.getByRole("switch", { name: "展示 Holiday" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
});

it("carries the draft across markets, preserves local-only positions and restores defaults without publishing", async () => {
  const data = (market: string, items: string[]) => ({
    ...initial,
    market,
    orders: { "1": { revision: 2, live: ["1", "2", "3"], previous: ["3", "1", "2"] } },
    pool: [{ ...pool[0], items }, pool[1]],
    products: items.map((id) => ({
      id,
      title: "item " + id,
      handle: id,
      series: "princess",
      status: "sale",
    })),
  });
  const request = vi
    .fn()
    .mockResolvedValueOnce(data("US", ["1", "2", "3"]))
    .mockResolvedValueOnce(data("TH", ["1", "3"]))
    .mockResolvedValueOnce(data("US", ["1", "2", "3"]));
  mount(request);
  fireEvent.click(await screen.findByLabelText("Princess 商品排序"));
  fireEvent.change(screen.getByLabelText("预览市场"), { target: { value: "TH" } });
  await waitFor(() => expect(screen.queryByLabelText("item 2 名次")).not.toBeInTheDocument());
  fireEvent.click(screen.getByLabelText("置顶 item 3"));
  fireEvent.change(screen.getByLabelText("预览市场"), { target: { value: "US" } });
  expect(await screen.findByLabelText("item 2 名次")).toHaveValue("02");
  expect(screen.getByLabelText("item 3 名次")).toHaveValue("01");
  fireEvent.change(screen.getByLabelText("选择系列"), { target: { value: "2" } });
  fireEvent.change(screen.getByLabelText("选择系列"), { target: { value: "1" } });
  expect(screen.getByLabelText("item 3 名次")).toHaveValue("01");
  fireEvent.click(screen.getByLabelText("更多操作"));
  fireEvent.click(screen.getByText("恢复 Shopify 顺序"));
  fireEvent.click(screen.getByText("确认"));
  expect(screen.getByLabelText("item 1 名次")).toHaveValue("01");
  fireEvent.click(screen.getByLabelText("撤销上一步"));
  expect(screen.getByLabelText("item 3 名次")).toHaveValue("01");
  expect(request).toHaveBeenCalledTimes(3);
});
