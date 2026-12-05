import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';

// Mock Prisma BEFORE importing app/controllers so zero production DB queries are ever executed
const prismaMock = vi.hoisted(() => ({
  subject: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  resource: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  },
  juniorProfile: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));

vi.mock('../src/config/db', () => ({
  prisma: prismaMock,
  DB_TX_OPTIONS: { maxWait: 5000, timeout: 10000 },
  validateDatabasePoolingConfig: vi.fn(),
}));

import app from '../src/app';
import { __setRedisClientForTests, disconnectRedis } from '../src/config/redis';
import { __resetInFlightForTests } from '../src/config/cache';
import {
  __resetLocalRevocationsForTests,
  signSessionToken,
} from '../src/services/session.service';
import { VALID_DUMMY_BCRYPT_HASH } from '../src/controllers/auth.controller';
import { isValidGoogleDriveUrl, isValidHttpUrl } from '../src/utils/validation.helper';
import { FakeRedisClient } from './helpers/fakeRedis';

const TEST_SECRET = 'test-session-secret-not-used-in-production-1234567890';
const ADMIN_ID = 'cm0000000000000000000001';
const JUNIOR_ID = 'cm0000000000000000000002';
const SUBJECT_ID = 'cm0000000000000000000010';
const RESOURCE_ID = 'cm0000000000000000000020';

