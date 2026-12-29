-- Opt-in operational marker. Installed under a single transaction with the table triggers.
-- Not a Drizzle application migration. No row data or custom functions in the write path.
CREATE TABLE offy_live_clock (
  id INTEGER PRIMARY KEY CHECK(id=1),
  source TEXT NOT NULL CHECK(length(source)=32),
  seq INTEGER NOT NULL CHECK(seq>=0)
)
