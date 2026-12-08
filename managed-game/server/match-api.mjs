// Same-origin, server-authoritative transport for the existing TikiTakaLoL board.
// Each request may run in a different Worker isolate. All shared state lives in D1.
const REGIONS = [
  'Ionia',
  'Demacia',
  'Piltover',
  'Noxus',
  'Void',
  'Darkin',
  'Zaun',
  'Bilgewater',
  'Freljord',
  'ShadowIsles',
  'Shurima',
  'Ixtal',
  'Targon',
  'BandleCity',
  '?',
];
const LANES = ['Toplane', 'Midlane', 'Botlane', 'Support', 'Jungle'];
const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
const SECOND = 1000;
const ROOM_LEASE = 120 * SECOND;
const QUEUE_LEASE = 90 * SECOND;
const HEARTBEAT = 20 * SECOND;
const CLOSED_TTL = 15 * 60 * SECOND;
const GUEST_TTL = 7 * 24 * 60 * 60 * SECOND;
const MAX_BODY_BYTES = 2048;
const PLAYER_QUERY = `
  SELECT p.id AS self, p.handle AS self_handle, p.last_seen AS self_seen, r.*,
         a.handle AS handle1, b.handle AS handle2, a.practice AS practice1, b.practice AS practice2
    FROM tt_players p
    LEFT JOIN tt_rooms r ON r.id=p.room_id
    LEFT JOIN tt_players a ON a.id=r.p1
    LEFT JOIN tt_players b ON b.id=r.p2
   WHERE p.id=?`;

class GameError extends Error {
  constructor(status, message, state) {
    super(message);
    this.status = status;
    this.state = state;
  }
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function readJson(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || ''))
    throw new GameError(415, 'Use an application/json request.');
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES)
    throw new GameError(413, 'Request is too large.');
  const reader = request.body?.getReader();
  if (!reader) throw new GameError(400, 'A JSON object is required.');
  const decoder = new TextDecoder();
  let bytes = 0,
    text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new GameError(413, 'Request is too large.');
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const value = JSON.parse(text + decoder.decode());
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    /* Hand malformed JSON back as an ordinary input error. */
  }
  throw new GameError(400, 'A JSON object is required.');
}

function hex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
async function keyFor(token) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))));
}
async function playerKey(request) {
  const match = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('Authorization') || '');
  if (!match) throw new GameError(401, 'Start or restore your player session.');
  return keyFor(match[1]);
}
function handleOf(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_ -]{1,19}$/.test(value.trim()))
    throw new GameError(
      400,
      'Use 2–20 letters, numbers, spaces, underscores or hyphens for your public name.'
    );
  return value.trim();
}

function newGame(round = 1, xSeat = null) {
  const randomInt = (max) => {
    const draw = new Uint32Array(1);
    // Rejection sampling keeps every index equally likely.
    const limit = 0x100000000 - (0x100000000 % max);
    do {
      crypto.getRandomValues(draw);
    } while (draw[0] >= limit);
    return draw[0] % max;
  };
  const three = (source) => {
    const pool = [...source];
    return Array.from({ length: 3 }, () => pool.splice(randomInt(pool.length), 1)[0]);
  };
  return {
    round,
    ply: 0,
    xSeat: xSeat ?? randomInt(2) + 1,
    regions: three(REGIONS),
    lanes: three(LANES),
    currentPlayer: 'X',
    board: Array(9).fill(''),
    champions: Array(9).fill(''),
    outcome: null,
    selection: -1,
    rematchVotes: { X: false, O: false },
  };
}
const flip = (p) => (p === 'X' ? 'O' : 'X');
function boardOutcome(board) {
  for (const [a, b, c] of LINES)
    if (board[a] && board[a] === board[b] && board[b] === board[c]) return board[a];
  return board.includes('') ? null : 'draw';
}
function answerIndex(data) {
  const index = new Map();
  for (const [name, entries] of Object.entries(data.championData ?? data)) {
    for (const { region, lane } of entries) {
      if (!LANES.includes(lane)) continue;
      const key = (String(region).toLowerCase() === 'unknown' ? '?' : region) + '|' + lane;
      if (!index.has(key)) index.set(key, new Map());
      index.get(key).set(name.toLowerCase(), name);
    }
  }
  return index;
}

