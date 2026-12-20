import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  defaultProductDetailContent,
  type ProductDetailContentVersion,
} from "@/lib/product-detail-content";
import { ProductDetailEditor } from "./ProductDetailEditor";

it("lets operators hide guides or switch to custom guides and set specs to hidden/expanded", async () => {
  const initial: ProductDetailContentVersion = {
    revision: 1,
    content: defaultProductDetailContent(),
  };
  const request = vi.fn(async (_path: string, body?: unknown) =>
    body ? { ...(body as ProductDetailContentVersion), revision: 2 } : initial,
  );

  render(
    <ProductDetailEditor
      siteUrl="https://offy.test"
      request={request}
      onSessionExpired={vi.fn()}
    />,
  );

  // Tab 1: Guides
  const enableGuides = await screen.findByLabelText("展示规格图模块");
  expect(enableGuides).toBeChecked();
  fireEvent.click(enableGuides);
  expect(enableGuides).not.toBeChecked();

  // Switch to Tab 2: Specs disclosure
  fireEvent.click(screen.getByRole("button", { name: "规格与运费段落" }));
  fireEvent.click(screen.getByRole("radio", { name: /展示 · 默认展开/ }));
  fireEvent.change(screen.getByLabelText("段落标题"), {
    target: { value: "Sizing & Worldwide Shipping" },
  });

  // Hide the first spec row and add a new custom row
  const firstRow = within(screen.getByRole("region", { name: "条目 1" }));
  fireEvent.click(firstRow.getByLabelText("展示"));
  fireEvent.click(screen.getByRole("button", { name: "新增条目" }));
  const addedRow = within(screen.getByRole("region", { name: "条目 5" }));
  fireEvent.change(addedRow.getByLabelText("条目名称"), { target: { value: "Packaging" } });
  fireEvent.change(addedRow.getByLabelText("条目说明"), {
    target: { value: "Arrives in an OFFY gift box." },
  });

  fireEvent.click(screen.getByRole("button", { name: "保存并发布" }));
  await screen.findByText("已发布，刷新商品详情页即可查看。");

  const sent = request.mock.calls[1][1] as ProductDetailContentVersion;
  expect(sent.revision).toBe(1);
  expect(sent.content.guides.enabled).toBe(false);
  expect(sent.content.specs.display).toBe("expanded");
  expect(sent.content.specs.heading).toBe("Sizing & Worldwide Shipping");
  expect(sent.content.specs.items[0].enabled).toBe(false);
  expect(sent.content.specs.items[4]).toMatchObject({
    label: "Packaging",
    body: "Arrives in an OFFY gift box.",
    enabled: true,
  });
});

it("blocks publishing custom guide mode with missing image URLs and shows validation alert", async () => {
  const initial: ProductDetailContentVersion = {
    revision: 0,
    content: defaultProductDetailContent(),
  };
  const request = vi.fn(async () => initial);

  render(
    <ProductDetailEditor
      siteUrl="https://offy.test"
      request={request}
      onSessionExpired={vi.fn()}
    />,
  );

  fireEvent.click(await screen.findByRole("radio", { name: /使用后台统一规格图/ }));
  fireEvent.click(screen.getByRole("button", { name: "保存并发布" }));
  expect(screen.getByRole("alert")).toHaveTextContent(/请上传图片/);
  expect(request).toHaveBeenCalledTimes(1);
});

it("supports hiding the specs block, resetting defaults, and recovering from a 409 conflict", async () => {
  const v1: ProductDetailContentVersion = {
    revision: 1,
    content: defaultProductDetailContent(),
  };
  const v2: ProductDetailContentVersion = {
    revision: 2,
    content: {
      ...defaultProductDetailContent(),
      specs: { ...defaultProductDetailContent().specs, display: "hidden" },
    },
  };
  let call = 0;
  const request = vi.fn(async (_path: string, body?: unknown) => {
    call += 1;
    if (!body) return call === 1 ? v1 : v2;
    const conflictError = Object.assign(new Error("product_detail_changed"), { status: 409 });
    throw conflictError;
  });

  render(
    <ProductDetailEditor
      siteUrl="https://offy.test"
      request={request}
      onSessionExpired={vi.fn()}
    />,
  );

  await screen.findByLabelText("展示规格图模块");
  fireEvent.click(screen.getByRole("button", { name: "规格与运费段落" }));
  fireEvent.click(screen.getByRole("radio", { name: /不展示/ }));
  expect(screen.queryByLabelText("段落标题")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "保存并发布" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("product_detail_changed");
  fireEvent.click(screen.getByRole("button", { name: "重新读取线上版本" }));
  await screen.findByText("已发布版本 v2");

  // Restore defaults brings back collapsed mode + 4 rows in draft
  fireEvent.click(screen.getByRole("button", { name: "恢复官方默认文案" }));
  expect(screen.getByLabelText("段落标题")).toHaveValue("Details, sizing & shipping");
});
