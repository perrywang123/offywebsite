import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProductPriorityEditor } from "./ProductPriorityEditor";
const products = ["MINT", "NEON", "GIFT"].map((title, i) => ({
  title,
  id: String(i + 1),
  handle: title,
  series: "Dolls",
  currency: "USD",
  status: i === 1 ? "pre" : "sale",
  gift: i === 2,
  price: "$45.90",
}));
const initial = { revision: 0, live: [], previous: null, market: "US", products };
const showModal = HTMLDialogElement.prototype.showModal;
afterEach(() => {
  HTMLDialogElement.prototype.showModal = showModal;
  vi.unstubAllGlobals();
  sessionStorage.clear();
});
beforeEach(() => {
  sessionStorage.clear();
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
function mount(
  request: (path: string, body?: unknown, signal?: AbortSignal) => Promise<unknown>,
  expire = vi.fn(),
) {
  return render(
    <ProductPriorityEditor request={request} onSessionExpired={expire} account="local" />,
  );
}
it("keeps edits local until confirmation, prevents simulation writes and shows published order", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(initial)
    .mockResolvedValueOnce({ revision: 1, live: ["2", "1"], previous: [] });
  mount(request);
  expect(await screen.findByText("当前沿用默认顺序")).toBeInTheDocument();
  expect(screen.queryByLabelText("加入主推 GIFT")).toBeNull();
  fireEvent.click(screen.getByLabelText("加入主推 MINT"));
  fireEvent.click(screen.getByLabelText("加入主推 NEON"));
  fireEvent.click(screen.getByLabelText("置顶 NEON"));
  const list = screen.getByRole("list", { name: "主推顺序" });
  expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent("NEON");
  fireEvent.click(screen.getByLabelText("模拟售罄 NEON"));
  expect(within(list).getAllByRole("listitem")[1]).toHaveTextContent("前台第 1 位");
  expect(screen.getByRole("button", { name: "发布排序" })).toBeDisabled();
  fireEvent.click(screen.getByLabelText("恢复可售 NEON"));
  fireEvent.click(screen.getByRole("button", { name: "发布排序" }));
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "确认发布" }));
  await waitFor(() =>
    expect(request).toHaveBeenLastCalledWith("product-priority", {
      revision: 0,
      ids: ["2", "1"],
      sources: { "1": "US", "2": "US" },
    }),
  );
  expect(await screen.findByRole("button", { name: "已发布" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
it("preserves draft after conflict and handles session expiry", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(initial)
    .mockRejectedValueOnce(Object.assign(Error("版本冲突"), { status: 409 }))
    .mockRejectedValueOnce({ status: 401 });
  const expire = vi.fn();
  mount(request, expire);
  fireEvent.click(await screen.findByLabelText("加入主推 MINT"));
  fireEvent.click(screen.getByRole("button", { name: "发布排序" }));
  fireEvent.click(screen.getByRole("button", { name: "确认发布" }));
  fireEvent.click(await screen.findByText("载入最新版本"));
  await waitFor(() => expect(expire).toHaveBeenCalled());
});
it("keeps shared ranks when changing market and keeps restore and undo local", async () => {
  const published = { ...initial, revision: 2, live: ["1", "2"], previous: ["2"] };
  const request = vi
    .fn()
    .mockResolvedValueOnce(published)
    .mockResolvedValueOnce({
      ...published,
      market: "HK",
      products: products.slice(1),
    });
  mount(request);
  const rank = await screen.findByLabelText("NEON 主推名次");
  fireEvent.change(rank, { target: { value: "1" } });
  fireEvent.blur(rank);
  expect(screen.getByLabelText("MINT 主推名次")).toHaveValue("2");
  fireEvent.click(screen.getByLabelText("撤销上一步"));
  expect(screen.getByLabelText("MINT 主推名次")).toHaveValue("1");
  fireEvent.change(screen.getByLabelText("预览市场"), { target: { value: "HK" } });
  expect(await screen.findByText(/本市场不可见/)).toBeInTheDocument();
  expect(screen.getByLabelText("NEON 主推名次")).toHaveValue("2");
  expect(screen.getByText("前台第 1 位")).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("更多操作"));
  fireEvent.click(screen.getByText("恢复上一版到草稿"));
  expect(screen.getByLabelText("NEON 主推名次")).toHaveValue("1");
  expect(screen.queryByLabelText("MINT 主推名次")).toBeNull();
  expect(request.mock.calls.map(([path, body]) => [path, body])).toEqual([
    ["product-priority?market=US", undefined],
    ["product-priority?market=HK", undefined],
  ]);
});