async function reap(db, now) {
  await db.batch([
    db.prepare("DELETE FROM tt_rooms WHERE phase='queued' AND seen1<=?").bind(now - QUEUE_LEASE),
    db
      .prepare(
        `UPDATE tt_rooms SET phase='left', closed_at=?, version=version+1
      WHERE phase='matched' AND (seen1<=? OR seen2<=?)`
      )
      .bind(now, now - ROOM_LEASE, now - ROOM_LEASE),
    db.prepare("DELETE FROM tt_rooms WHERE phase='left' AND closed_at<=?").bind(now - CLOSED_TTL),
    db
      .prepare('DELETE FROM tt_players WHERE handle IS NULL AND room_id IS NULL AND last_seen<=?')
      .bind(now - GUEST_TTL),
  ]);
}

async function readPlayer(db, key, now) {
  const fetchPlayer = () => db.prepare(PLAYER_QUERY).bind(key).first();
  let row = await fetchPlayer();
  if (!row) throw new GameError(401, 'Your session expired. Start a new session.');
  if (
    (row.phase === 'queued' && row.seen1 <= now - QUEUE_LEASE) ||
    (row.phase === 'matched' && Math.min(row.seen1, row.seen2) <= now - ROOM_LEASE) ||
    (row.phase === 'left' && row.closed_at <= now - CLOSED_TTL)
  ) {
    await reap(db, now);
    row = await fetchPlayer();
    if (!row) throw new GameError(401, 'Your session expired. Start a new session.');
  }
  const heartbeat = [];
  if (row.self_seen <= now - HEARTBEAT) {
    heartbeat.push(
      db
        .prepare('UPDATE tt_players SET last_seen=? WHERE id=? AND last_seen<=?')
        .bind(now, key, now - HEARTBEAT)
    );
  }
  if (row.phase === 'matched' || row.phase === 'queued') {
    const seenColumn = row.self === row.p1 ? 'seen1' : 'seen2';
    if (row[seenColumn] <= now - HEARTBEAT)
      heartbeat.push(
        db
          .prepare('UPDATE tt_rooms SET ' + seenColumn + '=? WHERE id=? AND ' + seenColumn + '<=?')
          .bind(now, row.id, now - HEARTBEAT)
      );
  }
  if (heartbeat.length) await db.batch(heartbeat);
  return row;
}

function snapshot(r) {
  const base = { status: 'idle', handle: r.self_handle ?? '', revision: 0 };
  if (!r.id) return base;
  const common = { ...base, roomId: r.id, revision: r.version, code: r.code ?? '' };
  if (r.phase === 'queued') return { ...common, status: 'queued' };
  const s = JSON.parse(r.state);
  const seat = r.self === r.p1 ? 1 : 2;
  const symbol = s.xSeat === seat ? 'X' : 'O';
  return {
    ...common,
    status: r.phase === 'left' ? 'opponent_left' : 'matched',
    symbol,
    round: s.round,
    ply: s.ply,
    regions: s.regions,
    lanes: s.lanes,
    board: s.board,
    champions: s.champions,
    currentPlayer: s.currentPlayer,
    outcome: s.outcome,
    rematchVotes: s.rematchVotes,
    opponentSelectedCell: s.currentPlayer !== symbol ? s.selection : -1,
    opponentHandle: (seat === 1 ? r.handle2 : r.handle1) || '',
    ranked: Boolean(r.kind === 'random' && r.handle1 && r.handle2 && !r.practice1 && !r.practice2),
  };
}

async function startSession(db, now, body) {
  const handle = handleOf(body.handle);
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const key = await keyFor(token);
  await reap(db, now);
  const created = await db
    .prepare(
      `INSERT INTO tt_players(id,handle,practice,last_seen)
    VALUES (?,?,?,?) ON CONFLICT(handle) DO NOTHING`
    )
    .bind(key, handle, body.practice === true ? 1 : 0, now)
    .run();
  if (!created.meta.changes)
    throw new GameError(409, 'That public name is taken. Pick another or play as a guest.');
  return json({ token, state: { status: 'idle', handle: handle ?? '', revision: 0 } }, 201);
}

