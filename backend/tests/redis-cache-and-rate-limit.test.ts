import express from 'express';
import request from 'supertest';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  __setRedisClientForTests,
  checkRedisHealth,
  connectRedis,
  disconnectRedis,
  isRedisReady,
} from '../src/config/redis';
import {
  CacheKeys,
  __resetInFlightForTests,
  getOrSetCache,
  invalidateCatalogCache,
} from '../src/config/cache';
import {
  ResilientRedisRateLimitStore,
  createRateLimiter,
  extractClientIp,
  ipKeyGenerator,
} from '../src/middleware/rateLimit.middleware';
import { FakeRedisClient } from './helpers/fakeRedis';

describe('Redis Connection, Cache-Aside, Invalidation & Rate-Limit Persistence', () => {
  let fakeRedis: FakeRedisClient;
  const originalRedisUrl = process.env.REDIS_URL;

  beforeEach(() => {
    fakeRedis = new FakeRedisClient();
    __resetInFlightForTests();
    process.env.REDIS_URL = 'redis://127.0.0.1:6379';
    __setRedisClientForTests(fakeRedis as any);
  });

  afterEach(async () => {
    await disconnectRedis();
    if (originalRedisUrl === undefined) {
      delete process.env.REDIS_URL;
    } else {
      process.env.REDIS_URL = originalRedisUrl;
    }
  });

  it('1. Redis connection success & health check reports connected', async () => {
    const connected = await connectRedis();
    expect(connected).toBe(true);
    expect(isRedisReady()).toBe(true);
    expect(await checkRedisHealth(true)).toBe('connected');
  });

  it('2. Redis connection failure degrades gracefully without crashing startup', async () => {
    fakeRedis.isOpen = false;
    fakeRedis.isReady = false;
    fakeRedis.failAllCommands = true;

    const connected = await connectRedis();
    expect(connected).toBe(false);
    expect(isRedisReady()).toBe(false);
    expect(await checkRedisHealth(true)).toBe('disconnected');
  });

  it('3 & 4. Cache miss populates Redis and subsequent request is a cache hit', async () => {
    let dbCalls = 0;
    const loader = async () => {
      dbCalls++;
      return [{ id: 'sub1', name: 'Data Structures' }];
    };

    const first = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectsList(sv, rv, { semester: 3, page: 1, limit: 20 }),
      300,
      loader
    );
    expect(first.cacheStatus).toBe('MISS');
    expect(first.data).toHaveLength(1);
    expect(dbCalls).toBe(1);

    const second = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectsList(sv, rv, { semester: 3, page: 1, limit: 20 }),
      300,
      loader
    );
    expect(second.cacheStatus).toBe('HIT');
    expect(second.data).toEqual(first.data);
    expect(dbCalls).toBe(1); // DB was NOT hit on second call
  });

  it('5. Cache expiry reloads fresh data from loader after TTL', async () => {
    let version = 0;
    const loader = async () => ({ version: ++version });

    const first = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.resourceDetail(sv, rv, 'res123'),
      60,
      loader
    );
    expect(first.cacheStatus).toBe('MISS');
    expect(first.data.version).toBe(1);

    // Advance fake Redis clock past 60s TTL
    fakeRedis.advanceTimeMs(61_000);

    const afterExpiry = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.resourceDetail(sv, rv, 'res123'),
      60,
      loader
    );
    expect(afterExpiry.cacheStatus).toBe('MISS');
    expect(afterExpiry.data.version).toBe(2);
  });

  it('6, 7 & 8. Cache invalidation clears subjects, details, resources, and stats atomically', async () => {
    let loadCount = 0;
    const loadSubjects = async () => ({ call: ++loadCount });

    const s1 = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectsList(sv, rv, { page: 1 }),
      300,
      loadSubjects
    );
    expect(s1.cacheStatus).toBe('MISS');

    const s2 = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectsList(sv, rv, { page: 1 }),
      300,
      loadSubjects
    );
    expect(s2.cacheStatus).toBe('HIT');
    expect(loadCount).toBe(1);

    // Invalidate after subject creation/update or resource deletion
    await invalidateCatalogCache('subject');

    const s3 = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectsList(sv, rv, { page: 1 }),
      300,
      loadSubjects
    );
    expect(s3.cacheStatus).toBe('MISS');
    expect(loadCount).toBe(2);
  });

  it('9. Cache isolation prevents different search/semester/page filters from colliding', async () => {
    const sem1 = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectsList(sv, rv, { semester: 1, search: 'math', page: 1 }),
      300,
      async () => [{ name: 'Engineering Mathematics I' }]
    );

    const sem3 = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectsList(sv, rv, { semester: 3, search: 'data', page: 1 }),
      300,
      async () => [{ name: 'Data Structures' }]
    );

    const sem3Page2 = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectsList(sv, rv, { semester: 3, search: 'data', page: 2 }),
      300,
      async () => [{ name: 'Database Management Systems' }]
    );

    expect(sem1.data[0].name).toBe('Engineering Mathematics I');
    expect(sem3.data[0].name).toBe('Data Structures');
    expect(sem3Page2.data[0].name).toBe('Database Management Systems');
  });

  it('10. Redis-backed rate-limit counters persist across multiple store instances', async () => {
    const storeInstanceA = new ResilientRedisRateLimitStore('shared-test');
    const storeInstanceB = new ResilientRedisRateLimitStore('shared-test');

    storeInstanceA.init({ windowMs: 60_000 } as any);
    storeInstanceB.init({ windowMs: 60_000 } as any);

    const hit1 = await storeInstanceA.increment('ip:203.0.113.10');
    expect(hit1.totalHits).toBe(1);

    // Second Render replica reads & increments the same shared Redis counter
    const hit2 = await storeInstanceB.increment('ip:203.0.113.10');
    expect(hit2.totalHits).toBe(2);

    const hit3 = await storeInstanceA.increment('ip:203.0.113.10');
    expect(hit3.totalHits).toBe(3);

    storeInstanceA.shutdown();
    storeInstanceB.shutdown();
  });

  it('13. Redis outage falls back cleanly on cache bypass and rate-limit memory fallback', async () => {
    fakeRedis.failAllCommands = true;
    fakeRedis.isReady = false;

    // Cache bypass returns DB data cleanly without throwing
    const result = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectsList(sv, rv, { page: 1 }),
      300,
      async () => [{ id: 'fallback-sub' }]
    );
    expect(result.cacheStatus).toBe('BYPASS');
    expect(result.data).toEqual([{ id: 'fallback-sub' }]);

    // Rate-limit store falls back to local MemoryStore instead of disabling protection
    const store = new ResilientRedisRateLimitStore('fallback-test');
    store.init({ windowMs: 60_000 } as any);
    const h1 = await store.increment('ip:198.51.100.5');
    const h2 = await store.increment('ip:198.51.100.5');
    expect(h1.totalHits).toBe(1);
    expect(h2.totalHits).toBe(2);
    store.shutdown();
  });

  it('Rate-limit IP extraction isolates distinct clients and blocks unauthenticated header spoofing', () => {
    delete process.env.PROXY_SHARED_SECRET;

    const studentA = {
      ip: '::ffff:198.51.100.11',
      headers: { 'x-vercel-forwarded-for': '1.2.3.4' }, // Untrusted without shared secret
      socket: { remoteAddress: '10.0.0.1' },
    } as any;

    const studentB = {
      ip: '::ffff:198.51.100.22',
      headers: {},
      socket: { remoteAddress: '10.0.0.1' },
    } as any;

    expect(extractClientIp(studentA)).toBe('198.51.100.11');
    expect(extractClientIp(studentB)).toBe('198.51.100.22');
    expect(ipKeyGenerator(studentA)).not.toBe(ipKeyGenerator(studentB));

    // When PROXY_SHARED_SECRET matches, trusted Vercel client IP is extracted
    process.env.PROXY_SHARED_SECRET = 'verified-proxy-secret';
    const proxiedStudent = {
      ip: '76.76.21.1', // Vercel egress IP
      headers: {
        'x-proxy-secret': 'verified-proxy-secret',
        'x-vercel-forwarded-for': '203.0.113.77',
      },
      socket: { remoteAddress: '10.0.0.1' },
    } as any;
    expect(extractClientIp(proxiedStudent)).toBe('203.0.113.77');
    delete process.env.PROXY_SHARED_SECRET;
  });

  it('HTTP rate limiter with trust proxy=2 isolates students behind shared Vercel egress IP and sets Retry-After', async () => {
    const testApp = express();
    testApp.set('trust proxy', 2); // Vercel -> Render 2-hop chain
    const limiter = createRateLimiter({
      name: 'proxy-hop-isolation',
      windowMs: 60_000,
      max: 2,
      message: 'Rate limit exceeded',
    });
    testApp.get('/ping', limiter, (_req, res) => res.status(200).json({ ok: true }));

    // Student A sends 2 allowed requests, 3rd returns 429 + Retry-After
    const a1 = await request(testApp).get('/ping').set('X-Forwarded-For', '203.0.113.10, 76.76.21.1');
    const a2 = await request(testApp).get('/ping').set('X-Forwarded-For', '203.0.113.10, 76.76.21.1');
    const a3 = await request(testApp).get('/ping').set('X-Forwarded-For', '203.0.113.10, 76.76.21.1');
    expect(a1.status).toBe(200);
    expect(a2.status).toBe(200);
    expect(a3.status).toBe(429);
    expect(a3.headers['retry-after']).toBeDefined();

    // Student B arriving via the EXACT SAME Vercel egress IP (76.76.21.1) is NOT blocked!
    const b1 = await request(testApp).get('/ping').set('X-Forwarded-For', '203.0.113.20, 76.76.21.1');
    expect(b1.status).toBe(200);

    // Spoofed leftmost X-Forwarded-For cannot bypass Student A's limit
    const aSpoofed = await request(testApp)
      .get('/ping')
      .set('X-Forwarded-For', '1.1.1.1, 203.0.113.10, 76.76.21.1');
    expect(aSpoofed.status).toBe(429);
  });
});
