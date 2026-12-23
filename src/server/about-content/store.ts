import { cache } from "react";
import { eq, inArray } from "drizzle-orm";
import {
  aboutSchema,
  aboutEditSchema,
  defaultAbout,
  aboutMediaPrefix,
  type AboutState,
} from "@/lib/content/about-config";
import { getDb } from "@/server/db/client";
import { aboutContent, aboutImages } from "@/server/db/schema";
import { AccessError } from "@/server/kol/auth";
import { audit } from "@/server/kol/core";
import type { Db } from "@/server/kol/db";

export function loadAbout(db: Db): AboutState {
  const row = db.select().from(aboutContent).where(eq(aboutContent.id, 1)).get();
  return row
    ? {
        version: row.version,
        revision: row.revision,
        live: aboutSchema.parse(row.live),
        draft: aboutSchema.parse(row.draft),
      }
    : { version: 0, revision: 0, live: defaultAbout(), draft: defaultAbout() };
}
export function readPublishedAbout(db: Db) {
  const row = db
    .select({ live: aboutContent.live })
    .from(aboutContent)
    .where(eq(aboutContent.id, 1))
    .get();
  return row ? aboutSchema.parse(row.live) : defaultAbout();
}
export const publishedAbout = cache(() => {
  try {
    return readPublishedAbout(getDb());
  } catch {
    console.warn("[about] Published content unavailable, using original brand copy");
    return defaultAbout();
  }
});
export function saveAbout(
  db: Db,
  input: unknown,
  mode: "draft" | "publish",
  adminId: string,
): AboutState {
  const { version, content } = aboutEditSchema.parse(input);
  const publish = mode === "publish";
  const pictures = [...Object.values(content.art), ...content.sketches, ...content.looks].filter(
    (p) => p.src.startsWith(aboutMediaPrefix),
  );
  const ids = [...new Set(pictures.map((p) => p.src.slice(aboutMediaPrefix.length)))];
  return db.transaction(
    (tx) => {
      const current = loadAbout(tx);
      if (current.version !== version) throw new AccessError("about_changed", 409);
      if (ids.length) {
        const records = tx
          .select({ id: aboutImages.id, width: aboutImages.width, height: aboutImages.height })
          .from(aboutImages)
          .where(inArray(aboutImages.id, ids))
          .all();
        const known = new Map(records.map((p) => [aboutMediaPrefix + p.id, p]));
        for (const pic of pictures) {
          const stored = known.get(pic.src);
          if (stored?.width !== pic.width || stored.height !== pic.height)
            throw new AccessError("about_image_missing", 400);
        }
        if (publish)
          tx.update(aboutImages).set({ published: true }).where(inArray(aboutImages.id, ids)).run();
      }
      const next = {
        version: version + 1,
        revision: current.revision + Number(publish),
        draft: content,
        live: publish ? content : current.live,
      };
      tx.insert(aboutContent)
        .values({ id: 1, ...next })
        .onConflictDoUpdate({ target: aboutContent.id, set: next })
        .run();
      audit(tx, adminId, "about." + mode, "1", { revision: next.revision, version: next.version });
      return next;
    },
    { behavior: "immediate" },
  );
}