async function join(db, key, now, body) {
  const kind = body.type === 'join_random' ? 'random' : 'code';
  const code = kind === 'code' && typeof body.code === 'string' ? body.code.trim().toLowerCase() : '';
  if (kind === 'code' && (!code || code.length > 32 || /[\u0000-\u001f\u007f]/.test(code)))
    throw new GameError(400, 'Enter a match code of 1–32 characters.');
  await reap(db, now);
  const old = await readPlayer(db, key, now);
  if (old.phase === 'matched' || old.phase === 'queued') return snapshot(old);
  // The UNIQUE waiting slot pairs two joiners atomically. The player's room
  // pointer changes in the very same D1 transaction, including duplicate joins.
  await db.batch([
    db
      .prepare(
        `UPDATE tt_players SET room_id=NULL WHERE id=?
      AND EXISTS(SELECT 1 FROM tt_rooms WHERE id=tt_players.room_id AND phase='left')`
      )
      .bind(key),
    db
      .prepare(
        `INSERT INTO tt_rooms(id,kind,code,waiting_key,phase,p1,seen1,state)
      SELECT ?,?,?,?,'queued',id,?,? FROM tt_players WHERE id=? AND room_id IS NULL
      ON CONFLICT(waiting_key) DO UPDATE SET p2=excluded.p1,seen2=excluded.seen1,
        waiting_key=NULL,phase='matched',version=tt_rooms.version+1
        WHERE tt_rooms.p1<>excluded.p1 AND tt_rooms.phase='queued'`
      )
      .bind(crypto.randomUUID(), kind, code || null, kind + ':' + code, now, JSON.stringify(newGame()), key),
    db
      .prepare(
        `UPDATE tt_players SET room_id=(SELECT id FROM tt_rooms
      WHERE phase IN ('queued','matched') AND (p1=? OR p2=?) LIMIT 1), last_seen=?
      WHERE id=? AND room_id IS NULL`
      )
      .bind(key, key, now, key),
  ]);
  return snapshot(await readPlayer(db, key, now));
}

async function leave(db, row, body, now) {
  if (!row.id) return snapshot(row);
  if (body.roomId !== row.id) throw new GameError(409, 'This is a different room.', snapshot(row));
  await db.batch([
    db.prepare("DELETE FROM tt_rooms WHERE id=? AND phase='queued' AND p1=?").bind(row.id, row.self),
    db
      .prepare(
        `UPDATE tt_rooms SET phase='left', closed_at=?,version=version+1 WHERE id=?
      AND phase='matched' AND (p1=? OR p2=?)`
      )
      .bind(now, row.id, row.self, row.self),
    db.prepare('UPDATE tt_players SET room_id=NULL WHERE id=? AND room_id=?').bind(row.self, row.id),
  ]);
  return snapshot(await readPlayer(db, row.self, now));
}

function updateGame(s, symbol, body, answers, current) {
  const conflict = (message) => {
    throw new GameError(409, message, current);
  };
  if (body.round !== s.round) conflict('This round has changed.');
  if (body.type === 'rematch_request') {
    if (!s.outcome) conflict('Finish this round before starting a rematch.');
    if (s.rematchVotes[symbol]) return null;
    s.rematchVotes[symbol] = true;
    if (s.rematchVotes.X && s.rematchVotes.O) return newGame(s.round + 1, 3 - s.xSeat);
    return s;
  }
  if (s.outcome) conflict('This round is over.');
  if (body.ply !== s.ply) conflict('The turn has changed.');
  if (symbol !== s.currentPlayer) conflict('It is your opponent’s turn.');
  if (body.type === 'turn_pass') {
    s.selection = -1;
    s.currentPlayer = flip(symbol);
    s.ply++;
    return s;
  }
  const idx = body.cellIndex;
  if (body.type === 'opponent_selecting' && idx === -1) {
    if (s.selection === -1) return null;
    s.selection = -1;
    return s;
  }
  if (!Number.isInteger(idx) || idx < 0 || idx > 8)
    throw new GameError(400, 'Choose a square on the board.', current);
  if (s.board[idx]) conflict('This square has already been claimed.');
  if (body.type === 'opponent_selecting') {
    if (s.selection === idx) return null;
    s.selection = idx;
    return s;
  }
  if (typeof body.champion !== 'string' || body.champion.length > 80)
    throw new GameError(400, 'Enter a champion name, or an empty string for a free square.', current);
  const group = answers.get(s.regions[idx % 3] + '|' + s.lanes[Math.floor(idx / 3)]);
  const input = body.champion.trim();
  const canonical = group?.get(input.toLowerCase());
  // Empty intersections award the square exactly as in the original game.
  if (canonical || (!group?.size && input === '')) {
    s.board[idx] = symbol;
    s.champions[idx] = canonical ?? '';
    s.outcome = boardOutcome(s.board);
  }
  // An incorrect answer consumes the turn, including a fabricated auto-claim.
  s.currentPlayer = flip(symbol);
  s.ply++;
  s.selection = -1;
  return s;
}

