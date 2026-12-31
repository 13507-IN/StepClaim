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

test('Night Runner and Early Bird badges evaluate completed run start hours', async () => {
  const service = new GamificationService();
  const nightBadge = { id: 'night', name: 'Night Runner' };
  const earlyBadge = { id: 'early', name: 'Early Bird' };
  const owned = new Set();
  const completedRuns = [{ startTime: new Date(2026, 11, 30, 12, 30, 0) }];

  prisma.user = { findUnique: async () => ({ territoryCount: 0, level: 1, totalDistance: 0, streak: 0 }) };
  prisma.badge = { findMany: async () => [nightBadge, earlyBadge] };
  prisma.userBadge = {
    findMany: async () => Array.from(owned).map(id => ({ badge: id === 'night' ? nightBadge : earlyBadge })),
    createManyAndReturn: async ({ data }) => {
      const badgeId = data[0].badgeId;
      if (owned.has(badgeId)) return [];
      owned.add(badgeId);
      return [{ badge: badgeId === 'night' ? nightBadge : earlyBadge }];
    },
  };
  prisma.activity = { create: async () => ({}) };
  prisma.$transaction = async callback => callback(prisma);
  prisma.run = {
    aggregate: async () => ({ _max: { distance: 2, averageSpeed: 3 } }),
    findMany: async () => completedRuns,
  };

  assert.deepEqual(await service.checkBadgeEligibility('me'), []);

  completedRuns.push({ startTime: new Date(2026, 11, 30, 23, 15, 0) });
  const nightUnlocked = await service.checkBadgeEligibility('me');
  assert.deepEqual(nightUnlocked.map(b => b.badge.name), ['Night Runner']);

  completedRuns.push({ startTime: new Date(2026, 11, 31, 5, 30, 0) });
  const earlyUnlocked = await service.checkBadgeEligibility('me');
  assert.deepEqual(earlyUnlocked.map(b => b.badge.name), ['Early Bird']);
});

test('endRun combines distance and capture XP and preserves cross-step level-up', async (t) => {
  const service = new RunService();
  let userState = { xp: 470, level: 1, streak: 0, territoryCount: 0, totalDistance: 0 };
  const ownedBadges = [];
  const runRecord = {
    id: 'run-1',
    userId: 'me',
    startTime: new Date(Date.now() - 60_000),
    endTime: null,
    distance: 0,
    duration: 0,
    averageSpeed: 0,
    xpGained: 0,
    capturedHexes: [],
    locations: [
      { latitude: 28.6139, longitude: 77.209, timestamp: new Date(Date.now() - 60_000) },
      { latitude: 28.6148, longitude: 77.209, timestamp: new Date() },
    ],
  };
  const firstBadge = { id: 'first', name: 'First Capture', description: 'Capture your first territory', icon: '🏴' };

  prisma.user = {
    findUnique: async () => ({ ...userState }),
    update: async ({ data }) => {
      if (data.totalDistance?.increment) userState.totalDistance += data.totalDistance.increment;
      if (data.xp !== undefined) userState.xp = data.xp;
      if (data.level !== undefined) userState.level = data.level;
      return { ...userState };
    },
  };
  prisma.userBadge = {
    findMany: async () => ownedBadges,
  };
  prisma.run = {
    findUnique: async () => runRecord,
    update: async ({ data }) => Object.assign(runRecord, data),
    aggregate: async () => ({ _sum: { distance: 0 }, _max: { distance: 0.1, averageSpeed: 2 } }),
    findMany: async () => [{ startTime: new Date(2026, 11, 30, 12, 0, 0) }],
  };
  prisma.activity = {
    findFirst: async () => null,
    create: async () => ({}),
  };
  prisma.badge = { findMany: async () => [firstBadge] };
  prisma.$transaction = async callback => {
    const tx = {
      $queryRaw: async () => [],
      run: prisma.run,
      user: prisma.user,
    };
    return callback(tx);
  };

  t.mock.method(TerritoryService.prototype, 'captureTerritoryBatch', async () => {
    // Crossing 500 XP threshold happens during capture step before distance XP is added
    userState.xp += 80;
    userState.level = 5;
    userState.territoryCount = 1;
    ownedBadges.push({ badgeId: 'first', badge: firstBadge });
    return {
      captured: true,
      capturedGridIds: ['hex-1'],
      xpGained: 80,
      reclaimedCount: 1,
      status: 'reclaimed',
    };
  });

  const result = await service.endRun('run-1', 'me', 'RUNNING');
  assert.equal(result.distanceXpGained, 10);
  assert.equal(result.captureXpGained, 80);
  assert.equal(result.xpGained, 90);
  assert.equal(result.run.xpGained, 90);
  assert.equal(result.reclaimedCount, 1);
  assert.equal(result.previousLevel, 1);
  assert.equal(result.newLevel, 5);
  assert.equal(result.leveledUp, true);
  assert.deepEqual(result.unlockedBadges.map(b => b.name), ['First Capture']);
});

