// Drive the production frontend through the real loopback Express app, with provider boundaries replaced.
async (page) => {
  const web = 'http://127.0.0.1:3196';
  const context = page.context();
  const assert = (ok, text) => { if (!ok) throw new Error(text); };
  const external = [];
  let acceptedIntents = 0;
  function waitForHeldResponse(promise) {
    return Promise.race([promise, page.waitForTimeout(10000).then(() => {
      throw new Error('Loopback Express did not produce the response to delay');
    })]);
  }
  let delayNextIntent;
  let delayNextLoad;
  let timeoutNextIntent = false;
  const intercept = async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== web) {
      // The Leaflet basemap can request public raster tiles. The fixture never loads them.
      if (!(route.request().resourceType() === 'image' && url.hostname.endsWith('.tile.openstreetmap.org'))) external.push(url.hostname);
      return route.abort();
    }
    if (url.pathname.startsWith('/socket.io/')) return route.abort();
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    const intentWrite = url.pathname.endsWith('/trips/intent') && route.request().method() === 'POST';
    if (intentWrite && timeoutNextIntent) {
      timeoutNextIntent = false;
      return route.abort('timedout');
    }
    const upstream = await route.fetch({ url: 'http://127.0.0.1:3197' + url.pathname + url.search, maxRedirects: 0 });
    if (intentWrite && upstream.ok()) acceptedIntents++;
    if (intentWrite && delayNextIntent) await delayNextIntent();
    if (delayNextLoad && /\/trips\/intent\/[^/]+$/.test(url.pathname)) await delayNextLoad();
    return route.fulfill({ response: upstream });
  };
  await context.route('**/*', intercept);
  try {
    await page.emulateMedia({reducedMotion: 'reduce'});
    for (const ev of [false, true]) {
      await page.setViewportSize(ev ? { width: 1280, height: 800 } : { width: 375, height: 812 });
      const restored = page.waitForResponse(r => r.url().endsWith('/auth/refresh'));
      await page.goto(web);
      await restored;
      const evidence = 'DOCS/ENGINEERING/evidence/planner-validation/' + (ev ? 'desktop-ev' : 'mobile-petrol');
      await page.locator('#trip-starter-from').fill(ev ? 'Maharashtra' : 'Mumbai');
      await page.locator('#trip-starter-to').fill(ev ? 'Mumbai' : 'Maharashtra');
      await page.screenshot({path: evidence + '-start.jpg'});
      await page.getByRole('button', {name:'Plan this trip'}).click();
      await page.waitForURL(url => url.pathname === '/trips/plan');
      const mumbai = {query: 'Mumbai', match: 'Mumbai BKC'};
      const pune = {query: 'Maharashtra', match: 'Pune Hinjewadi'};
      const places = [['Starting point', ev ? pune : mumbai], ['Destination', ev ? mumbai : pune]];
      for (const [label, place] of places) {
        const field = page.getByRole('combobox', {name: label});
        await field.focus();
        assert(await field.inputValue() === place.query, 'landing query must reach the wizard');
        if (place.query === 'Maharashtra') {
          await page.getByRole('option', {name:/Pune Hinjewadi/}).waitFor();
          assert(await page.getByRole('option').count() > 1, 'ambiguous query must offer choices');
          await field.press('ArrowDown');
          await field.fill('Karnataka');
          await field.press('Enter');
          assert(await field.inputValue() === 'Karnataka', 'Enter while searching must never select the previous query');
          await field.fill(place.query);
        }
        await page.getByRole('option', {name: new RegExp(place.match)}).first().click();
      }
      await page.getByLabel(/Start date/).fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
      await page.getByText(ev ? 'Electric' : 'Petrol or diesel', { exact: true }).first().click();
      if (ev) {
        const priorIntents = acceptedIntents;
        await page.getByTestId('planner-submit').click();
        await page.getByTestId('planner-error-summary').getByText(/capacity/i).first().waitFor();
        assert(acceptedIntents === priorIntents, 'incomplete EV must not create an intent');
        await page.getByLabel(/Vehicle name/).fill('Fixture EV');
        await page.getByLabel(/Battery capacity/).fill('80');
        await page.getByLabel(/Battery level now/).fill('95');
        await page.getByLabel(/Outside temperature/).fill('25');
        await page.getByLabel(/Passengers and luggage/).fill('80');
        await page.getByText('Off', { exact: true }).first().click();
      }
      const submit = page.getByTestId('planner-submit');
      if (!ev) {
        await page.evaluate(() => {
          Object.defineProperty(navigator, 'geolocation', {configurable: true, value: {
            getCurrentPosition: success => {
              window.addEventListener('fixture-location', () => success({coords:{latitude: 19, longitude: 73}}), {once:true});
            },
          }});
        });
        await page.getByRole('button', {name:'Use my current location'}).click();
        const swap = page.getByRole('button', {name:'Swap starting point and destination'});
        await swap.click();
        await page.evaluate(() => window.dispatchEvent(new Event('fixture-location')));
        assert((await page.getByRole('combobox', {name:'Starting point'}).inputValue()).includes('Pune'), 'a delayed location fix must preserve the swapped origin');
        await swap.click();
        let release;
        const held = new Promise(resolve => { release = resolve; });
        const reachedServer = new Promise(resolve => {
          delayNextIntent = () => { resolve(); return held; };
        });
        await submit.click();
        await waitForHeldResponse(reachedServer);
        try {
          await swap.click();
          assert(await submit.isEnabled(), 'Editing the route must release the pending submission');
        } finally {
          delayNextIntent = undefined;
          release();
        }
        await swap.click();
        timeoutNextIntent = true;
        await submit.click();
        await page.getByTestId('planner-submit-error').waitFor();
        assert((await page.getByRole('combobox', {name:'Starting point'}).inputValue()).includes('Mumbai'), 'retry must preserve the chosen origin');
      }
      if (!ev) await page.getByRole('link', {name:'Trip summary'}).click();
      await submit.scrollIntoViewIfNeeded();
      if (!ev) {
        await page.waitForFunction(() => {
          const button = document.querySelector('[data-testid="planner-submit"]');
          const box = button.getBoundingClientRect();
          return button.contains(document.elementFromPoint(box.right - 12, box.top + box.height / 2));
        });
      }
      await page.screenshot({path: evidence + '-review.jpg'});
      const write = page.waitForResponse(r => r.url().endsWith('/trips/intent') && r.request().method() === 'POST');
      await page.getByTestId('planner-submit').click();
      const saved = await (await write).json();
      assert(saved.success && saved.data.intent.mode === (ev ? 'EV' : 'PETROL'), 'server must save selected mode');
      await page.waitForURL(url => url.pathname === '/trips/' + saved.data.sessionId);
      const active = await page.evaluate(() => JSON.parse(localStorage.getItem('safarai_last_active_trip')));
      assert(active.tripId === saved.data.sessionId, 'the latest submitted trip must own the active pointer');
      await page.goBack();
      await page.getByTestId('planner-replan-notice').getByText(/earlier plan is loaded/i).waitFor();
      assert((await page.getByRole('combobox', {name:'Starting point'}).inputValue()).includes(ev ? 'Pune' : 'Mumbai'), 'Back restores the submitted origin');
      if (ev) {
        assert(await page.getByLabel(/Vehicle name/).inputValue() === 'Fixture EV', 'Back restores the vehicle');
        assert(await page.getByLabel(/Battery capacity/).inputValue() === '80', 'Back restores capacity');
        assert(await page.getByLabel(/Battery level now/).inputValue() === '', 'Back must ask for current charge');
      }
      await page.goForward();
      await page.waitForURL(url => url.pathname === '/trips/' + saved.data.sessionId);
      await page.reload();
      const itinerary = page.waitForResponse(r => r.url().endsWith('/itinerary/plan'));
      await page.getByTestId('itinerary-request').click();
      const planned = await (await itinerary).json();
      assert(planned.success && planned.data.totalDistanceKm === (ev ? 100 : 120), 'actual planner must return the fixture road distance');
      const facts = page.getByTestId('trip-facts');
      await facts.getByText(ev ? '100 km' : '120 km', {exact: true}).waitFor();
      await facts.getByText('2 h', {exact: true}).waitFor();
      if (ev) {
        // 100 km at 0.145 kWh/km plus 2 h at 0.35 kW, over 92% usable capacity.
        const energy = 100 * 0.145 + 2 * 0.35;
        const arrival = (95 - energy / (80 * 0.92) * 100).toFixed(1);
        await facts.getByText(arrival + ' %', {exact:true}).waitFor();
        await page.getByText(energy.toFixed(1) + ' kWh', {exact:true}).first().waitFor();
        await facts.getByText('Not needed', {exact:true}).waitFor();
        await page.getByTestId('start-live-trip-button').waitFor();
      } else {
        assert(await facts.getByText('Battery on arrival').count() === 0, 'petrol must omit EV feasibility');
        assert(await page.getByTestId('trip-charging').count() === 0, 'petrol must omit EV charging advice');
      }
      const disclosure = page.getByText(ev ? 'Estimate charging cost' : 'Estimate fuel cost', {exact:true});
      await disclosure.focus();
      assert(await disclosure.evaluate(el => el === document.activeElement), 'calculator disclosure must receive keyboard focus');
      await disclosure.press('Enter');
      const rate = page.getByLabel(ev ? /Consumption \(kWh/ : /Fuel economy/);
      const price = page.getByLabel(ev ? /Electricity price/ : /Fuel price/);
      await rate.fill('0');
      assert(await rate.getAttribute('aria-invalid') === 'true', 'zero efficiency must identify the invalid input');
      await rate.fill(ev ? '16' : '15');
      await page.getByText(/Estimated .*Cost unknown/).waitFor();
      await price.fill('-1');
      assert(await price.getAttribute('aria-invalid') === 'true', 'negative price must identify the invalid input');
      await price.fill('0');
      await page.getByText(/Estimated .*₹0$/).waitFor();
      await price.fill('0.0001');
      await page.getByText(/Estimated .*<₹0\.01$/).waitFor();
      await price.fill(ev ? '10' : '100');
      await page.getByText(ev ? 'Estimated 16 kWh · ₹160' : 'Estimated 8 L · ₹800', { exact: true }).waitFor();
      await page.getByText(ev ? 'Estimated 16 kWh · ₹160' : 'Estimated 8 L · ₹800', {exact:true}).scrollIntoViewIfNeeded();
      await page.screenshot({path: evidence + '-estimate.jpg'});
      await facts.scrollIntoViewIfNeeded();
      await page.screenshot({path: evidence + '-route.jpg'});
      for (const width of (ev ? [768, 1280] : [375])) {
        await page.setViewportSize({width, height:820});
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'page overflows at ' + width);
      }
      if (!ev) {
        const replan = web + '/trips/plan?session=' + saved.data.sessionId;
        await page.goto(replan);
        const notice = page.getByTestId('planner-replan-notice');
        await notice.getByText(/Your earlier plan is loaded/).waitFor();
        assert(!(await notice.innerText()).includes('battery'), 'petrol replan must omit battery instructions');
        let resume;
        const held = new Promise(resolve => { resume = resolve; });
        const waiting = new Promise(resolve => { delayNextLoad = () => { resolve(); return held; }; });
        await page.goto(replan);
        await waitForHeldResponse(waiting);
        const origin = page.getByRole('combobox', {name:'Starting point'});
        const loaded = page.waitForResponse(r => r.url().includes('/trips/intent/' + saved.data.sessionId));
        try {
          await origin.fill('Mumbai');
        } finally {
          delayNextLoad = undefined;
          resume();
        }
        await loaded;
        await page.getByRole('option', {name:/Mumbai BKC/}).waitFor();
        assert(await origin.inputValue() === 'Mumbai', 'a late replan must preserve the edited origin');
      } else {
        // On this route 30% can reach the destination below the requested reserve. At 5% the EV runs out.
        for (const charge of ['30', '5']) {
          await page.goto(web + '/trips/plan?session=' + saved.data.sessionId);
          await page.getByTestId('planner-replan-notice').getByText(/Enter your battery level/).waitFor();
          const battery = page.getByLabel(/Battery level now/);
          assert(await battery.inputValue() === '', 'an old battery reading must never be reused');
          await battery.fill(charge);
          await page.locator('summary').filter({hasText:'arrival reserve'}).click();
          await page.getByLabel(/Arrive with at least/).fill('25');
          const intent = page.waitForResponse(r => r.url().endsWith('/trips/intent') && r.request().method() === 'POST');
          await page.getByTestId('planner-submit').click();
          const result = await (await intent).json();
          await page.waitForURL(url => url.pathname === '/trips/' + result.data.sessionId);
          const facts = page.getByTestId('trip-facts');
          await facts.getByText('Needed', {exact:true}).waitFor();
          if (charge === '5') {
            await facts.getByText('Runs out', {exact:true}).waitFor();
          } else {
            const arrival = await facts.getByText(/^\d+(?:\.\d+)? %$/).innerText();
            assert(parseFloat(arrival) > 0 && parseFloat(arrival) < 25, 'marginal route must miss the requested reserve');
          }
          await page.getByTestId('trip-viability-banner').getByRole('link', {name:/edit plan/i}).waitFor();
          assert(await page.getByTestId('start-live-trip-button').count() === 0, 'an unresolved route requires review');
        }
      }
    }
    const status = await (await context.request.get('http://127.0.0.1:3197/fixture-status')).json();
    assert(!status.unexpectedCalls && !external.length, 'unexpected upstream calls: ' + status.unexpectedCalls + ' browser hosts ' + external.join(','));
    assert(acceptedIntents === 5, 'expected four planned trips and one previously accepted, superseded intent');
    return 'PASS: both planner modes saved and reopened through Express, provider-backed fixture itinerary and displayed traveler cost.';
  } finally {
    await context.unroute('**/*', intercept);
  }
}
