CREATE TABLE tt_rooms (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('random','code')),
  code TEXT,
  waiting_key TEXT UNIQUE,
  phase TEXT NOT NULL CHECK (phase IN ('queued','matched','left')),
  p1 TEXT NOT NULL,
  p2 TEXT,
  seen1 INTEGER NOT NULL,
  seen2 INTEGER,
  closed_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1,
  state TEXT NOT NULL
);
CREATE INDEX tt_rooms_p1 ON tt_rooms(p1, phase);
CREATE INDEX tt_rooms_p2 ON tt_rooms(p2, phase);
CREATE INDEX tt_rooms_waiting_age ON tt_rooms(seen1) WHERE phase='queued';
CREATE INDEX tt_rooms_active_first_age ON tt_rooms(seen1) WHERE phase='matched';
CREATE INDEX tt_rooms_active_second_age ON tt_rooms(seen2) WHERE phase='matched';
CREATE INDEX tt_rooms_closed_age ON tt_rooms(closed_at) WHERE phase='left';

CREATE TABLE tt_players (
  id TEXT PRIMARY KEY,
  handle TEXT COLLATE NOCASE UNIQUE,
  practice INTEGER NOT NULL DEFAULT 0 CHECK (practice IN (0,1)),
  room_id TEXT REFERENCES tt_rooms(id) ON DELETE SET NULL,
  last_seen INTEGER NOT NULL
);
CREATE INDEX tt_players_room ON tt_players(room_id);
CREATE INDEX tt_players_guest_age ON tt_players(last_seen) WHERE handle IS NULL;

CREATE TABLE tt_results (
  room_id TEXT NOT NULL,
  round_no INTEGER NOT NULL,
  player1 TEXT NOT NULL REFERENCES tt_players(id),
  player2 TEXT NOT NULL REFERENCES tt_players(id),
  winner TEXT REFERENCES tt_players(id),
  finished_at INTEGER NOT NULL,
  PRIMARY KEY(room_id, round_no)
);
CREATE INDEX tt_results_p1 ON tt_results(player1);
CREATE INDEX tt_results_p2 ON tt_results(player2);