const SCORE_SQL = `INSERT OR IGNORE INTO tt_results(room_id,round_no,player1,player2,winner,finished_at)
  SELECT r.id,json_extract(r.state,'$.round'),r.p1,r.p2,
     CASE json_extract(r.state,'$.outcome')
       WHEN 'X' THEN CASE json_extract(r.state,'$.xSeat') WHEN 1 THEN r.p1 ELSE r.p2 END
       WHEN 'O' THEN CASE json_extract(r.state,'$.xSeat') WHEN 1 THEN r.p2 ELSE r.p1 END END,?
    FROM tt_rooms r JOIN tt_players a ON a.id=r.p1 JOIN tt_players b ON b.id=r.p2
   WHERE r.id=? AND r.phase='matched' AND r.kind='random'
     AND a.handle IS NOT NULL AND b.handle IS NOT NULL AND a.practice=0 AND b.practice=0
     AND json_extract(r.state,'$.round')=? AND json_extract(r.state,'$.outcome') IN ('X','O','draw')`;

async function act(db, key, now, body, answers) {
  if (body.type === 'join_random' || body.type === 'join_code') return join(db, key, now, body);
  if (!['leave', 'move', 'turn_pass', 'opponent_selecting', 'rematch_request'].includes(body.type))
    throw new GameError(400, 'Unknown game action.');
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await readPlayer(db, key, now);
    if (body.type === 'leave') return leave(db, row, body, now);
    const current = snapshot(row);
    if (row.phase !== 'matched' || body.roomId !== row.id)
      throw new GameError(409, 'This match is no longer active.', current);
    const changed = updateGame(JSON.parse(row.state), current.symbol, body, answers, current);
    if (!changed) return current;
    const writes = [
      db
        .prepare(
          `UPDATE tt_rooms SET state=?,version=version+1
      WHERE id=? AND phase='matched' AND version=?`
        )
        .bind(JSON.stringify(changed), row.id, row.version),
    ];
    if (changed.outcome) writes.push(db.prepare(SCORE_SQL).bind(now, row.id, changed.round));
    const [updated] = await db.batch(writes);
    if (updated.meta.changes) return snapshot(await readPlayer(db, key, now));
  }
  throw new GameError(409, 'The board changed. Try again.', snapshot(await readPlayer(db, key, now)));
}

const LEADERS_SQL = `WITH outcomes AS (
  SELECT player1 AS id, winner IS player1 AS win, winner IS NULL AS draw FROM tt_results
  UNION ALL
  SELECT player2 AS id, winner IS player2 AS win, winner IS NULL AS draw FROM tt_results)
  SELECT p.handle, SUM(o.win) AS wins, SUM(o.draw) AS draws,
         COUNT(*)-SUM(o.win)-SUM(o.draw) AS losses, COUNT(*) AS played
    FROM outcomes o JOIN tt_players p ON p.id=o.id GROUP BY p.id,p.handle
    ORDER BY wins DESC,draws DESC,losses ASC,p.handle COLLATE NOCASE LIMIT 50`;

export function makeMatchApi(championData, { clock = Date.now } = {}) {
  const answers = answerIndex(championData);
  return async function handle(request, env) {
    const path = new URL(request.url).pathname;
    const routes = {
      '/api/session': 'POST',
      '/api/state': 'GET',
      '/api/action': 'POST',
      '/api/leaderboard': 'GET',
    };
    if (!Object.hasOwn(routes, path)) return json({ error: 'Not found.' }, 404);
    if (routes[path] !== request.method) return json({ error: 'Method not allowed.' }, 405);
    if (!env?.DB) return json({ error: 'Match storage is unavailable.' }, 503);
    try {
      const db = env.DB;
      const now = clock();
      if (path === '/api/leaderboard')
        return json({ players: (await db.prepare(LEADERS_SQL).all()).results });
      if (path === '/api/session') return await startSession(db, now, await readJson(request));
      const key = await playerKey(request);
      if (path === '/api/state') return json({ state: snapshot(await readPlayer(db, key, now)) });
      return json({ state: await act(db, key, now, await readJson(request), answers) });
    } catch (error) {
      if (error instanceof GameError)
        return json({ error: error.message, ...(error.state ? { state: error.state } : {}) }, error.status);
      console.error('Match storage error:', error.message);
      return json({ error: 'Match storage is temporarily unavailable.' }, 503);
    }
  };
}
