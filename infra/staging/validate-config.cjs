const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const docker = process.argv[2] || 'docker';
const windows = process.platform === 'win32';
const fixtureDirectory = windows ? 'C:/safarai-static-placeholder' : '/safarai-static-placeholder';
const stagingOrigin = 'http://localhost:3000';
const args = ['compose', '--env-file', windows ? 'NUL' : '/dev/null', '-f', 'compose.staging.yaml'];
const env = { ...process.env, STAGING_SECRETS_DIR: fixtureDirectory, STAGING_ORIGIN: stagingOrigin };
const dir = (name) => path.join(root, name);
const source = (name) => readFileSync(dir(name), 'utf8');

const config = JSON.parse(execFileSync(docker, [...args, 'config', '--format', 'json'], {
  cwd: root,
  env,
  encoding: 'utf8',
}));
const { gateway, web, api, migrate, postgres, redis } = config.services;
assert.deepEqual(Object.keys(config.services).sort(), ['api', 'gateway', 'migrate', 'postgres', 'redis', 'web']);
assert.equal(config.networks.app.internal, true);
assert.equal(config.networks.data.internal, true);
assert.deepEqual(Object.keys(gateway.networks).sort(), ['app', 'edge']);
assert.deepEqual(Object.keys(web.networks), ['app']);
assert.deepEqual(Object.keys(api.networks).sort(), ['app', 'data']);
for (const service of [postgres, redis, migrate]) {
  assert.deepEqual(Object.keys(service.networks), ['data']);
}
for (const service of [web, api, postgres, redis, migrate]) {
  assert.equal(service.ports, undefined);
  assert.equal(service.privileged, undefined);
}
assert.equal(gateway.ports.length, 1);
assert.equal(gateway.ports[0].host_ip, '127.0.0.1');
assert.match(source('infra/staging/nginx.conf'),
  /map \$http_origin \$reject_socket_origin \{\s+default 1;\s+'' 0;\s+'http:\/\/localhost:3000' 0;/);
assert.match(source('infra/staging/nginx.conf'),
  /location \/socket\.io\/ \{\s+if \(\$reject_socket_origin\) \{ return 403; \}/);
assert.equal(api.depends_on.migrate.condition, 'service_completed_successfully');
assert.equal(api.depends_on.postgres.condition, 'service_healthy');
assert.equal(api.depends_on.redis.condition, 'service_healthy');
assert.match(api.healthcheck.test.join(' '), /\/api\/v1\/health\/ready/);
assert.equal(migrate.restart, 'no');
assert.equal(redis.user, 'redis');
assert.equal(postgres.volumes[0].type, 'volume');
assert.equal(redis.volumes[0].type, 'volume');
assert.equal(api.environment.CORS_ORIGIN, stagingOrigin);
assert.equal(api.environment.NODE_ENV, 'production');
assert.equal(api.environment.DEMO_MODE, 'false');
assert.equal(web.build.args.NEXT_PUBLIC_API_URL, stagingOrigin + '/api/v1');
assert.equal(web.build.args.NEXT_PUBLIC_WS_URL, stagingOrigin);
assert.deepEqual(Object.keys(web.build.args).sort(), ['NEXT_PUBLIC_API_URL', 'NEXT_PUBLIC_WS_URL']);
assert.deepEqual(api.secrets.map(({ source }) => source).sort(),
  ['jwt_access', 'jwt_refresh', 'postgres_runtime', 'redis_password']);
assert.deepEqual(migrate.secrets.map(({ source }) => source), ['postgres_migrator']);
assert.equal(Object.keys(config.secrets).length, 6);
assert.equal(web.secrets, undefined);
assert.equal(api.env_file, undefined);
assert.equal(Object.keys(api.environment).some((key) => /SECRET|TOKEN|PASSWORD|DATABASE_URL|REDIS_URL/.test(key)), false);
for (const name of ['frontend/Dockerfile', 'backend/Dockerfile']) {
  const dockerfile = source(name);
  assert.match(dockerfile, /^FROM node:24\.22\.1-bookworm-slim/m);
  assert.match(dockerfile, /^USER node$/m);
  assert.match(dockerfile, /--frozen-lockfile/);
  assert.doesNotMatch(dockerfile, /^ARG (?!NEXT_PUBLIC_)/m);
}
assert.match(source('backend/Dockerfile'), /^CMD \["node", "dist\/index\.js"\]$/m);
assert.match(source('infra/staging/api.sh'), /^exec "\$@"$/m);
assert.doesNotMatch(source('infra/staging/api.sh'), /\bprisma\b/);
assert.match(source('infra/staging/migrate.sh'), /migrate deploy/);
assert.match(source('infra/staging/redis.sh'), /--maxmemory-policy noeviction/);
assert.match(source('infra/staging/postgres-init.sh'), /CREATE EXTENSION IF NOT EXISTS postgis/);
assert.match(source('infra/staging/runtime-grants.sql'), /REVOKE ALL PRIVILEGES ON TABLE public\._prisma_migrations/);

const migrations = readdirSync(dir('backend/prisma/migrations'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
assert.deepEqual(migrations.map((entry) => entry.split('_')[0]), ['0001', '0002', '0003', '0004', '0005', '0006']);
for (const migration of migrations) {
  assert.ok(existsSync(dir('backend/prisma/migrations/' + migration + '/migration.sql')));
}
const ignores = source('.dockerignore').split(/\r?\n/);
for (const rule of ['.git', '**/.env*', '**/*.key', '**/node_modules', '**/dist', '**/*.log', '**/*.dump', '**/uploads']) {
  assert.ok(ignores.includes(rule), 'Missing Docker context exclusion: ' + rule);
}
assert.doesNotMatch(source('.dockerignore'), /^(pnpm-lock\.yaml|backend|frontend|packages)(?:\/.*)?$/m);
assert.match(source('.nvmrc').trim(), /^24\.22\.1$/);
assert.equal(JSON.parse(source('package.json')).packageManager, 'pnpm@11.22.0');

console.log('Staging Compose, isolation, secret mounts, Dockerfile guards and migration order verified statically.');
