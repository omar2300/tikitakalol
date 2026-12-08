import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { setImmediate as yieldIo } from 'node:timers/promises';
import { makeMatchApi } from '../server/match-api.mjs';

const catalog = JSON.parse(await readFile(new URL('../public/championData.json', import.meta.url), 'utf8'));
const schema = await readFile(new URL('../drizzle/0000_match_rooms.sql', import.meta.url), 'utf8');

// Keep D1's SQL/transaction semantics while sending actual HTTP requests from
// independent players. Rebuilding the Worker handler per request catches any
// accidental dependence on process memory or connection affinity.
async function harness(t) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON;' + schema);
  const db = {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      const bind = (...args) => ({
        first: async () => {
          await yieldIo();
          return stmt.get(...args);
        },
        all: async () => {
          await yieldIo();
          return { results: stmt.all(...args) };
        },
        run: async () => {
          await yieldIo();
          return { meta: stmt.run(...args) };
        },
        execute: () => ({ meta: stmt.run(...args) }),
      });
      return { ...bind(), bind };
    },
    async batch(statements) {
      await yieldIo();
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const values = statements.map((s) => s.execute());
        sqlite.exec('COMMIT');
        return values;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  let now = Date.now();
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const request = new Request('http://game.test' + req.url, {
      method: req.method,
      headers: req.headers,
      body,
    });
    const response = await makeMatchApi(catalog, { clock: () => now })(request, { DB: db });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    sqlite.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, data, token) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(base + path, {
      method: data ? 'POST' : 'GET',
      headers,
      body: data ? JSON.stringify(data) : undefined,
    });
    const result = await response.json();
    return { ...result, http: response.status };
  };
  const create = (options = {}) => call('/api/session', options);
  const state = async (player) => (await call('/api/state', null, player.token)).state;
  const action = (player, body) => call('/api/action', body, player.token);
  const command = (player, s, packet) =>
    action(player, { roomId: s.roomId, round: s.round, ply: s.ply, ...packet });
  async function pair(a, b, code = '') {
    await Promise.all(
      [a, b].map((p) => action(p, code ? { type: 'join_code', code } : { type: 'join_random' }))
    );
    const [sa, sb] = await Promise.all([state(a), state(b)]);
    assert.equal(sa.status, 'matched');
    assert.equal(sb.status, 'matched');
    assert.equal(sa.roomId, sb.roomId);
    assert.notEqual(sa.symbol, sb.symbol);
    assert.deepEqual(sa.regions, sb.regions);
    assert.deepEqual(sa.lanes, sb.lanes);
    return sa.symbol === 'X' ? [a, b] : [b, a];
  }
  async function move(player, index, expected) {
    const prior = await state(player);
    const region = prior.regions[index % 3],
      lane = prior.lanes[Math.floor(index / 3)];
    const champion =
      Object.entries(catalog.championData).find(([, rows]) =>
        rows.some((r) => (r.region === 'unknown' ? '?' : r.region) === region && r.lane === lane)
      )?.[0] ?? '';
    const next = await command(player, prior, { type: 'move', cellIndex: index, champion });
    assert.equal(next.http, 200, JSON.stringify(next));
    assert.equal(next.state.board[index], expected);
    assert.equal(next.state.champions[index], champion);
    return next.state;
  }
  async function play(order, indices) {
    let result;
    for (const [turn, index] of indices.entries())
      result = await move(order[turn % 2], index, turn % 2 ? 'O' : 'X');
    return result;
  }
  return {
    call,
    create,
    state,
    action,
    command,
    pair,
    move,
    play,
    advance: (ms) => {
      now += ms;
    },
    db: sqlite,
  };
}

test('real HTTP pair: case-insensitive code, authoritative turns/answers, selections, resume and leave', async (t) => {
  const h = await harness(t),
    a = await h.create(),
    b = await h.create(),
    c = await h.create();
  assert.equal((await h.call('/api/state')).http, 401);
  assert.equal((await h.action(a, { type: 'join_code', code: 'x'.repeat(33) })).http, 400);
  const wait = await h.action(a, { type: 'join_code', code: ' Private-Demo ' });
  assert.equal(wait.state.status, 'queued');
  assert.equal(wait.state.code, 'private-demo');
  const second = await h.action(b, { type: 'join_code', code: 'private-demo' });
  assert.equal(second.state.roomId, wait.state.roomId);
  const [x, o] = second.state.symbol === 'X' ? [b, a] : [a, b];
  const s = await h.state(x);
  assert.equal((await h.command(o, s, { type: 'move', cellIndex: 0, champion: 'fake' })).http, 409);
  assert.equal((await h.command(c, s, { type: 'turn_pass' })).http, 409);
  assert.equal((await h.command(x, s, { type: 'opponent_selecting', cellIndex: 1 })).http, 200);
  assert.equal((await h.state(o)).opponentSelectedCell, 1);
  assert.equal((await h.command(x, s, { type: 'opponent_selecting', cellIndex: -1 })).http, 200);
  assert.equal((await h.state(o)).opponentSelectedCell, -1);
  // Two independently delivered requests with the same turn cannot both act.
  const attempted = await Promise.all([
    h.command(x, s, { type: 'move', cellIndex: 0, champion: 'definitely-not-a-champ' }),
    h.command(x, s, { type: 'move', cellIndex: 0, champion: 'definitely-not-a-champ' }),
  ]);
  assert.deepEqual(attempted.map((r) => r.http).sort(), [200, 409]);
  const missed = await h.state(o);
  assert.equal(missed.board[0], '');
  assert.equal(missed.currentPlayer, 'O');
  assert.equal(missed.ply, 1);
  const pass = await h.command(o, missed, { type: 'turn_pass' });
  assert.equal(pass.state.currentPlayer, 'X');
  assert.equal(pass.state.ply, 2);
  const claimed = await h.move(x, 0, 'X');
  assert.deepEqual((await h.state(o)).board, claimed.board);
  assert.equal((await h.command(o, claimed, { type: 'move', cellIndex: 0, champion: '' })).http, 409);
  assert.equal((await h.command(x, claimed, { type: 'rematch_request' })).http, 409);
  assert.equal((await h.command(x, claimed, { type: 'leave' })).state.status, 'idle');
  assert.equal((await h.state(o)).status, 'opponent_left');
  assert.deepEqual((await h.call('/api/leaderboard')).players, []);
});

