// @vitest-environment node
import { expect, it } from "vitest";
import { testDb } from "@/server/kol/test-db";
import { kolAudit } from "@/server/db/schema";
import { aboutStory } from "@/lib/content/about-story";
import { loadAbout, saveAbout, readPublishedAbout } from "./store";

it("uses exact originals and atomically publishes a persistent private draft with version checks", () => {
  const db = testDb(),
    first = loadAbout(db);
  expect(first.live.about).toEqual(aboutStory.about);
  expect(first.live.story).toEqual(aboutStory.story);
  expect(first.live.looks).toHaveLength(25);
  const content = first.draft;
  content.about.title = "Updated";
  content.show.creator = false;
  content.story.reflections.reverse();
  content.looks.reverse();
  content.sketches.pop();
  const draft = saveAbout(db, { version: 0, content }, "draft", "editor");
  expect(draft.revision).toBe(0);
  expect(loadAbout(db).draft).toEqual(content);
  expect(readPublishedAbout(db)).toEqual(first.live);
  expect(() => saveAbout(db, { version: 0, content }, "publish", "editor")).toThrow(
    "about_changed",
  );
  const published = saveAbout(db, { version: 1, content }, "publish", "editor");
  expect(published.revision).toBe(1);
  expect(readPublishedAbout(db)).toEqual(content);
  expect(db.select().from(kolAudit).all()).toHaveLength(2);
  expect(JSON.stringify(db.select().from(kolAudit).all())).not.toContain("Updated");
  saveAbout(db, { version: 2, content: first.live }, "publish", "editor");
  expect(readPublishedAbout(db)).toEqual(first.live);
});
it("rejects unsafe links, broken media and hidden destinations without overwriting current values", () => {
  const db = testDb(),
    { draft: content } = loadAbout(db);
  const publish = () => saveAbout(db, { version: 0, content }, "publish", "editor");
  for (const href of [
    "javascript:alert(1)",
    "//evil.test",
    "https://me:pass@example.org",
    "/our-story#unknown",
    "/our-story#the-creator",
  ]) {
    content.show.creator = false;
    content.links.target = href;
    expect(publish).toThrow();
  }
  content.links.target = "https://isoffy.com";
  content.looks[0].src = "/api/about-media/" + "f".repeat(64);
  expect(publish).toThrow("about_image_missing");
  content.looks[0].src = "https://example.org/image.png";
  expect(publish).toThrow();
  expect(loadAbout(db).version).toBe(0);
});
