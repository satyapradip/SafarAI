const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { describe, it, before, after } = require('node:test');
const { readProviderSecret } = require('./provider-secret.cjs');

const root = path.resolve(__dirname, '../..');
// Reuse the YAML parser distributed with the workspace's pinned ESLint tooling.
const yaml = createRequire(require.resolve('eslint/package.json'))('js-yaml');
const repoFile = name => fs.readFileSync(path.join(root, name), 'utf8');
const names = ['gmail_user', 'gmail_app_password', 'recovery_email_from'];
const stagingKey = name => path.join(mounts, name);
let dir, mounts;
before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safarai-gmail-test-'));
  mounts = path.join(dir, 'mounts');
  fs.mkdirSync(mounts);
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

it('parses the base and overlay YAML and permits only API mail settings and file-backed mounts', () => {
  const base = yaml.load(repoFile('compose.staging.yaml'));
  const overlay = yaml.load(repoFile('compose.staging.gmail.yaml'));
  assert.deepEqual(Object.keys(overlay).sort(), ['secrets', 'services']);
  assert.deepEqual(Object.keys(overlay.services), ['api']);
  assert.deepEqual(Object.keys(overlay.services.api).sort(), ['environment', 'secrets']);
  assert.deepEqual(overlay.services.api.secrets, names);
  assert.deepEqual(Object.keys(overlay.secrets), names);
  for (const name of names) {
    assert.equal(base.secrets[name], undefined);
    const ref = overlay.secrets[name];
    assert.deepEqual(Object.keys(ref), ['file']);
    assert.match(ref.file, /^\$\{STAGING_SECRETS_DIR:\?[^}]+\}\//);
    assert.equal(ref.file.split('/').at(-1), name.replaceAll('_', '-'));
  }
  const { RECOVERY_PUBLIC_ORIGIN, ...transport } = overlay.services.api.environment;
  assert.match(RECOVERY_PUBLIC_ORIGIN, /^\$\{STAGING_ORIGIN:\?[^}]+\}$/);
  assert.deepEqual(transport, { RECOVERY_SMTP_HOST: 'smtp.gmail.com', RECOVERY_SMTP_PORT: '465' });
  assert.deepEqual(base.services.api.networks, ['app', 'data']);
  assert.ok(base.networks.app.internal && base.networks.data.internal);
  assert.equal(base.services.api.ports, undefined);
  assert.match(repoFile('backend/Dockerfile'), /^COPY infra\/staging\/provider-secret\.cjs infra\/staging\/hosted-origin\.sh \/usr\/local\/lib\/safarai\/$/m);
});

describe('Gmail secret input', () => {
  const read = (name, data) => {
    const file = stagingKey(name);
    fs.writeFileSync(file, data);
    return readProviderSecret(file);
  };
  it('rejects a missing mount without printing its contents', () => {
    const child = spawnSync(process.execPath, [path.join(__dirname, 'provider-secret.cjs'), stagingKey(names[0])], { encoding: 'utf8' });
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.equal(child.stderr.trim(), 'Invalid or unreadable provider secret mount.');
  });
  for (const [label, value] of Object.entries({
    empty: '', whitespace: ' ', multiline: 'a@example.test\nb@example.test',
    extraNewline: 'a@example.test\n\n', nul: 'a@example.test\0', carriageReturn: 'a@example.test\r',
    displayName: 'Someone <a@example.test>', malformedMailbox: 'no-at-sign', invalidDomain: 'a@-example.test',
  })) {
    it('rejects ' + label, () => assert.throws(() => read(names[0], value)));
  }
  it('rejects malformed sender, wrong password length, embedded spaces and unknown mounts', () => {
    assert.throws(() => read(names[2], 'missing-domain@'));
    assert.throws(() => read(names[1], randomBytes(4).toString('hex')));
    assert.throws(() => read(names[1], ' '.repeat(16)));
    assert.throws(() => read('unexpected', 'one-line'));
  });
  it('accepts one value with no newline, LF, or CRLF', () => {
    const generated = randomBytes(8).toString('hex');
    for (const ending of ['', '\n', '\r\n']) {
      assert.ok(read(names[1], generated + ending) === generated);
      assert.ok(read(names[2], 'sender@example.test' + ending) === 'sender@example.test');
    }
  });
});