describe('API Integration: Caching, Invalidation, JWT Revocation, Security & Redis Outage', () => {
  let fakeRedis: FakeRedisClient;

  beforeEach(() => {
    vi.clearAllMocks();
    fakeRedis = new FakeRedisClient();
    __resetInFlightForTests();
    __resetLocalRevocationsForTests();
    process.env.SESSION_SECRET = TEST_SECRET;
    process.env.REDIS_URL = 'redis://127.0.0.1:6379';
    process.env.NODE_ENV = 'test';
    __setRedisClientForTests(fakeRedis as any);
  });

  afterEach(async () => {
    await disconnectRedis();
  });

  it('Public GET /api/subjects caches on MISS, serves HIT, and invalidates on POST/PUT subject', async () => {
    const sampleSubjects = [
      { id: SUBJECT_ID, name: 'Data Structures', code: 'CS8391', semester: 3, _count: { resources: 2 } },
    ];
    prismaMock.subject.findMany.mockResolvedValue(sampleSubjects);
    prismaMock.subject.count.mockResolvedValue(1);
    prismaMock.user.findUnique.mockResolvedValue({
      id: ADMIN_ID,
      gsuiteEmail: 'admin@iiests.ac.in',
      role: 'ADMIN',
      name: 'Admin User',
    });
    prismaMock.subject.create.mockResolvedValue({
      id: 'cm0000000000000000000011',
      name: 'Operating Systems',
      code: 'CS8493',
      semester: 4,
    });
    prismaMock.subject.update.mockResolvedValue({
      id: SUBJECT_ID,
      name: 'Data Structures & Algos',
      code: 'CS8391',
      semester: 3,
    });

    // 1. MISS -> hits DB
    const res1 = await request(app).get('/api/subjects?semester=3&page=1&limit=20');
    expect(res1.status).toBe(200);
    expect(res1.headers['x-cache']).toBe('MISS');
    expect(res1.body.pagination).toMatchObject({ page: 1, limit: 20, total: 1, hasMore: false });
    expect(prismaMock.subject.findMany).toHaveBeenCalledTimes(1);

    // 2. HIT -> skips DB
    const res2 = await request(app).get('/api/subjects?semester=3&page=1&limit=20');
    expect(res2.status).toBe(200);
    expect(res2.headers['x-cache']).toBe('HIT');
    expect(prismaMock.subject.findMany).toHaveBeenCalledTimes(1);

    // 3. Admin creates a subject -> invalidates cache
    const { token: adminToken } = signSessionToken(
      { id: ADMIN_ID, gsuiteEmail: 'admin@iiests.ac.in', role: 'ADMIN' },
      TEST_SECRET
    );
    const createRes = await request(app)
      .post('/api/subjects')
      .set('Cookie', [`token=${adminToken}`])
      .send({ name: 'Operating Systems', code: 'CS8493', semester: 4 });
    expect(createRes.status).toBe(201);

    // 4. Subsequent GET /api/subjects is a MISS (cache invalidated!)
    const res3 = await request(app).get('/api/subjects?semester=3&page=1&limit=20');
    expect(res3.status).toBe(200);
    expect(res3.headers['x-cache']).toBe('MISS');
    expect(prismaMock.subject.findMany).toHaveBeenCalledTimes(2);

    // 5. Admin updates subject -> invalidates cache again
    const updateRes = await request(app)
      .put(`/api/subjects/${SUBJECT_ID}`)
      .set('Cookie', [`token=${adminToken}`])
      .send({ name: 'Data Structures & Algos' });
    expect(updateRes.status).toBe(200);

    const res4 = await request(app).get('/api/subjects?semester=3&page=1&limit=20');
    expect(res4.headers['x-cache']).toBe('MISS');
    expect(prismaMock.subject.findMany).toHaveBeenCalledTimes(3);
  });

  it('Deleting a resource invalidates GET /api/resources and GET /api/resources/stats caches', async () => {
    prismaMock.resource.findMany.mockResolvedValue([
      { id: RESOURCE_ID, title: 'Unit 1 Notes', type: 'NOTES', fileUrl: 'https://drive.google.com/file/d/abc/view', subjectId: SUBJECT_ID },
    ]);
    prismaMock.resource.count.mockResolvedValue(1);
    prismaMock.resource.delete.mockResolvedValue({ id: RESOURCE_ID });
    prismaMock.user.findUnique.mockResolvedValue({
      id: ADMIN_ID,
      gsuiteEmail: 'admin@iiests.ac.in',
      role: 'ADMIN',
      name: 'Admin',
    });

    const r1 = await request(app).get('/api/resources?type=NOTES&limit=20');
    expect(r1.status).toBe(200);
    expect(r1.headers['x-cache']).toBe('MISS');

    const r2 = await request(app).get('/api/resources?type=NOTES&limit=20');
    expect(r2.headers['x-cache']).toBe('HIT');
    expect(prismaMock.resource.findMany).toHaveBeenCalledTimes(1);

    const { token: adminToken } = signSessionToken(
      { id: ADMIN_ID, gsuiteEmail: 'admin@iiests.ac.in', role: 'ADMIN' },
      TEST_SECRET
    );
    const delRes = await request(app)
      .delete(`/api/resources/${RESOURCE_ID}`)
      .set('Cookie', [`token=${adminToken}`]);
    expect(delRes.status).toBe(200);

    const r3 = await request(app).get('/api/resources?type=NOTES&limit=20');
    expect(r3.headers['x-cache']).toBe('MISS');
    expect(prismaMock.resource.findMany).toHaveBeenCalledTimes(2);
  });

  it('11. JWT revocation after logout rejects reused token immediately with 401', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: JUNIOR_ID,
      gsuiteEmail: 'junior@iiests.ac.in',
      role: 'JUNIOR',
      name: 'Junior Student',
    });

    const { token } = signSessionToken(
      { id: JUNIOR_ID, gsuiteEmail: 'junior@iiests.ac.in', role: 'JUNIOR' },
      TEST_SECRET
    );

    // Valid before logout
    const before = await request(app).get('/api/auth/me').set('Cookie', [`token=${token}`]);
    expect(before.status).toBe(200);

    // Logout revokes token jti
    const logoutRes = await request(app).post('/api/auth/logout').set('Cookie', [`token=${token}`]);
    expect(logoutRes.status).toBe(200);

    // Replaying the same cookie after logout MUST return 401
    const after = await request(app).get('/api/auth/me').set('Cookie', [`token=${token}`]);
    expect(after.status).toBe(401);
  });

  it('12. JWT revocation after password change rejects old token (401) while rotated cookie succeeds (200)', async () => {
    const oldHash = await bcrypt.hash('OldPassword123', 4);
    prismaMock.user.findUnique
      .mockResolvedValueOnce({
        id: JUNIOR_ID,
        gsuiteEmail: 'junior@iiests.ac.in',
        role: 'JUNIOR',
        name: 'Junior Student',
      })
      .mockResolvedValueOnce({ passwordHash: oldHash })
      .mockResolvedValue({
        id: JUNIOR_ID,
        gsuiteEmail: 'junior@iiests.ac.in',
        role: 'JUNIOR',
        name: 'Junior Student',
      });
    prismaMock.user.update.mockResolvedValue({ id: JUNIOR_ID });

    const { token: oldToken } = signSessionToken(
      { id: JUNIOR_ID, gsuiteEmail: 'junior@iiests.ac.in', role: 'JUNIOR' },
      TEST_SECRET
    );

    const changeRes = await request(app)
      .post('/api/auth/change-password')
      .set('Cookie', [`token=${oldToken}`])
      .send({
        currentPassword: 'OldPassword123',
        newPassword: 'NewPassword456',
        confirmNewPassword: 'NewPassword456',
      });
    expect(changeRes.status).toBe(200);

    // Old JWT must now be rejected with 401
    const replayOld = await request(app).get('/api/auth/me').set('Cookie', [`token=${oldToken}`]);
    expect(replayOld.status).toBe(401);

    // Fresh rotated cookie returned by change-password must succeed
    const setCookies = changeRes.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookies && setCookies.length > 0).toBe(true);
    const rotatedCookie = setCookies![0].split(';')[0];

    const withRotated = await request(app).get('/api/auth/me').set('Cookie', [rotatedCookie]);
    expect(withRotated.status).toBe(200);
  });

  it('13. Redis outage: public read endpoints return 200 (BYPASS) while auth fails closed (503)', async () => {
    prismaMock.subject.findMany.mockResolvedValue([
      { id: SUBJECT_ID, name: 'DBMS', code: 'CS8492', semester: 3, _count: { resources: 0 } },
    ]);
    prismaMock.subject.count.mockResolvedValue(1);

    // Simulate Redis going offline
    fakeRedis.failAllCommands = true;
    fakeRedis.isReady = false;

    // Public read endpoint MUST NOT return 500
    const publicRes = await request(app).get('/api/subjects');
    expect(publicRes.status).toBe(200);
    expect(publicRes.headers['x-cache']).toBe('BYPASS');

    // Protected auth endpoint MUST NOT silently trust a potentially revoked token when Redis is down
    const { token } = signSessionToken(
      { id: JUNIOR_ID, gsuiteEmail: 'junior@iiests.ac.in', role: 'JUNIOR' },
      TEST_SECRET
    );
    const authRes = await request(app).get('/api/auth/me').set('Cookie', [`token=${token}`]);
    expect(authRes.status).toBe(503);
  });

  it('SEC-01: GET /api/admins queries strictly role: ADMIN', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: ADMIN_ID,
      gsuiteEmail: 'admin@iiests.ac.in',
      role: 'ADMIN',
      name: 'Admin',
    });
    prismaMock.user.findMany.mockResolvedValue([
      { id: ADMIN_ID, name: 'Admin', gsuiteEmail: 'admin@iiests.ac.in', role: 'ADMIN', createdAt: new Date(), updatedAt: new Date() },
    ]);
    prismaMock.user.count.mockResolvedValue(1);

    const { token: adminToken } = signSessionToken(
      { id: ADMIN_ID, gsuiteEmail: 'admin@iiests.ac.in', role: 'ADMIN' },
      TEST_SECRET
    );

    const res = await request(app).get('/api/admins').set('Cookie', [`token=${adminToken}`]);
    expect(res.status).toBe(200);
    expect(prismaMock.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { role: 'ADMIN' },
      })
    );
  });

  it('SEC-02 & SEC-03: Blocks javascript:/data: URLs and uses valid 60-char bcrypt dummy hash', async () => {
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isValidHttpUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isValidHttpUrl('https://github.com/student')).toBe(true);
    expect(isValidGoogleDriveUrl('http://drive.google.com/file/d/123/view')).toBe(false);
    expect(isValidGoogleDriveUrl('https://drive.google.com/file/d/123/view')).toBe(true);

    // Valid 60-char bcrypt hash
    expect(VALID_DUMMY_BCRYPT_HASH.length).toBe(60);
    expect(VALID_DUMMY_BCRYPT_HASH.startsWith('$2a$10$')).toBe(true);
    const compareResult = await bcrypt.compare('wrong-password', VALID_DUMMY_BCRYPT_HASH);
    expect(compareResult).toBe(false);
  });

  it('SEC-04 & Pagination validation: Hides unexpected production errors and rejects invalid limit/cursor', async () => {
    // Invalid pagination limit (>100) returns 400
    const badLimit = await request(app).get('/api/resources?limit=500');
    expect(badLimit.status).toBe(400);

    // Invalid cursor format returns 400
    const badCursor = await request(app).get('/api/resources?cursor=not-a-cuid!');
    expect(badCursor.status).toBe(400);

    // Unexpected DB error in production does NOT leak raw error string
    process.env.NODE_ENV = 'production';
    prismaMock.resource.findMany.mockRejectedValueOnce(
      new Error('password authentication failed for host secret-neon.aws.neon.tech')
    );
    const errRes = await request(app).get('/api/resources?page=1&limit=10');
    expect(errRes.status).toBe(500);
    expect(errRes.body.message).toBe('Internal Server Error');
    expect(errRes.body.stack).toBeUndefined();
    process.env.NODE_ENV = 'test';
  });
});
