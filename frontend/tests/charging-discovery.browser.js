// Run against the local production build. Every external request is blocked or answered by a fixture.
async (page) => {
  const web = 'http://127.0.0.1:3196';
  const ctx = page.context();
  await ctx.grantPermissions(['geolocation'], { origin: web });
  await ctx.setGeolocation({ latitude: 26.85, longitude: 80.9995 });
  const assert = (ok, message) => {
    if (!ok) throw Error(message);
  };
  const queries = [];
  const providerCalls = [];
  let fail = false;
  await ctx.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== web) {
      if (/olamaps|openchargemap|photon|overpass|opentopo/i.test(url.hostname))
        providerCalls.push(url.hostname);
      return route.abort();
    }
    if (url.pathname.startsWith('/socket.io')) return route.abort();
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    const respond = (data) => route.fulfill({ json: { success: true, data } });
    if (url.pathname.endsWith('/stations')) return respond([]);
    if (!url.pathname.endsWith('/stations/discover'))
      return route.fulfill({ status: 401, json: { success: false } });
    const input = route.request().postDataJSON();
    queries.push(input);
    if (fail) return route.fulfill({ status: fail, json: { success: false } });
    const chargers = input.kind === 'chargers';
    return respond({
      sources: ['SafarAI', 'Open Charge Map'],
      failedSources: ['Operator'],
      limited: true,
      largestGapKm: null,
      placesEnabled: true,
      radiusKm: input.radiusKm,
      unverifiedPlugs: chargers ? [{
        name: 'Fixture unverified plug', source: 'Ola Maps', unverifiedPlug: true,
        latitude: 26.87, longitude: 81.02, fetchedAt: new Date().toISOString(),
        connectors: [], powerKw: null, status: 'UNKNOWN', stationId: null,
        distanceMeters: 3000, alongMeters: null, roadMeters: null, roadMinutes: null, observedAt: null,
      }] : [],
      items:
        input.radiusKm === 5
          ? []
          : [
              {
                name: chargers ? 'Fixture local charger' : 'Fixture park',
                source: 'Fixture',
                fetchedAt: new Date().toISOString(),
                connectors: [],
                powerKw: null,
                latitude: 26.86,
                longitude: 81.01,
                distanceMeters: 1510,
                alongMeters: null,
                roadMeters: 2210,
                roadMinutes: 7,
                status: 'UNKNOWN',
                observedAt: null,
                stationId: null,
              },
              ...(chargers
                ? [
                    {
                      name: 'Fixture historical listing',
                      source: 'India directory (BEE, Oct 2025)',
                      snapshotDate: '2025-10-26',
                      fetchedAt: new Date().toISOString(),
                      connectors: ['CCS2'],
                      powerKw: null,
                      latitude: 26.87,
                      longitude: 81.02,
                      distanceMeters: 3010,
                      alongMeters: null,
                      roadMeters: null,
                      roadMinutes: null,
                      status: 'UNKNOWN',
                      observedAt: null,
                      stationId: null,
                    },
                  ]
                : []),
            ],
    });
  });
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 812 });
    await page.goto(web + '/stations');
    await page.getByRole('button', { name: 'Use my location', exact: true }).click();
    const panel = page.getByTestId('discovery');
    await panel.getByText('Availability unknown', { exact: false }).first().waitFor();
    await panel.getByText('Historical listing · 26 Oct 2025', { exact: true }).waitFor();
    await panel.getByText(/Unofficial republication/).waitFor();
    await panel.getByText(/7 min/).waitFor();
    await panel.getByText(/Incomplete results/).waitFor();
    await panel.getByText(/Sources that responded/).waitFor();
    await panel.getByText('Plug type unknown (1)').click();
    await panel.getByText(/Fixture unverified plug/).waitFor();
    await panel.getByText(/excluded from charging plans/).waitFor();
    assert(
      queries.at(-1).origin.latitude === 26.85 && queries.at(-1).origin.longitude === 80.9995,
      'GPS coordinates crossed'
    );
    assert(!('distanceMeters' in queries.at(-1)), 'browser supplied a distance');
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'viewport overflow ' + width
    );
    await panel.getByRole('button', { name: 'Places to visit' }).click();
    await panel.getByText('Fixture park', { exact: false }).waitFor();
    assert(
      !(await panel.getByText('Availability unknown', { exact: false }).count()),
      'old charger details survived'
    );
    await panel.getByLabel('Search radius').selectOption('5');
    await panel.getByText(/No matches/).waitFor();
    fail = 404;
    await panel.getByRole('button', { name: 'Refresh' }).click();
    await panel.getByRole('alert').filter({hasText: 'missing from this API deployment'}).waitFor();
    assert(!(await panel.getByText(/No matches/).count()), 'failed request rendered as empty results');
    fail = 503;
    await panel.getByRole('button', { name: 'Refresh' }).click();
    await panel.getByRole('alert').filter({hasText: 'Search unavailable'}).waitFor();
    fail = false;
    await panel.getByRole('button', { name: 'Refresh' }).click();
    await panel.getByText(/No matches/).waitFor();
  }
  assert(!providerCalls.length, 'direct browser request to a provider');
  return 'PASS: discovery on mobile and desktop, partial results, category and radius changes, outage and retry.';
}
