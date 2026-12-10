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
  let expandFirstGarage = true;
  let releaseOldSearch;
  const oldSearch = new Promise(resolve => { releaseOldSearch = resolve; });
  const external = [];
  let allowTiles = false;
  let delayTile;
  const delayedResponses = [];
  let partialFailures = 0;
  let blockedTiles = 0;
  let servedTiles = 0;
  const intercept = async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== web) {
      if (url.hostname === 'tile.openstreetmap.org') {
        const serve = allowTiles && partialFailures === 0;
        if (partialFailures > 0) partialFailures--;
        const respond = () => {
          if (!serve) {
            blockedTiles++;
            return route.abort();
          }
          servedTiles++;
          return route.fulfill({
            contentType: 'image/svg+xml',
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e6ebdf"/><path d="M0 128h256M128 0v256" stroke="#c1cebd" stroke-width="2"/></svg>',
          });
        };
        if (!delayTile) return respond();
        const response = delayTile().then(respond);
        delayedResponses.push(response);
        return response;
      } else external.push(url.hostname);
      return route.abort();
    }
    if (url.pathname.startsWith('/socket.io/')) return route.abort();
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    const path = url.pathname.slice('/api/v1'.length);
    counts[path] = (counts[path] ?? 0) + 1;
    if (path === '/stations' && url.searchParams.get('search') === 'Prior network') {
      await oldSearch;
      return route.fulfill({ json: { success: true, data: [] } });
    }
    const upstream = await route.fetch({
      url: api + url.pathname + url.search,
      maxRedirects: 0,
      headers: {
        ...route.request().headers(),
        'x-fixture-traveler': account,
        'x-fixture-scenario': scenario,
      },
    });
    // Exercise the final selectable vehicle in a large synthetic garage. Subsequent reads use Express unchanged.
    if (path === '/vehicles' && expandFirstGarage && upstream.ok()) {
      const payload = await upstream.json();
      const saved = payload.data[0];
      assert(saved, 'expected a saved fixture vehicle');
      expandFirstGarage = false;
      const others = Array.from({ length: 999 }, (_, i) => ({
        ...saved, id: '00000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'), model: 'Sample ' + i,
      }));
      return route.fulfill({ json: { ...payload, data: [...others, ...payload.data] } });
    }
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
    await page.goto(web);
    await restored;
    await page.locator('#trip-starter-from').fill('Maharashtra');
    await page.locator('#trip-starter-to').fill('Mumbai');
    await page.getByRole('button', {name: 'Plan this trip'}).click();
    await page.waitForURL(url => url.pathname === '/trips/plan');
    for (const [label, query, match] of [
      ['Starting point', 'Maharashtra', 'Pune Hinjewadi'],
      ['Destination', 'Mumbai', 'Mumbai BKC'],
    ]) {
      const field = page.getByRole('combobox', {name: label});
      await field.focus();
      assert(await field.inputValue() === query, 'landing text must reach the signed-in planner');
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
    const map=page.locator('.leaflet-container').first();
    const notice = page.getByTestId('basemap-outage');
    const evidence = 'DOCS/ENGINEERING/evidence/release-remediation/';
    const capture = async (name, tab = page) => {
      const section = tab.getByTestId('trip-map');
      await section.evaluate(el => window.scrollBy({top: el.getBoundingClientRect().top - 232, behavior: 'instant'}));
      await tab.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await section.screenshot({path: evidence + name + '.jpg'});
    };
    const zoom = async name => {
      await page.waitForFunction(() => !document.querySelector('.leaflet-zoom-anim'));
      await map.getByRole('button', {name}).click();
      await page.waitForFunction(() => !document.querySelector('.leaflet-zoom-anim'));
    };
    const retry = () => notice.getByRole('button', {name:'Retry street map'}).click();
    await notice.getByText('Your calculated route and trip details are still available.').waitFor();
    assert(blockedTiles > 0 && !await map.isVisible(), 'failed tiles must not expose a bare route');
    assert(await notice.getAttribute('role') === 'status', 'announce the outage politely');
    await capture('desktop-outage');
    await page.setViewportSize({width:375,height:944});
    await capture('mobile-outage');

    let releaseTiles;
    const pending = new Promise(resolve => { releaseTiles = resolve; });
    allowTiles = true;
    partialFailures = 1;
    delayTile = () => pending;
    await retry();
    await page.getByText('Loading street map…', {exact:true}).waitFor();
    assert(!await map.isVisible(), 'pending tiles must not expose a bare route');
    delayTile = undefined;
    releaseTiles();
    await map.waitFor({state:'visible'});
    await notice.waitFor({state:'hidden'});

    // Keep a few old-viewport replies pending while one tile makes the map usable.
    let releaseOld;
    const old = new Promise(resolve => { releaseOld = resolve; });
    let signalOldRequest;
    const oldRequestHeld = new Promise(resolve => { signalOldRequest = resolve; });
    let delayed = 0;
    delayTile = () => {
      if (++delayed === 1) return Promise.resolve();
      signalOldRequest();
      return old;
    };
    await zoom('Zoom in');
    await map.waitFor({state:'visible'});
    await Promise.race([oldRequestHeld, page.waitForTimeout(10000).then(() => {
      throw Error('Expected an outstanding tile from the old viewport');
    })]);
    delayTile = undefined;
    allowTiles = false;
    await zoom('Zoom in');
    await notice.waitFor();
    releaseOld();
    await Promise.all(delayedResponses);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert(await notice.isVisible() && !await map.isVisible(), 'stale replies must not reveal the road');
    allowTiles = true;
    await retry();
    await map.waitFor({state:'visible'});
    // The existing map already recovered in place. Reopen the saved trip with healthy
    // tiles to check initial loading and capture the route fitted to each viewport.
    const healthyTab = await context.newPage();
    const captureHealthy = async (name, width, height) => {
      await healthyTab.setViewportSize({width, height});
      await healthyTab.goto(tripUrl);
      const map = healthyTab.locator('.leaflet-container').first();
      await map.locator('.leaflet-overlay-pane path').first().waitFor();
      await healthyTab.waitForFunction(el => {
        const view = el.getBoundingClientRect();
        const levels = Array.from(el.querySelectorAll('.leaflet-tile-container'));
        const current = levels.sort((a,b) => Number(b.style.zIndex) - Number(a.style.zIndex))[0];
        const visible = Array.from(current?.querySelectorAll('img') ?? []).filter(tile => {
          const rect = tile.getBoundingClientRect();
          return rect.right > view.left && rect.left < view.right && rect.bottom > view.top && rect.top < view.bottom;
        });
        return visible.length > 0 && visible.every(tile => tile.complete && tile.naturalWidth > 0 &&
          Number(getComputedStyle(tile).opacity) === 1);
      }, await map.elementHandle());
      await healthyTab.waitForFunction(el => {
        const svg=el.querySelector('.leaflet-overlay-pane path');
        const points=[svg.getPointAtLength(0),svg.getPointAtLength(svg.getTotalLength())].map(p=>new DOMPoint(p.x,p.y).matrixTransform(svg.getScreenCTM()));
        const bounds=el.getBoundingClientRect();
        const pins = Array.from(el.querySelectorAll('.leaflet-marker-icon'));
        return points[0].x > points[1].x && points[0].y > points[1].y && points.every((p, i) => {
          const pin = pins[i]?.getBoundingClientRect();
          return pin && p.x >= bounds.left && p.x <= bounds.right && p.y >= bounds.top && p.y <= bounds.bottom &&
            Math.hypot(pin.left + pin.width/2 - p.x, pin.top + pin.height/2 - p.y) < 5;
        });
      }, await map.elementHandle());
      await healthyTab.getByTestId('basemap-outage').waitFor({state:'hidden'});
      await capture(name, healthyTab);
    };
    try {
      await captureHealthy('mobile-recovered', 375, 944);
      await captureHealthy('desktop-recovered', 1280, 820);
    } finally {
      await healthyTab.close();
    }
    await page.setViewportSize({width:1280,height:820});
    await map.focus();
    await page.keyboard.press('ArrowRight');
    assert(await map.locator('.leaflet-overlay-pane path').count() > 0, 'lost road during recovery');
    await page.getByText('Estimate charging cost', { exact: true }).click();
    await page.getByLabel(/Consumption \(kWh/).fill('16');
    await page.getByLabel(/Electricity price/).fill('10');
    await page.getByText('Estimated 16 kWh · ₹160', { exact: true }).waitFor();
    await page.getByRole('link', {name: 'Charging stations', exact: true}).filter({visible: true}).click();
    await page.waitForURL(url => url.pathname === '/stations');
    const searchBox = page.getByPlaceholder('e.g. a station or network name');
    await searchBox.fill('Prior network');
    const priorRequest = page.waitForRequest(r => new URL(r.url()).searchParams.get('search') === 'Prior network');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await priorRequest;
    await searchBox.fill('Fixture');
    await page.getByText('CCS2', { exact: true }).first().click();
    await page.getByLabel('Minimum power').selectOption('50');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const detailsLink = page.getByRole('link', { name: /View station details/ }).first();
    await detailsLink.waitFor();
    const priorResponse = page.waitForResponse(r => new URL(r.url()).searchParams.get('search') === 'Prior network');
    releaseOldSearch();
    await (await priorResponse).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await detailsLink.click();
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
    scenario = 'unreported';
    await page.goto(web + '/stations/33333333-3333-4333-8333-333333333333');
    await page.getByTestId('station-availability').getByText('Availability not reported').waitFor();
    await page.getByText(/SafarAI cannot reserve a charger or start a charging session/).waitFor();
    await page.getByTestId('station-availability').scrollIntoViewIfNeeded();
    await page.screenshot({path: 'DOCS/ENGINEERING/evidence/planner-validation/desktop-ev-station.jpg'});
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
    scenario = 'no-road';
    const noRoad = page.waitForResponse(r => r.url().endsWith('/routes/plan'));
    await page.goto(tripUrl);
    const rejected = await noRoad;
    assert(!rejected.ok(), 'disconnected road endpoints must not yield a route');
    await page.getByTestId('trip-route-error').waitFor();
    assert(await page.getByTestId('start-live-trip-button').count() === 0, 'unroutable trip must not start');
    assert(servedTiles>0,'independent synthetic basemap was available');
    assert(await notice.count() === 0, 'routing failure must not report a tile outage');
    assert(await page.locator('.leaflet-overlay-pane path').count()===0,'failed route must not draw a road');
    await page.getByTestId('trip-route-error').scrollIntoViewIfNeeded();
    await page.screenshot({path:'DOCS/ENGINEERING/evidence/final-release-audit/no-road.jpg'});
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
    releaseOldSearch();
    await context.unroute('**/*', intercept);
  }
}
