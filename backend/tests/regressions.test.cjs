const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const Fastify = require('fastify');
const h3 = require('h3-js');

// Exercise the real handlers without opening external connections or loading .env.
const prisma = {};
const redis = {};
function stub(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
stub('../src/config/database.ts', { prisma });
stub('../src/config/redis.ts', { redis });
stub('../src/middleware/auth.middleware.ts', {
  authMiddleware: async (request) => { request.user = { userId: 'me' }; },
});
stub('../src/socket/index.ts', { io: undefined });

const { leaderboardRoutes } = require('../src/routes/leaderboard.routes.ts');
const { runHistoryQuerySchema } = require('../src/validators/run.validator.ts');
const { RunService } = require('../src/services/run.service.ts');
const { GpsService } = require('../src/services/gps.service.ts');
const { GamificationService } = require('../src/services/gamification.service.ts');
const { TerritoryService } = require('../src/services/territory.service.ts');
const { registerSocketHandlers, getOnlineUserCount } = require('../src/socket/handlers.ts');

beforeEach(() => {
  for (const obj of [redis, prisma]) {
    for (const key of Object.keys(obj)) delete obj[key];
  }
});

function leaderboard(t) {
  const app = Fastify();
  t.after(() => app.close());
  app.register(leaderboardRoutes);
  prisma.user = { findMany: async () => [{ id: 'me', username: 'Runner' }] };
  return async (query) => app.inject({ url: '/?' + query });
}

test('weekly distance normalizes both APIs, ranks completed runs and isolates cache sizes', async (t) => {
  const request = leaderboard(t);
  const cache = new Map();
  const queries = [];
  redis.get = async (key) => cache.get(key);
  redis.set = async (key, value, mode, ttl) => { cache.set(key, value); return 'OK'; };
  prisma.run = { groupBy: async (query) => {
    queries.push(query);
    return [{ userId: 'me', _sum: { distance: 12 } }];
  } };
  const first = await request('type=distance&period=weekly&pageSize=5');
  assert.equal(first.statusCode, 200);
  assert.equal(first.json().data.rankings[0].score, 12);
  assert.equal(first.json().data.limit, 5);
  assert.ok(queries[0].where.endTime.gte instanceof Date);
  assert.deepEqual(queries[0].orderBy, [{ _sum: { distance: 'desc' } }, { userId: 'asc' }]);
  const second = await request('type=DISTANCE&period=WEEKLY&limit=5');
  assert.deepEqual(second.json(), first.json());
  await request('type=DISTANCE&period=WEEKLY&limit=3');
  const page = await request('type=distance&period=weekly&pageSize=5&page=2');
  assert.equal(page.json().data.rankings[0].rank, 6);
  assert.deepEqual(queries.map(q => [q.take, q.skip]), [[5, 0], [3, 0], [5, 5]]);
  assert.equal(cache.size, 2);
  assert.equal((await request('limit=101')).statusCode, 400);
});

test('Redis errors and invalid JSON still return database rankings', async (t) => {
  const request = leaderboard(t);
  const offline = async () => { throw Error('offline'); };
  redis.get = redis.set = offline;
  const queries = [];
  prisma.user.findMany = async query => { queries.push(query); return []; };
  assert.equal((await request('period=all')).statusCode, 200);
  assert.deepEqual(queries[0].orderBy, [{ xp: 'desc' }, { id: 'asc' }]);
  prisma.territory = { groupBy: async query => {
    queries.push(query);
    return [{ ownerId: 'me', _count: { id: 8 } }];
  } };
  prisma.user.findMany = async () => [{ id: 'me' }];
  for (const period of ['weekly', 'monthly']) {
    const response = await request('type=territories&period=' + period);
    assert.equal(response.json().data.rankings[0].score, 8);
    redis.get = async () => 'bad JSON';
  }
  assert.ok(queries[2].where.capturedAt.gte < queries[1].where.capturedAt.gte);
});

test('friends only includes self and friends, without accessing shared cache', async (t) => {
  const request = leaderboard(t);
  let reads = 0;
  redis.get = async () => { reads++; return '[]'; };
  prisma.friend = { findMany: async () => [{ requesterId: 'me', receiver: { id: 'friend' } }] };
  let filter;
  prisma.user.findMany = async ({ where }) => { filter = where; return []; };
  assert.equal((await request('period=FRIENDS')).statusCode, 200);
  assert.deepEqual(filter, { id: { in: ['me', 'friend'] } });
  assert.equal(reads, 0);
});

test('run history accepts 100 rows and rejects invalid sizes or unsafe offsets', () => {
  assert.deepEqual(runHistoryQuerySchema.parse({ limit: '100' }), { page: 1, limit: 100 });
  assert.equal(runHistoryQuerySchema.safeParse({ limit: '101' }).success, false);
  assert.equal(runHistoryQuerySchema.safeParse({ page: '1e30' }).success, false);
});

test('overlapping GPS updates count each segment once and reject a retry', async () => {
  const run = { startTime: new Date(Date.now() - 30000), distance: 0 };
  const points = [];
  // Model a row lock that is held until the transaction callback resolves.
  let tail = Promise.resolve();
  prisma.$transaction = async callback => {
    let unlock;
    const tx = {
      $queryRaw: async (parts, runId, userId) => {
        assert.match(parts.join('?'), /FOR UPDATE/);
        assert.match(parts.join('?'), /"end_time" IS NULL/);
        const previous = tail;
        tail = new Promise(resolve => { unlock = resolve; });
        await previous;
        return userId === 'me' && runId === 'run' ? [{ ...run }] : [];
      },
      userLocation: {
        findFirst: async ({ orderBy }) => {
          assert.deepEqual(orderBy, { timestamp: 'desc' });
          return points.at(-1);
        },
        create: async ({ data }) => { points.push(data); return data; },
      },
      run: { update: async ({ data }) => Object.assign(run, data) },
    };
    try { return await callback(tx); } finally { unlock?.(); }
  };
  const service = new RunService();
  const ping = (lon, id = 'me') => service.logTrackpoint(id, 'run', 0, lon, 0, 'RUNNING', 5);
  assert.equal((await ping(0, 'other')).reason, 'active_run_required');
  await ping(0);
  const [first, second, retry] = await Promise.all([ping(0.00009), ping(0.00036), ping(0.00036)]);
  assert.equal(first.processed, true);
  assert.equal(second.previous.longitude, 0.00009);
  assert.equal(retry.reason, 'jitter');
  assert.equal(Math.round(run.distance * 1000), 40);
  assert.equal(points.length, 3);
  assert.ok(points[2].timestamp > points[1].timestamp);
  points[2].timestamp = new Date(Date.now() - 2000);
  assert.equal((await ping(0.01)).reason, 'outlier_jump');
  assert.equal(points.length, 3);
});

test('daily streak totals exclude unfinished runs on both days', async () => {
  prisma.user = { findUnique: async () => ({ streak: 3 }), update: async ({ data }) => {
    assert.equal(data.streak, 4);
  } };
  prisma.activity = { findFirst: async () => null, create: async () => ({}) };
  const queries = [];
  prisma.run = { aggregate: async ({ where }) => {
    queries.push(where);
    return { _sum: { distance: 1.1 } };
  } };
  const service = new GamificationService();
  service.checkBadgeEligibility = async () => [];
  assert.equal(await service.checkDailyStreak('me'), true);
  assert.equal(queries.length, 2);
  for (const where of queries) assert.deepEqual(where.endTime, { not: null });
  assert.equal(queries[1].startTime.lt, queries[0].startTime.gte);
});

test('a fast active run cannot unlock Speed Runner, concurrent completions log once', async () => {
  const service = new GamificationService();
  const badge = { id: 'speed', name: 'Speed Runner' };
  const runs = [{ endTime: null, averageSpeed: 6 }, { endTime: new Date(), averageSpeed: 3 }];
  prisma.user = { findUnique: async () => ({}) };
  prisma.badge = { findMany: async () => [badge] };
  let awarded = false;
  let activities = 0;
  prisma.userBadge = {
    findMany: async () => [],
    createManyAndReturn: async ({ skipDuplicates }) => {
      assert.equal(skipDuplicates, true);
      if (awarded) return [];
      awarded = true;
      return [{ badge }];
    },
  };
  prisma.activity = { create: async ({ data }) => {
    assert.equal(data.activityType, 'BADGE_UNLOCKED');
    activities++;
  } };
  prisma.$transaction = async callback => callback(prisma);
  prisma.run = { aggregate: async ({ where }) => {
    assert.deepEqual(where.endTime, { not: null });
    const speeds = runs.filter(run => run.endTime).map(run => run.averageSpeed);
    return { _max: { distance: 1, averageSpeed: Math.max(...speeds) } };
  } };
  const check = () => service.checkBadgeEligibility('me');
  assert.deepEqual(await check(), []);
  runs[0].endTime = new Date();
  const results = await Promise.all([check(), check()]);
  assert.equal(results.flat().length, 1);
  assert.equal(activities, 1);
});

test('presence survives a second device disconnect and clears on the final disconnect', async (t) => {
  redis.set = async () => 'OK';
  t.mock.method(GpsService.prototype, 'processLocationUpdate', async () => ({ processed: true }));
  const disconnected = [];
  const snapshots = [];
  function connect(userId) {
    const callbacks = {};
    const socket = {
      data: { userId, username: userId }, connected: true,
      on(event, handler) { callbacks[event] = handler; },
      join() {}, leave() {}, to: () => ({ emit() {} }),
      emit(event, data) {
        if (event === 'NEARBY_PLAYERS') snapshots.push(data.players.map(p => p.userId));
      },
      broadcast: { emit(event, data) {
        if (event === 'USER_DISCONNECTED') disconnected.push(data.userId);
      } },
    };
    registerSocketHandlers(socket);
    return {
      ping: (latitude = 25) => callbacks.LOCATION_UPDATED({
        runId: 'e8792647-0ca1-470b-8a52-46fe85b1889f', latitude, longitude: 78,
        accuracy: 5, speed: 2, activityType: 'RUNNING',
      }),
      close() { socket.connected = false; callbacks.disconnect(); },
    };
  }
  const phone = connect('me'), laptop = connect('me'), friend = connect('friend');
  await phone.ping();
  laptop.close();
  assert.deepEqual(disconnected, []);
  await friend.ping();
  assert.deepEqual(snapshots.at(-1), ['me']);
  await phone.ping(30);
  await friend.ping();
  assert.deepEqual(snapshots.at(-1), []);
  await friend.ping(30);
  assert.deepEqual(snapshots.at(-1), ['me']);
  phone.close();
  assert.deepEqual(disconnected, ['me']);
  await friend.ping(30);
  assert.deepEqual(snapshots.at(-1), []);
  friend.close();
  assert.equal(getOnlineUserCount(), 0);

  const pending = connect('pending');
  const update = pending.ping();
  pending.close();
  await update;
  assert.equal(getOnlineUserCount(), 0);
});

test('boundary cache evicts the oldest entry while retaining recently used cells', () => {
  const service = new TerritoryService();
  const cells = h3.gridDisk(h3.latLngToCell(25, 78, 10), 42);
  const boundary = i => service.getHexagonBoundary(cells[i]);
  const hot = boundary(0);
  const cold = boundary(1);
  for (let i = 2; i < 5000; i++) boundary(i);
  assert.equal(boundary(0), hot);
  boundary(5000);
  assert.equal(boundary(0), hot);
  assert.notEqual(boundary(1), cold);
});
