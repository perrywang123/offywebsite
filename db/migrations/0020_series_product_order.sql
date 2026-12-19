CREATE TABLE `series_product_order` (
  `collection_id` text PRIMARY KEY NOT NULL,
  `revision` integer NOT NULL,
  `live` text NOT NULL,
  `previous` text
);
