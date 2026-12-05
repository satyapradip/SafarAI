const { cpSync, mkdirSync, rmSync } = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');

const [workspace, release] = process.argv.slice(2);
const sourceRequire = createRequire(path.join(workspace, 'package.json'));
const sourceClient = createRequire(sourceRequire.resolve('@prisma/client/package.json'));
const targetRequire = createRequire(path.join(release, 'package.json'));
const targetClient = targetRequire.resolve('@prisma/client/package.json');
const generated = path.dirname(sourceClient.resolve('.prisma/client/default'));
const destination = path.resolve(path.dirname(targetClient), '../../.prisma/client');

if (!destination.startsWith(release + path.sep)) {
  throw new Error('Deployed Prisma client resolves outside the release directory');
}
mkdirSync(path.dirname(destination), { recursive: true });
rmSync(destination, { recursive: true, force: true });
cpSync(generated, destination, { recursive: true });
