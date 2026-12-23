CREATE TABLE `about_content` (
  `id` integer PRIMARY KEY NOT NULL,
  `version` integer NOT NULL,
  `revision` integer NOT NULL,
  `draft` text NOT NULL,
  `live` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `about_images` (
  `id` text PRIMARY KEY NOT NULL,
  `bytes` blob NOT NULL,
  `width` integer NOT NULL,
  `height` integer NOT NULL,
  `published` integer DEFAULT false NOT NULL
);
