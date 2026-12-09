// Run with playwright-cli from the repository root against the combined planner/CoPilot production build.
async (page) => {
  const web = 'http://127.0.0.1:3196';
  const api = 'http://127.0.0.1:3198';
  const context = page.context();
  const assert = (value, message) => {
    if (!value) throw new Error(message);
  };
  const counts = {};
  let account = 'owner';
  let scenario = 'normal';
  const baseline = await (await context.request.get(api + '/fixture-status')).json();
  let delayReply;
  const external = [];
  const intercept = async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== web) {
      if (!url.hostname.endsWith('.tile.openstreetmap.org')) external.push(url.hostname);
      return route.abort();
    }
    if (url.pathname.startsWith('/socket.io/')) return route.abort();
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    const path = url.pathname.slice('/api/v1'.length);
    counts[path] = (counts[path] ?? 0) + 1;
    const upstream = await route.fetch({
      url: api + url.pathname + url.search,
      maxRedirects: 0,
      headers: {
        ...route.request().headers(),
        'x-fixture-traveler': account,
        'x-fixture-scenario': scenario,
      },
    });
    if (path === '/copilot/query' && delayReply) await delayReply();
    return route.fulfill({ response: upstream });
  };
  await context.route('**/*', intercept);
  const open = () =>
    page
      .getByRole('button', { name: /Ask SafarAI/ })
      .filter({ visible: true })
      .first()
      .click();
  const dialog = page.getByRole('dialog');
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 820 });
    const restored = page.waitForResponse((r) => r.url().endsWith('/auth/refresh'));
    await page.goto(web + '/trips/plan');
    await restored;
    for (const [label, query, match] of [
      ['Starting point', 'Maharashtra', 'Pune Hinjewadi'],
      ['Destination', 'Mumbai', 'Mumbai BKC'],
    ]) {
      await page.getByRole('combobox', { name: label }).fill(query);
      await page
        .getByRole('option', { name: new RegExp(match) })
        .first()
        .click();
    }
    await page
      .getByLabel(/Start date/)
      .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    await page.getByText('Electric', { exact: true }).first().click();
    await page.getByText('Fixture Tourer', { exact: true }).click();
    await page.getByLabel(/Battery level now/).fill('95');
    await page.getByLabel(/Outside temperature/).fill('25');
    await page.getByLabel(/Passengers and luggage/).fill('80');
    await page.getByText('Off', { exact: true }).first().click();
    const write = page.waitForResponse(
      (r) => r.url().endsWith('/trips/intent') && r.request().method() === 'POST'
    );
    await page.getByTestId('planner-submit').click();
    const saved = await (await write).json();
    assert(
      saved.data.intent.evParams.savedVehicleId === '22222222-2222-4222-8222-222222222222',
      'saved vehicle missing'
    );
    const tripUrl = web + '/trips/' + saved.data.sessionId;
    await page.waitForURL((url) => url.pathname === '/trips/' + saved.data.sessionId);
    const itinerary = page.waitForResponse((r) => r.url().endsWith('/itinerary/plan'));
    await page.getByTestId('itinerary-request').click();
    const planned = await (await itinerary).json();
    assert(planned.data.totalDistanceKm === 100, 'routed distance');
    await page.getByTestId('trip-facts').getByText('Not needed', { exact: true }).waitFor();
    await page.getByText('Estimate charging cost', { exact: true }).click();
    await page.getByLabel(/Consumption \(kWh/).fill('16');
    await page.getByLabel(/Electricity price/).fill('10');
    await page.getByText('Estimated 16 kWh · ₹160', { exact: true }).waitFor();
    await page.goto(web + '/stations');
    await page.getByPlaceholder('e.g. a station or network name').fill('Fixture');
    await page.getByText('CCS2', { exact: true }).first().click();
    await page.getByLabel('Minimum power').selectOption('50');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page
      .getByRole('link', { name: /View station details/ })
      .first()
      .click();
    await page.getByRole('heading', { name: 'Fixture Station' }).waitFor();
    await page.getByText(/50 kW/).first().waitFor();
    await page.goto(tripUrl);
    await page.getByTestId('trip-facts').getByText('100 km', { exact: true }).waitFor();
    await open();
    await dialog.getByText('How long is my route?', { exact: true }).click();
    await dialog.getByText(/Routed distance: 100 km/).waitFor();
    await dialog.getByText(/Saved vehicle: Fixture Tourer/).waitFor();
    const coreCounts = { ...counts };
    const afterCore = await (await context.request.get(api + '/fixture-status')).json();
    await page.keyboard.press('Escape');
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 820 });
      const folder = 'DOCS/ENGINEERING/evidence/traveler-copilot/';
      await page.screenshot({ path: folder + 'route-' + width + '.png' });
      await open();
      await dialog
        .getByTestId('copilot-context-chip')
        .getByText(/Pune.*Mumbai/)
        .waitFor();
      assert(
        (await dialog.getByRole('log').getByText('SafarAI', { exact: true }).count()) === 0,
        'chat must start empty'
      );
      await page.screenshot({ path: folder + 'after-' + width + '.png' });
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'horizontal overflow at ' + width
      );
      await page.keyboard.press('Escape');
    }
    await open();
    await dialog.getByText('How long is my route?', {exact:true}).click();
    await dialog.getByText(/Saved vehicle: Fixture Tourer/).waitFor();
    let release, started;
    const held = new Promise((resolve) => {
      release = resolve;
    });
    const queued = new Promise((resolve) => {
      started = resolve;
    });
    delayReply = () => {
      started();
      return held;
    };
    await dialog
      .getByRole('textbox', { name: 'Travel question', exact: true })
      .fill('How far is my route?');
    await dialog.getByRole('button', { name: 'Send question' }).click();
    await Promise.race([
      queued,
      page.waitForTimeout(10000).then(() => {
        throw new Error('Expected delayed answer');
      }),
    ]);
    try {
      await page.evaluate(() => {
        localStorage.setItem('safarai:sign-out', 'complete');
        window.dispatchEvent(
          new StorageEvent('storage', { key: 'safarai:sign-out', newValue: 'complete' })
        );
      });
      await dialog
        .getByTestId('copilot-context-chip')
        .getByText('General travel questions')
        .waitFor();
    } finally {
      delayReply = undefined;
      release();
    }
    assert(
      (await page.evaluate(() => localStorage.getItem('safarai_last_active_trip'))) === null,
      'old account route pointer survived sign-out'
    );
    assert(
      !(await dialog.innerText()).includes('Fixture Tourer'),
      'sign-out must erase earlier answers'
    );
    await page.evaluate(() => localStorage.removeItem('safarai:sign-out'));
    account = 'second';
    await page.goto(tripUrl);
    await page.getByTestId('trip-plan-unavailable').waitFor();
    await open();
    await dialog.getByText('How long is my route?', { exact: true }).click();
    await dialog.getByRole('alert').waitFor();
    assert(!(await dialog.innerText()).includes('Pune'), 'second traveler saw private data');
    account = 'owner';
    for (const connector of ['CCS2', 'CHAdeMO']) {
      await page.goto(web + '/trips/plan?session=' + saved.data.sessionId);
      await page
        .getByTestId('planner-replan-notice')
        .getByText(/Enter your battery level/)
        .waitFor();
      await page.getByLabel(/Battery level now/).fill('42');
      await page.locator('summary').filter({ hasText: 'arrival reserve' }).click();
      await page.getByLabel(/Arrive with at least/).fill('25');
      await page.getByText(connector, { exact: true }).first().click();
      const savedIntent = page.waitForResponse(
        (r) => r.url().endsWith('/trips/intent') && r.request().method() === 'POST'
      );
      await page.getByTestId('planner-submit').click();
      const intent = await (await savedIntent).json();
      await page.waitForURL((url) => url.pathname === '/trips/' + intent.data.sessionId);
      const response = page.waitForResponse((r) => r.url().endsWith('/itinerary/plan'));
      await page.getByTestId('itinerary-request').click();
      const itinerary = (await (await response).json()).data;
      const outcome = itinerary.charging.data?.outcome;
      if (connector === 'CCS2') {
        assert(
          outcome === 'COMPATIBILITY_UNKNOWN' &&
            itinerary.charging.data.candidates[0]?.stationName === 'Fixture Station',
          'unverified access must produce a named candidate only'
        );
        await page.getByText('Fixture Station', { exact: false }).first().waitFor();
        await open();
        await dialog
          .getByRole('textbox', { name: 'Travel question', exact: true })
          .fill('Can I reach Fixture Station with 42%?');
        await dialog.getByRole('button', { name: 'Send question' }).click();
        await dialog.getByText(/Saved plan scenario.*unconfirmed candidate/s).waitFor();
        await dialog
          .getByRole('textbox', { name: 'Travel question', exact: true })
          .fill('Can I reach Fixture Station at 18%?');
        await dialog.getByRole('button', { name: 'Send question' }).click();
        await dialog.getByText(/cannot confirm you can reach/).waitFor();
        await page.keyboard.press('Escape');
        await page.getByTestId('charging-station-details-link').first().click();
        await page.getByRole('heading', { name: 'Fixture Station' }).waitFor();
        await open();
        await dialog.getByText('Is a bay free now?', { exact: true }).click();
        await dialog.getByText(/Station report.*fixture-cpo/s).waitFor();
        await page.keyboard.press('Escape');
      } else {
        assert(
          outcome === 'COMPATIBILITY_UNKNOWN' || outcome === 'NO_COMPATIBLE_REACHABLE_STATION',
          'unsupported connector must never produce a confirmed stop'
        );
      }
    }
    scenario = 'old-observation';
    await page.goto(web + '/stations/33333333-3333-4333-8333-333333333333');
    await page.getByRole('heading', { name: 'Fixture Station' }).waitFor();
    await open();
    await dialog.getByText('Is a bay free now?', { exact: true }).click();
    await dialog.getByText(/Current bay availability is unknown/).waitFor();
    await dialog
      .getByRole('textbox', { name: 'Travel question', exact: true })
      .fill('What is the charging cost?');
    await dialog.getByRole('button', { name: 'Send question' }).click();
    await dialog.getByText(/Trip cost is unknown/).waitFor();
    assert(!(await dialog.innerText()).includes('₹18'), 'missing tariff must stay unknown');
    await page.keyboard.press('Escape');
    scenario = 'outage';
    const degraded = page.waitForResponse((r) => r.url().endsWith('/routes/plan'));
    await page.goto(tripUrl);
    const failure = await degraded;
    assert(!failure.ok(), 'expected a synthetic routing failure');
    await page.getByTestId('trip-route-error').waitFor();
    assert(
      (await page.getByTestId('start-live-trip-button').count()) === 0,
      'outage must not suggest a feasible live trip'
    );
    account = 'guest';
    scenario = 'normal';
    await page.goto(web + '/trips/plan');
    await open();
    await dialog.getByRole('textbox', {name:'Travel question',exact:true}).fill('Write a cake recipe');
    await dialog.getByRole('button',{name:'Send question'}).click();
    await dialog.getByText(/I can help with road trips/).waitFor();
    await dialog.getByRole('button',{name:'Toggle English / Hindi'}).click();
    await dialog.getByRole('textbox').fill('क्या मैं इस चार्जर तक पहुँच सकता हूँ?');
    await dialog.getByRole('button',{name:'Send question'}).click();
    await dialog.getByText(/चार्जर तक पहुँचने की पुष्टि नहीं है/).waitFor();
    assert(!(await dialog.innerText()).includes('Fixture Tourer'),'guest must not see account data');
    const status = await (await context.request.get(api + '/fixture-status')).json();
    assert(!status.unexpectedCalls && !external.length, 'unexpected dependency calls');
    assert(coreCounts['/trips/intent'] === 1, 'expected one accepted intent');
    return {
      result: 'PASS',
      coreCounts,
      counts,
      routingFixtureCalls: afterCore.routingFixtureCalls - baseline.routingFixtureCalls,
      liveProviderCalls: 0,
    };
  } finally {
    await context.unroute('**/*', intercept);
  }
}
