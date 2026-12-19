CREATE TABLE `product_priority` (
  `id` integer PRIMARY KEY NOT NULL,
  `revision` integer NOT NULL,
  `live` text NOT NULL,
  `previous` text
);
