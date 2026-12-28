CREATE TABLE `meta_daily_volumes` (
  `day` text PRIMARY KEY NOT NULL,
  `views` integer DEFAULT 0 NOT NULL,
  `products` integer DEFAULT 0 NOT NULL,
  `carts` integer DEFAULT 0 NOT NULL,
  `checkouts` integer DEFAULT 0 NOT NULL,
  `removed_views` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `meta_event_attempt_idx` ON `meta_events` (`attempt_id`) WHERE `attempt_id` IS NOT NULL;
