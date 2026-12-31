import { and, count, eq, gte, inArray, lte, not, sql } from "drizzle-orm";
import { env } from "@/lib/env";
import { metaEvents as events } from "../db/schema";
import { canRun } from "../isolation/role";
import type { Db } from "../kol/db";
import { labelledTest } from "./filters";

const unconfirmed = { state: "unconfirmed" } as const;

/** Only the sender can report its configuration. The admin sees receipts, never credentials. */
export function readRemoteSender(db: Db, now: number) {
  if (canRun("capi")) return null;
  if (env.OFFY_RUNTIME_ROLE !== "admin" || env.OFFY_SPLIT_ADMIN !== "true") return unconfirmed;
  try {
    return db.transaction((tx) => {
      // The receiver advances caught_up only when it has consumed the advertised head.
      const peer = tx
        .select({ syncedAt: sql<number>`caught_up` })
        .from(sql`split_peer`)
        .where(
          sql`id=1 AND permit='active' AND caught_up=heartbeat AND heartbeat BETWEEN ${now - 60000} AND ${now}`,
        )
        .get();
      if (!peer) return unconfirmed;
      const receipt = and(
        eq(events.status, "sent"),
        gte(events.sentAt, events.createdAt),
        lte(events.sentAt, now),
      );
      const counts = tx
        .select({
          total: count(),
          sent: sql<number>`count(*) filter (where ${receipt})`,
          lastReceiptAt: sql<number | null>`max(${events.sentAt}) filter (where ${receipt})`,
          pending: sql<number>`count(*) filter (where ${events.status} in ('pending','sending'))`,
          failed: sql<number>`count(*) filter (where ${events.status}='failed')`,
          unconfigured: sql<number>`count(*) filter (where ${events.status}='unconfigured')`,
        })
        .from(events)
        .where(
          and(
            eq(events.name, "AddToCart"),
            gte(events.createdAt, now - 86400000),
            lte(events.createdAt, now),
            not(labelledTest),
            inArray(events.status, ["sent", "pending", "sending", "failed", "unconfigured"]),
          ),
        )
        .get()!;
      const unverified =
        counts.total - counts.sent - counts.pending - counts.failed - counts.unconfigured;
      return { state: "synced" as const, syncedAt: peer.syncedAt, ...counts, unverified };
    });
  } catch {
    // Missing replica metadata must not take the rest of the report offline.
    return unconfirmed;
  }
}
