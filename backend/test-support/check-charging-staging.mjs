// Run from the repository root after building @safarai/types. Only public, read-only lookups.
import { discoveryResultSchema } from '@safarai/types';

const target = process.argv[2] ?? '';
const url = URL.canParse(target) ? new URL(target) : null;
const local = url?.protocol === 'http:' && url.hostname === '127.0.0.1';
if (
  !url ||
  (!local && url.protocol !== 'https:') ||
  url.origin !== target.replace(/\/$/, '') ||
  ['safarai-api.onrender.com', 'safar-ai-seven.vercel.app'].includes(
    url.hostname.replace(/\.$/, '')
  )
) {
  console.error(
    'Supply an isolated staging HTTPS origin without a path, credentials or parameters.'
  );
  process.exit(1);
}

async function read(path, body) {
  const response = await fetch(new URL('/api/v1/' + path, url), {
    redirect: 'error',
    signal: AbortSignal.timeout(body ? 45000 : 90000),
    ...(body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
    return null;
  if (body && !response.headers.get('cache-control')?.includes('no-store')) return null;
  return response.json();
}

async function check(label, work) {
  try {
    if (await work()) return;
  } catch {
    // Suppress request, response and exception data. Only report the failing step.
  }
  console.error('Check failed — ' + label);
  process.exitCode = 1;
}

await check('Database and Redis readiness', async () => {
  const health = await read('health/ready');
  return (
    health?.status === 'READY' && health.checks?.database === 'ok' && health.checks?.redis === 'ok'
  );
});
if (process.exitCode) process.exit(1);
console.info('Database and Redis ready');
await check('Place search', async () => {
  const places = await read('places/search', { query: 'Lucknow' });
  return places?.success && Array.isArray(places.data) && places.data.length > 0;
});

const searches = [
  ['Kanpur', { latitude: 26.4499, longitude: 80.3319 }],
  ['Varanasi', { latitude: 25.3176, longitude: 82.9739 }],
  [
    'Lucknow to Howrah',
    { latitude: 26.85, longitude: 80.9995 },
    { latitude: 22.5892, longitude: 88.3433 },
  ],
];
for (const [label, origin, destination] of searches) {
  await check(label, async () => {
    const result = await read('stations/discover', {
      kind: 'chargers',
      origin,
      destination,
      radiusKm: 25,
    });
    if (!result?.success) return false;
    const data = discoveryResultSchema.parse(result.data);
    const historical = data.items.filter((r) => r.snapshotDate);
    const ola = data.sources.includes('Ola Maps');
    const ocm = data.sources.includes('Open Charge Map');
    const saved = data.sources.includes('SafarAI');
    console.info(label, {
      saved,
      ola,
      ocm,
      unavailableSources: data.failedSources.length,
      listings: data.items.length,
      historical: historical.length,
      operatorObservations: data.items.filter((r) => r.observedAt).length,
      gapKm: data.largestGapKm,
    });
    return (
      saved &&
      ola &&
      ocm &&
      !data.failedSources.length &&
      (!destination || data.largestGapKm !== null) &&
      historical.every(
        (r) => r.status === 'UNKNOWN' && !r.observedAt && !r.stationId && r.roadMeters === null
      )
    );
  });
}
if (!process.exitCode)
  console.info('Service checks passed. Verify charger coverage and access separately.');