it('executes the staging entrypoint with fixture mounts, with Gmail disabled, enabled and incomplete', () => {
  // Relocate only absolute image paths. Execute the real shell logic using entirely synthetic mounts.
  for (const file of ['api.sh', 'read-secret.sh', 'hosted-origin.sh']) {
    const content = repoFile('infra/staging/' + file).replaceAll('/run/secrets/', './mounts/')
      .replaceAll('/usr/local/lib/safarai/', './');
    fs.writeFileSync(path.join(dir, file), content);
  }
  fs.copyFileSync(path.join(__dirname, 'provider-secret.cjs'), path.join(dir, 'provider-secret.cjs'));
  const infrastructureMounts = yaml.load(repoFile('compose.staging.yaml')).services.api.secrets;
  for (const name of infrastructureMounts) {
    fs.writeFileSync(stagingKey(name), randomBytes(32).toString('hex'));
  }
  const probe = path.join(dir, 'probe.cjs');
  fs.writeFileSync(probe, [
    "const fs = require('node:fs');",
    "const mailKeys = ['RECOVERY_SMTP_USER', 'RECOVERY_SMTP_PASSWORD', 'RECOVERY_EMAIL_FROM'];",
    "const mountNames = process.argv.slice(2);",
    "for (const key of ['MISTRAL_API_KEY', 'GEMINI_API_KEY']) {",
    " const expected = process.env.STAGING_AI_ENABLED === '1' ? fs.readFileSync('./mounts/' + key.toLowerCase(), 'utf8') : undefined;",
    " if (process.env[key] !== expected) process.exit(5);",
    "}",
    "for (const [index, key] of mailKeys.entries()) {",
    " const name = mountNames[index];",
    " const expected = process.env.RECOVERY_SMTP_HOST ? fs.readFileSync('./mounts/' + name, 'utf8') : undefined;",
    " if (process.env[key] !== expected) process.exit(4);",
    "}",
  ].join('\n'));
  const sh = process.platform === 'win32' ? path.join(process.env.ProgramFiles, 'Git', 'bin', 'sh.exe') : '/bin/sh';
  function run(enabled, ai = false, origin = 'https://synthetic.example.test') {
    const env = { ...process.env };
    for (const key of Object.keys(env)) if (key.startsWith('RECOVERY_')) delete env[key];
    delete env.MISTRAL_API_KEY;
    delete env.GEMINI_API_KEY;
    env.CORS_ORIGIN = origin;
    env.STAGING_AI_ENABLED = ai ? '1' : '0';
    if (enabled) {
      env.RECOVERY_SMTP_HOST = 'smtp.gmail.com';
      env.RECOVERY_PUBLIC_ORIGIN = env.CORS_ORIGIN;
    }
    const result = spawnSync(sh, ['api.sh', 'node', 'probe.cjs', ...names], { cwd: dir, env, encoding: 'utf8' });
    if (result.error) throw result.error;
    assert.equal(result.stdout, '');
    return result;
  }
  for (const name of names) fs.rmSync(stagingKey(name), { force: true });
  assert.equal(run(false).status, 0);
  fs.writeFileSync(stagingKey(names[0]), 'account@example.test');
  fs.writeFileSync(stagingKey(names[1]), randomBytes(8).toString('hex'));
  const incomplete = run(true);
  assert.equal(incomplete.status, 1);
  assert.equal(incomplete.stderr.trim(), 'Invalid or unreadable provider secret mount.');
  fs.writeFileSync(stagingKey(names[2]), 'sender@example.test');
  assert.equal(run(true).status, 0);
  assert.notEqual(run(true, false, 'http://localhost:3000').status, 0);
  assert.notEqual(run(false, true).status, 0);
  for (const key of ['mistral_api_key', 'gemini_api_key']) {
    fs.writeFileSync(stagingKey(key), randomBytes(24).toString('hex'));
  }
  assert.equal(run(false, true).status, 0);
  assert.equal(run(true, true).status, 0);
  for (const value of ['', 'two\nlines', 'contains spaces', 'a'.repeat(4097)]) {
    fs.writeFileSync(stagingKey('gemini_api_key'), value);
    assert.notEqual(run(false, true).status, 0);
  }
});

it('renders the correct gateway host and socket origin and rejects invalid hosted inputs', () => {
  const sh = process.platform === 'win32' ? path.join(process.env.ProgramFiles, 'Git', 'bin', 'sh.exe') : '/bin/sh';
  const script = repoFile('infra/staging/gateway.sh').replaceAll('/opt/safarai/', './')
    .replaceAll('/tmp/safarai-nginx.conf', './rendered.conf')
    .replace("exec nginx -c ./rendered.conf -g 'daemon off;'", 'exit 0');
  fs.writeFileSync(path.join(dir, 'gateway.sh'), script);
  for (const file of ['hosted-origin.sh', 'nginx.conf']) fs.copyFileSync(path.join(__dirname, file), path.join(dir, file));
  const render = origin => spawnSync(sh, ['gateway.sh'], { cwd: dir, env: { ...process.env, STAGING_ORIGIN: origin } }).status;
  for (const origin of ['https://sample.example.test', 'https://sample.example.test:8443', 'http://localhost:3000']) {
    assert.equal(render(origin), 0);
    const config = fs.readFileSync(path.join(dir, 'rendered.conf'), 'utf8');
    assert.ok(config.includes("'" + origin + "' 0;"));
    const local = origin.startsWith('http:');
    assert.ok(config.includes('server_name ' + (local ? 'localhost 127.0.0.1' : new URL(origin).hostname) + ';'));
    assert.ok(config.includes('proxy_set_header X-Forwarded-Proto ' + (local ? '$scheme' : 'https') + ';'));
    assert.ok(config.includes('proxy_set_header Host ' + (local ? '$http_host' : new URL(origin).host) + ';'));
    assert.doesNotMatch(config, /@[A-Z_]+@/);
  }
  for (const origin of ['', 'http://staging.example.test', 'https://127.0.0.1', 'https://a.test/path',
    'https://a.test?x', 'https://a.test:65536', 'https://a.test:443', 'https://a.test\nextra', 'https://user@a.test']) {
    assert.notEqual(render(origin), 0);
  }
});