test('random ranked win, idempotent finish, two-vote swapped rematch and a nine-cell draw', async (t) => {
  const h = await harness(t),
    a = await h.create({ handle: 'North Star' }),
    b = await h.create({ handle: 'BlueFox' });
  assert.equal((await h.create({ handle: 'bluefox' })).http, 409);
  const [x, o] = await h.pair(a, b);
  assert.equal((await h.state(x)).ranked, true);
  const final = await h.play([x, o], [0, 3, 1, 4, 2]);
  assert.equal(final.outcome, 'X');
  assert.equal((await h.command(o, final, { type: 'turn_pass' })).http, 409);
  const votes = await Promise.all([
    h.command(x, final, { type: 'rematch_request' }),
    h.command(x, final, { type: 'rematch_request' }),
  ]);
  assert.equal(
    votes.every((v) => v.http === 200),
    true
  );
  assert.equal((await h.state(o)).round, 1);
  assert.deepEqual((await h.state(o)).rematchVotes, { X: true, O: false });
  const renewed = await h.command(o, final, { type: 'rematch_request' });
  assert.equal(renewed.state.round, 2);
  assert.equal(renewed.state.symbol, 'X');
  assert.equal((await h.state(x)).symbol, 'O');
  assert.equal(renewed.state.ply, 0);
  assert.equal((await h.command(x, final, { type: 'rematch_request' })).http, 409);
  const draw = await h.play([o, x], [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.equal(draw.outcome, 'draw');
  const leaders = (await h.call('/api/leaderboard')).players;
  assert.equal(leaders.length, 2);
  assert.deepEqual(
    leaders.map((p) => [p.wins, p.draws, p.losses, p.played]),
    [
      [1, 1, 0, 2],
      [0, 1, 1, 2],
    ]
  );
  assert.equal(leaders[0].handle, (await h.state(x)).handle);
  assert.equal(h.db.prepare('select count(*) as n from tt_results').get().n, 2);
});

test('duplicate joins cannot fork membership; cleanup expires waiting and absent players', async (t) => {
  const h = await harness(t);
  const players = await Promise.all(Array.from({ length: 8 }, () => h.create()));
  await Promise.all(
    players.flatMap((p) => [h.action(p, { type: 'join_random' }), h.action(p, { type: 'join_random' })])
  );
  const states = await Promise.all(players.map(h.state));
  assert.equal(
    states.every((s) => s.status === 'matched'),
    true
  );
  const ids = new Map();
  for (const s of states) ids.set(s.roomId, (ids.get(s.roomId) ?? 0) + 1);
  assert.deepEqual([...ids.values()], [2, 2, 2, 2]);
  const queued = await h.create();
  await h.action(queued, { type: 'join_code', code: 'stale' });
  for (let i = 0; i < 4; i++) {
    h.advance(35_000);
    await h.state(players[0]);
  }
  assert.equal((await h.state(players[0])).status, 'opponent_left');
  assert.equal((await h.state(queued)).status, 'idle');
  const waitingAgain = await h.action(players[0], { type: 'join_code', code: 'stale' });
  assert.equal(waitingAgain.state.status, 'queued');
  assert.notEqual(waitingAgain.state.roomId, states[0].roomId);
  assert.equal((await h.command(players[0], states[0], { type: 'leave' })).http, 409);
  h.advance(16 * 60_000);
  await h.create();
  assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM tt_rooms').get().n, 0);
});

test('friend, guest and practice games never enter public rankings', async (t) => {
  const h = await harness(t);
  for (const [n, opts, code] of [
    [1, { handle: 'Friend' }, 'friends'],
    [2, {}, ''],
    [3, { handle: 'QA-player', practice: true }, ''],
  ]) {
    const p = await h.create({ handle: 'Other' + n }),
      q = await h.create(opts);
    const order = await h.pair(p, q, code);
    assert.equal((await h.state(p)).ranked, false);
    assert.equal((await h.play(order, [0, 3, 1, 4, 2])).outcome, 'X');
  }
  assert.deepEqual((await h.call('/api/leaderboard')).players, []);
});
