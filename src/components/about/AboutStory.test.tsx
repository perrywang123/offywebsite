import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { defaultAbout } from "@/lib/content/about-config";
import { AboutLanding, OffyStory } from "./AboutStory";
vi.mock("@/i18n/navigation", () => ({ Link: "a" }));
it("renders edited sections, links and alternate text, retaining both return links", () => {
  const content = defaultAbout();
  content.about.title = "New invitation";
  content.show.pair = false;
  content.links.target = "/our-story#offys-world";
  content.links.back = "Return";
  content.show.quote = false;
  content.show.reflection = false;
  content.looks.reverse();
  content.sketches.pop();
  const { container } = render(
    <>
      <AboutLanding content={content} />
      <OffyStory content={content} />
    </>,
  );
  expect(screen.getByText("New invitation")).toBeVisible();
  expect(screen.getByText(content.about.cta)).toHaveAttribute("href", content.links.target);
  expect(container.querySelector("[data-about-landing] img,blockquote,#gias-own-words")).toBeNull();
  expect(container.querySelectorAll("[data-story-sketch]")).toHaveLength(3);
  expect(container.querySelector("[data-collection-look] img")).toHaveAttribute(
    "alt",
    "OFFY character design 25",
  );
  expect(screen.getAllByRole("link", { name: "Return" })).toHaveLength(2);
});
