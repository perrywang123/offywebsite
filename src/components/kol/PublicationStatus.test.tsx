import { it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { PublicationStatus } from "./PublicationStatus";
it.each([
  ["pending", "待主站生效"],
  ["failed", "发布失败"],
  ["active", "已生效"],
  ["restored", "已回退"],
])("shows the verified publication state %s", async (state, label) => {
  render(<PublicationStatus read={vi.fn(async () => ({ state, version: 2, overdue: false }))} />);
  expect(await screen.findByRole("status")).toHaveTextContent(label);
});
it("warns when the split storefront heartbeat has expired", async () => {
  render(
    <PublicationStatus read={async () => ({ state: "unconfirmed", version: 5, overdue: true })} />,
  );
  expect(await screen.findByRole("status")).toHaveTextContent("主站回执已超时");
});
