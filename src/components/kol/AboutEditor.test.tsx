import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { defaultAbout } from "@/lib/content/about-config";
vi.mock("@/i18n/navigation", () => ({ Link: "a" }));
import { AboutEditor } from "./AboutEditor";
it("edits without publishing, saves a draft and compares it with the original", async () => {
  const saved = { draft: defaultAbout(), live: defaultAbout(), revision: 0, version: 0 };
  const request = vi
    .fn()
    .mockResolvedValueOnce(saved)
    .mockImplementation(async (_path, { content }) => ({ ...saved, draft: content, version: 1 }));
  render(<AboutEditor request={request} siteUrl="https://offy.test" onSessionExpired={vi.fn()} />);
  fireEvent.change(await screen.findByLabelText("主标题"), { target: { value: "New intro" } });
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "保存草稿" }));
  await waitFor(() =>
    expect(request).toHaveBeenCalledWith(
      "about/draft",
      expect.objectContaining({
        version: 0,
        content: expect.objectContaining({
          about: expect.objectContaining({ title: "New intro" }),
        }),
      }),
    ),
  );
  expect(saved.live.about.title).not.toBe("New intro");
  fireEvent.click(screen.getByRole("button", { name: "Our Story" }));
  fireEvent.click(screen.getByRole("button", { name: "角色图集" }));
  expect(screen.getByRole("button", { name: "角色25" })).toBeInTheDocument();
});