test('territory paths, enclosed loops, and batch captures strictly reject coarse non-Res-10 hexes', async () => {
  const service = new TerritoryService();

  // Long segment (> 240 Res-10 cells) must fall back to Res-10 sampling, never coarse Res-9/8/5 hexes
  const longPath = service.getPathCellsBetweenPoints(22.50, 88.30, 22.90, 88.70);
  assert.ok(longPath.length > 0);
  assert.ok(longPath.every(id => h3.getResolution(id) === 10));

  // Small Res-10 loop fills strictly at Res-10
  const smallLoop = [
    { latitude: 22.517, longitude: 88.381 },
    { latitude: 22.519, longitude: 88.381 },
    { latitude: 22.519, longitude: 88.384 },
    { latitude: 22.517, longitude: 88.384 },
  ];
  const enclosed = service.getEnclosedLoopCells(smallLoop);
  assert.ok(enclosed.every(id => h3.getResolution(id) === 10));

  // Oversized bounding box (> 15 km^2) returns [] instead of coarse Res-9/8/7 hexes
  const giantLoop = [
    { latitude: 22.45, longitude: 88.30 },
    { latitude: 22.55, longitude: 88.30 },
    { latitude: 22.55, longitude: 88.45 },
    { latitude: 22.45, longitude: 88.45 },
  ];
  assert.deepEqual(service.getEnclosedLoopCells(giantLoop), []);

  // Batch capture filters out any legacy Res-9/Res-8 gridIds before touching the DB
  const res9 = h3.latLngToCell(22.5175, 88.382, 9);
  const res10 = h3.latLngToCell(22.5175, 88.382, 10);
  const res10b = h3.latLngToCell(22.5185, 88.382, 10);
  const created = [];
  const upserted = [];
  redis.get = async () => null;
  redis.set = async () => 'OK';
  redis.ttl = async () => 0;
  redis.eval = async () => 1;
  prisma.territory = {
    findMany: async () => [],
    findUnique: async () => null,
    createMany: async ({ data }) => { created.push(...data.map(d => d.gridId)); return { count: data.length }; },
    upsert: async ({ create }) => { upserted.push(create.gridId); return { id: 't-single', ...create }; },
  };
  prisma.territoryBattle = { findMany: async () => [], updateMany: async () => ({ count: 0 }), createMany: async () => ({ count: 0 }) };
  prisma.user = {
    findUnique: async () => ({ id: 'me', xp: 0, level: 1, territoryCount: 0, totalDistance: 0, streak: 0 }),
    update: async () => ({ id: 'me', xp: 40, level: 1 }),
  };
  prisma.activity = { create: async () => ({}) };
  prisma.badge = { findMany: async () => [] };
  prisma.userBadge = { findMany: async () => [] };
  prisma.run = { aggregate: async () => ({ _max: { distance: 0, averageSpeed: 0 } }), findMany: async () => [] };
  prisma.$transaction = async callback => callback({
    $queryRaw: async () => [],
    $executeRaw: async () => 1,
    territory: prisma.territory,
    territoryBattle: prisma.territoryBattle,
    user: prisma.user,
  });

  // 1) Multi-cell batch path strips Res-9 and keeps only Res-10 cells
  const batch = await service.captureTerritoryBatch('me', [res9, res10, res10b]);
  assert.deepEqual(created, [res10, res10b]);
  assert.deepEqual(batch.capturedGridIds, [res10, res10b]);

  // 2) Single-cell fast path strips Res-9 and stores only the Res-10 cell
  const single = await service.captureTerritoryBatch('me', [res9, res10]);
  assert.deepEqual(upserted, [res10]);
  assert.deepEqual(single.capturedGridIds, [res10]);

  // 3) Pure Res-9 input is completely ignored
  const rejectedOnly = await service.captureTerritoryBatch('me', [res9]);
  assert.equal(rejectedOnly.captured, false);
  assert.deepEqual(rejectedOnly.capturedGridIds, []);
});
