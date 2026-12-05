import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import express from 'express';
import pg from 'pg';
import { signSessionToken } from './authMiddleware.ts';
import { dbCreateUser, initAndSeedTalkSasaDb } from './talksasaDb.ts';
import { attachTalkSasaRoutes } from './talksasaRoutes.ts';

async function exerciseEnquiryRoutes() {
  await initAndSeedTalkSasaDb();
  const teacherId = `teacher_${randomUUID()}`;
  await dbCreateUser({
    uid: teacherId, displayName: 'Teacher', email: `${teacherId}@example.test`,
    role: 'teacher', status: 'active', passwordHash: null,
    activeStudentCount: 0, xp: 0, level: 1, streakDays: 0,
    soundEnabled: true, reducedMotion: false, theme: 'light',
  });
  const adminToken = signSessionToken('superadmin_talksasa_root', 'admin');
  const teacherToken = signSessionToken(teacherId, 'teacher');
  const app = express();
  app.use(express.json());
  attachTalkSasaRoutes(app);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const request = (path: string, method = 'GET', token?: string, body?: unknown) =>
    fetch(`${base}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  try {
    const sent = await request('/api/data/enquiries', 'POST', undefined, {
      fullName: 'Test Sender', email: 'sender@example.test', message: 'Please contact our school.',
    });
    assert.equal(sent.status, 201);
    const { enquiry: { id } } = await sent.json();
    const routes: Array<[string, string, unknown?]> = [
      ['/api/data/admin/enquiries', 'GET'],
      ['/api/data/admin/enquiries/unread-count', 'GET'],
      ['/api/data/admin/enquiries/mark-all-read', 'POST'],
      [`/api/data/admin/enquiries/${id}`, 'PATCH', { status: 'read' }],
      [`/api/data/admin/enquiries/${id}`, 'DELETE'],
    ];
    for (const [path, method, body] of routes) {
      assert.equal((await request(path, method, undefined, body)).status, 401);
      assert.equal((await request(path, method, teacherToken, body)).status, 403);
    }

    const list = await request(routes[0][0], 'GET', adminToken);
    assert.equal(list.status, 200);
    const listed = await list.json();
    assert.ok(listed.enquiries.some((item: { id: string }) => item.id === id));
    assert.equal((await (await request(routes[1][0], 'GET', adminToken)).json()).unreadCount, 1);
    assert.equal((await request(routes[3][0], 'PATCH', adminToken, { status: 'read' })).status, 200);
    assert.equal((await (await request(routes[1][0], 'GET', adminToken)).json()).unreadCount, 0);
    assert.equal((await request(routes[3][0], 'PATCH', adminToken, { status: 'unread' })).status, 200);
    assert.equal((await (await request(routes[2][0], 'POST', adminToken)).json()).updatedCount, 1);
    assert.equal((await request(routes[4][0], 'DELETE', adminToken)).status, 200);
    assert.equal((await (await request(routes[0][0], 'GET', adminToken)).json()).enquiries.length, 0);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test('enquiries are delivered to admins and protected from other users', async () => {
  const previousUrl = process.env.DATABASE_URL;
  const previousEnv = process.env.NODE_ENV;
  delete process.env.DATABASE_URL;
  process.env.NODE_ENV = 'development';
  try {
    await exerciseEnquiryRoutes();
  } finally {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
  }
});

test('enquiry routes persist in PostgreSQL', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const previousUrl = process.env.DATABASE_URL;
  const previousEnv = process.env.NODE_ENV;
  const url = new URL(process.env.TEST_DATABASE_URL!);
  const client = new pg.Client({ connectionString: url.toString() });
  const schema = `enquiries_test_${randomUUID().replaceAll('-', '')}`;
  await client.connect();
  await client.query(`CREATE SCHEMA "${schema}"`);
  url.searchParams.set('options', `-c search_path=${schema}`);
  process.env.DATABASE_URL = url.toString();
  process.env.NODE_ENV = 'production';
  try {
    await exerciseEnquiryRoutes();
  } finally {
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
    if (previousEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnv;
    await client.query(`DROP SCHEMA "${schema}" CASCADE`);
    await client.end();
  }
});
