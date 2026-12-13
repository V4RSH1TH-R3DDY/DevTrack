import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDatabase, Issue } from '../src/models.js';

const mongoUri = process.env.TEST_MONGODB_URI;
const dbName = `devtrack_test_${randomUUID().replaceAll('-', '')}`;
const config = {
  origin: 'http://localhost:5173',
  jwtSecret: 'devtrack-api-integration-test-only-secret',
  secureCookies: false,
};

test('authenticated project and issue workflow against MongoDB', async (t) => {
  assert.ok(mongoUri, 'Set TEST_MONGODB_URI to a local replica set or test cluster.');
  let server;
  async function start() {
    server = createApp(config).listen(0, '127.0.0.1');
    await once(server, 'listening');
  }
  async function stop() {
    if (server?.listening) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  t.after(async () => {
    await stop();
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await connectDatabase(mongoUri, { dbName });
  await start();

  async function request(method, path, { data, cookie, origin = config.origin, status = 200 } = {}) {
    const headers = {};
    if (origin) headers.Origin = origin;
    if (cookie) headers.Cookie = cookie;
    if (data !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method, headers, body: data === undefined ? undefined : JSON.stringify(data),
    });
    const body = response.status === 204 ? undefined : await response.json();
    if (Array.isArray(status)) assert.ok(status.includes(response.status), `${method} ${path}: ${JSON.stringify(body)}`);
    else assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(body)}`);
    return { body, status: response.status, cookie: response.headers.get('set-cookie') };
  }

  const credentials = (name) => ({ name, email: `${name.toLowerCase()}@example.test`, password: 'integration-test' });
  async function register(name) {
    const result = await request('POST', '/auth/register', { data: credentials(name), status: 201 });
    assert.match(result.cookie, /HttpOnly/i);
    assert.match(result.cookie, /SameSite=Lax/i);
    assert.equal(result.body.passwordHash, undefined);
    return { id: result.body._id, cookie: result.cookie.split(';')[0] };
  }

  await request('GET', '/health');
  await request('GET', '/projects', { status: 401 });
  await request('POST', '/auth/register', { data: credentials('Owner'), origin: 'https://elsewhere.example', status: 403 });
  const owner = await register('Owner');
  const member = await register('Member');
  const visitor = await register('Visitor');
  await request('POST', '/auth/register', { data: { ...credentials('Owner'), email: ' OWNER@EXAMPLE.TEST ' }, status: 409 });
  await request('POST', '/auth/login', { data: { email: 'owner@example.test', password: 'wrong' }, status: 401 });
  await request('GET', '/auth/me', { cookie: owner.cookie });
  const expired = jwt.sign({}, config.jwtSecret, { subject: owner.id, expiresIn: -1 });
  await request('GET', '/auth/me', { cookie: `devtrack_session=${expired}`, status: 401 });

  const { body: project } = await request('POST', '/projects', { ...owner, data: { name: 'Portal' }, status: 201 });
  const projectUrl = `/projects/${project._id}`;
  await request('GET', projectUrl, { ...member, status: 404 });
  await request('GET', '/projects/not-an-id', { ...owner, status: 400 });
  const membership = { ...owner, data: { email: credentials('Member').email } };
  await request('POST', `${projectUrl}/members`, membership);
  const { body: repeated } = await request('POST', `${projectUrl}/members`, membership);
  assert.deepEqual(repeated.members.map(({ _id }) => _id), [owner.id, member.id]);
  await request('POST', `${projectUrl}/members`, { ...member, data: { email: credentials('Visitor').email }, status: 403 });
  await request('PATCH', projectUrl, { ...member, data: { name: 'Denied' }, status: 403 });
  await request('PATCH', projectUrl, { ...owner, data: { name: 'Portal v2' } });
  await request('DELETE', projectUrl, { ...member, status: 403 });

  const issuesUrl = `${projectUrl}/issues`;
  const fields = { title: 'Login [preview] fails', description: 'Valid credentials rejected', type: 'BUG', priority: 'HIGH' };
  await request('POST', issuesUrl, { ...owner, data: { ...fields, assignee: visitor.id }, status: 400 });
  await request('POST', issuesUrl, { ...owner, data: { ...fields, status: 'RESOLVED' }, status: 400 });
  const { body: bug } = await request('POST', issuesUrl, { ...owner, data: { ...fields, assignee: member.id }, status: 201 });
  const issueUrl = `/issues/${bug._id}`;
  assert.equal(bug.status, 'OPEN');
  const { body: assigned } = await request('GET', '/users/me/issues', member);
  assert.deepEqual(assigned.map(({ _id }) => _id), [bug._id]);
  assert.equal(assigned[0].projectId.name, 'Portal v2');
  await request('GET', issuesUrl, { ...visitor, status: 404 });
  await request('GET', issueUrl, { ...visitor, status: 404 });
  await request('PATCH', issueUrl, { ...visitor, data: { title: 'Denied' }, status: 404 });
  await request('DELETE', issueUrl, { ...member, status: 403 });
  await request('PATCH', issueUrl, { ...member, data: { status: 'RESOLVED' }, status: 409 });
  for (const status of ['IN_PROGRESS', 'RESOLVED', 'OPEN']) {
    const updated = await request('PATCH', issueUrl, { ...member, data: { status } });
    assert.equal(updated.body.status, status);
  }
  await request('PATCH', issueUrl, { ...member, data: { title: 'Updated [preview] bug', status: 'OPEN' } });
  const other = await request('POST', issuesUrl, { ...member, data: { ...fields, title: 'Separate task', priority: 'LOW' }, status: 201 });
  const { body: filtered } = await request('GET', `${issuesUrl}?q=%5Bpreview%5D&status=OPEN&priority=HIGH&assignee=${member.id}`, member);
  assert.deepEqual(filtered.map(({ _id }) => _id), [bug._id]);
  const { body: unassigned } = await request('GET', `${issuesUrl}?assignee=unassigned`, member);
  assert.deepEqual(unassigned.map(({ _id }) => _id), [other.body._id]);
  await request('DELETE', `/issues/${other.body._id}`, { ...member, status: 204 });

  const { body: stats } = await request('GET', '/dashboard/stats', member);
  assert.deepEqual(stats, { totalProjects: 1, totalIssues: 1, byStatus: { OPEN: 1, IN_PROGRESS: 0, RESOLVED: 0 } });
  const { body: outsiderStats } = await request('GET', '/dashboard/stats', visitor);
  assert.equal(outsiderStats.totalIssues, 0);
  assert.equal(outsiderStats.totalProjects, 0);

  await stop();
  await mongoose.disconnect();
  await connectDatabase(mongoUri, { dbName });
  await start();
  const { body: persisted } = await request('GET', issueUrl, member);
  assert.equal(persisted.title, 'Updated [preview] bug');

  await Promise.all([
    request('POST', issuesUrl, { ...member, data: fields, status: [201, 404] }),
    request('DELETE', projectUrl, { ...owner, status: 204 }),
  ]);
  assert.equal(await Issue.countDocuments({ projectId: project._id }), 0);
  await request('GET', projectUrl, { ...owner, status: 404 });
  await request('GET', issueUrl, { ...member, status: 404 });
  const logout = await request('POST', '/auth/logout', { ...owner, status: 204 });
  assert.match(logout.cookie, /devtrack_session=;/);
});
