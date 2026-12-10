// Run with Playwright CLI against the isolated loopback production build. All API data is synthetic.
async (page) => {
  const base = 'http://127.0.0.1:3187';
  const stationId = '5a5a5a5a-0000-4000-8000-000000000005';
  const ownerId = 'aaaaaaaa-0000-4000-8000-00000000000a';
  const otherId = 'bbbbbbbb-0000-4000-8000-00000000000b';
  const vehicleId = 'cccccccc-0000-4000-8000-00000000000c';
  const fixture = {
    id: '12121212-0000-4000-8000-000000000001', userId: ownerId, stationId,
    stationName: 'Fixture Charge Point', vehicleId, vehicleModel: 'Fixture EV',
    slotStartTime: '2026-12-10T10:00:00.000Z', slotEndTime: '2026-12-10T10:30:00.000Z',
    createdAt: '2026-12-05T12:00:00.000Z', updatedAt: '2026-12-05T12:00:00.000Z',
    holdKind: 'UNKNOWN', operatorConfirmed: null, status: 'BOOKED',
  };
  const decisionTime = new Date('2026-12-10T09:00:00.000Z');
  const legacy = { ...fixture, id: '12121212-0000-4000-8000-000000000002', stationName: '', vehicleModel: '', createdAt: '', status: 'COMPLETED' };
  const atStart = {
    ...fixture, id: '12121212-0000-4000-8000-000000000004',
    stationName: 'Fixture already starting', slotStartTime: decisionTime.toISOString(),
  };
  const afterStart = {
    ...fixture, id: '12121212-0000-4000-8000-000000000005',
    stationName: 'Fixture already started', slotStartTime: new Date(decisionTime.getTime() - 1).toISOString(),
  };
  let account = null;
  let failLogout = false;
  let rows = [{ ...fixture }, legacy, atStart, afterStart];
  let loseCancellationResponse = false;
  let listFailure = false;
  let cancellationFailure = false;
  let listCalls = 0;
  let deleteCalls = 0;
  const deletesByHold = new Map();
  let observeHistory;
  let createCalls = 0;
  let loseCreateResponse = false;
  let failGrid = false;
  const heldDeletes = new Map();
  let heldHistory;
  let heldRefresh;
  let rejectHistoryAuth = false;

  function deferredResponse() {
    let begin, release, finish;
    const started = new Promise((resolve) => { begin = resolve; });
    const wait = new Promise((resolve) => { release = resolve; });
    const finished = new Promise((resolve) => { finish = resolve; });
    return { begin, started, release, wait, finish, finished };
  }

  const tokenFor = (id) => id === ownerId ? 'fixture-token' : 'fixture-other-token';
  const userFor = (id) => ({ id, role: 'TRAVELER', name: 'Fixture Driver', email: 'driver@example.test' });
  const assert = (verdict, name) => { if (!verdict) throw new Error(name); };
  const visible = async (locator) => { await locator.waitFor({ state: 'visible', timeout: 12000 }); return locator; };
  const context = page.context();
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== base) return route.abort();
    if (url.pathname.startsWith('/socket.io/')) return route.fulfill({ status: 404 });
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    const ok = (data, status = 200) => route.fulfill({ status, json: { success: true, data } });
    const error = (status, code = 'FIXTURE_ERROR') => route.fulfill({
      status, json: { success: false, error: { code, message: 'Fixture unavailable' } },
    });
    const path = url.pathname.slice('/api/v1'.length);
    if (path === '/auth/refresh') {
      if (!account) return error(401);
      if (heldRefresh) {
        const gate = heldRefresh;
        gate.begin();
        await gate.wait;
      }
      return ok({ accessToken: tokenFor(account), user: userFor(account) });
    }
    if (path === '/auth/logout') {
      if (failLogout) return route.abort();
      account = null;
      return ok({});
    }
    if (path === '/auth/login') {
      const login = req.postDataJSON();
      assert(login.email === 'second@example.test', 'browser must sign in to the second fixture account');
      account = otherId;
      return ok({ user: userFor(otherId), accessToken: tokenFor(otherId) });
    }
    if (path === '/stations/bookings/my') {
      listCalls++;
      const requester = req.headers().authorization === 'Bearer fixture-token' ? ownerId : otherId;
      assert(req.headers().authorization === 'Bearer ' + tokenFor(requester), 'history must send its account bearer');
      if (rejectHistoryAuth) return error(401);
      const result = rows.filter((row) => row.userId === requester);
      if (requester === ownerId && heldHistory) {
        const gate = heldHistory;
        heldHistory = undefined;
        gate.begin();
        try {
          await gate.wait;
          return await ok(result).catch(() => {});
        } finally {
          gate.finish();
        }
      }
      if (listFailure) return error(400);
      if (observeHistory) {
        const observe = observeHistory;
        observeHistory = undefined;
        observe(result);
      }
      return ok(result);
    }
    if (path.startsWith('/stations/bookings/') && req.method() === 'DELETE') {
      deleteCalls++;
      const id = path.split('/').at(-1);
      deletesByHold.set(id, (deletesByHold.get(id) ?? 0) + 1);
      const requester = req.headers().authorization === 'Bearer fixture-token' ? ownerId : otherId;
      const gate = heldDeletes.get(id);
      try {
        if (gate) {
          gate.begin();
          await (gate.commit ?? gate).wait;
        } else {
          await new Promise((resolve) => setTimeout(resolve, 450));
        }
        if (cancellationFailure) return error(409, 'CONFLICT');
        rows = rows.map((row) => row.id === id && row.userId === requester ? { ...row, status: 'CANCELLED' } : row);
        if (gate?.commit) {
          gate.commit.finish();
          await gate.wait;
        }
        if (loseCancellationResponse) return route.abort();
        return await ok({ success: true, message: 'Fixture cancellation recorded' });
      } finally {
        if (gate) gate.finish();
      }
    }
    if (path === '/vehicles') return ok([{ id: vehicleId, make: 'Fixture', model: 'EV', year: 2026 }]);
    if (path === '/stations/' + stationId) return ok({ id: stationId, name: fixture.stationName, maxPowerKw: 50, tariffPerKwh: 10, address: 'Fixture address' });
    if (path === '/stations/' + stationId + '/slots') {
      if (failGrid) return error(503);
      return ok({ slots: [{ startTime: loseCreateResponse ? '2026-12-10T11:00:00.000Z' : fixture.slotStartTime, endTime: loseCreateResponse ? '2026-12-10T11:30:00.000Z' : fixture.slotEndTime, bookedCount: 0, availableCount: 1, isAvailable: true }] });
    }
    if (path === '/stations/' + stationId + '/book' && req.method() === 'POST') {
      createCalls++;
      assert(req.postDataJSON().vehicleId === vehicleId, 'create must use selected vehicle');
      const start = req.postDataJSON().slotStartTime;
      const created = { ...fixture, slotStartTime: start, slotEndTime: new Date(Date.parse(start) + 1_800_000).toISOString(),
        id: loseCreateResponse ? '12121212-0000-4000-8000-000000000099' : '12121212-0000-4000-8000-000000000003', holdKind: 'LOCAL_HOLD', operatorConfirmed: false };
      rows = [{ ...created, holdKind: 'UNKNOWN', operatorConfirmed: null }, ...rows];
      return loseCreateResponse ? route.abort() : ok(created, 201);
    }
    return error(404);
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.clock.setFixedTime(decisionTime);
  await page.goto(base + '/stations/bookings');
  await page.waitForURL(/\/login\?next=%2Fstations%2Fbookings/);
  assert(listCalls === 0, 'guest must not request private history');

  account = ownerId;
  listFailure = true;
  await page.goto(base + '/stations');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    window.dispatchEvent(new Event('offline'));
  });
  await (await visible(page.getByRole('link', { name: 'My charging holds' }))).click();
  await page.waitForURL('**/stations/bookings');
  const offlineHistory = await visible(page.getByRole('alert').filter({ hasText: 'Check your connection and try again' }));
  await visible(offlineHistory.getByRole('button', { name: 'Try again' }));
  assert(listCalls === 0 && await page.getByText('Loading your charging holds').count() === 0, 'offline history must not fetch or spin');
  await page.evaluate(() => {
    delete navigator.onLine;
    window.dispatchEvent(new Event('online'));
  });
  await visible(page.getByRole('alert').filter({ hasText: 'Your charging holds could not be loaded' }));
  listFailure = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await visible(page.getByRole('heading', { name: fixture.stationName }));
  await visible(page.getByRole('heading', { name: 'Station name unavailable' }));
  await visible(page.getByText('The origin of this record is unknown.', { exact: false }).first());
  await visible(page.getByText('Cancellation unavailable').first());
  for (const name of [atStart.stationName, afterStart.stationName]) {
    const card = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name }) });
    await visible(card.getByText('Cancellation unavailable'));
    assert(await card.getByRole('button', { name: /cancel hold/i }).count() === 0, 'started holds must be read-only');
  }
  assert(await page.getByRole('button', { name: /Cancel hold at/ }).count() === 1, 'only stored BOOKED shows cancellation');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'mobile has no horizontal overflow');

  const action = page.getByRole('button', { name: 'Cancel hold at ' + fixture.stationName });
  await action.click();
  const dialog = await visible(page.getByRole('dialog', { name: 'Cancel this hold?' }));
  assert(await dialog.getByRole('button', { name: 'Keep hold' }).evaluate((el) => el === document.activeElement), 'safe action gets initial focus');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert(deleteCalls === 0, 'confirmation dismissal must not send a DELETE');
  assert(await action.evaluate((el) => el === document.activeElement), 'focus returns to the trigger');

  await action.click();
  await context.setOffline(true);
  await page.waitForFunction(() => !navigator.onLine);
  await dialog.getByRole('button', { name: 'Cancel hold', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await visible(page.getByText('You are offline. Nothing was sent.', { exact: false }));
  assert(deleteCalls === 0, 'offline confirmation must not dispatch');
  assert(await page.getByRole('list', { name: 'Charging hold history' }).count() === 0, 'offline history must hide cached records');
  await context.setOffline(false);
  await visible(action);
  assert(deleteCalls === 0, 'reconnect must not replay the DELETE');


  cancellationFailure = true;
  await action.click();
  await dialog.getByRole('button', { name: 'Cancel hold', exact: true }).click();
  await visible(page.getByRole('alert').filter({ hasText: 'Cancellation declined' }));
  await visible(action.and(page.locator('button:enabled')));
  await visible(page.getByRole('listitem').filter({ hasText: fixture.stationName }).getByText('Hold recorded', { exact: true }));
  assert(deleteCalls === 1, 'one rejected DELETE and the authoritative BOOKED hold is actionable again');

  cancellationFailure = false;
  const before = listCalls;
  await action.click();
  await dialog.getByRole('button', { name: 'Cancel hold', exact: true }).evaluate((el) => { el.click(); el.click(); });
  const pending = await visible(dialog.getByRole('button', { name: /Cancelling/ }));
  assert(await pending.isDisabled(), 'confirmation disabled during request');
  await visible(page.getByText('Hold cancelled', { exact: true }));
  const updated = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: fixture.stationName }) });
  await visible(updated.getByText('Cancelled', { exact: true }));
  assert(await updated.getByRole('button', { name: /Cancel hold/ }).count() === 0, 'server terminal status removes action');
  assert(listCalls > before && deleteCalls === 2, 'history reloaded and duplicate DELETE suppressed');

  account = otherId;
  await page.reload();
  await visible(page.getByRole('heading', { name: 'No charging holds yet' }));
  assert(await page.getByRole('heading', { name: fixture.stationName }).count() === 0, 'second account cannot see first account records');

  account = ownerId;
  await page.goto(base + '/stations/' + stationId + '/book');
  const record = page.getByRole('button', {name: 'Record Slot Hold'});
  await visible(record);
  await visible(page.getByText('Cost unknown', {exact:true}));
  failGrid = true;
  await page.getByLabel('Slot date').fill('2026-12-11');
  await visible(page.getByRole('button', {name: 'Retry slots'}));
  assert(await record.isDisabled(), 'failed grid must discard the previous date selection');
  failGrid = false;
  await page.getByLabel('Slot date').fill('2026-12-10');
  await page.getByRole('button', {name: /60 Minutes/}).click();
  assert(await record.isDisabled(), 'a single half-hour cannot supply an hour-long hold');
  await page.getByRole('button', {name: /30 Minutes/}).click();
  await page.getByRole('button', { name: 'Record Slot Hold' }).click();
  const recorded = await visible(page.getByRole('dialog', { name: 'Slot Hold Recorded' }));
  await visible(recorded.getByText(/recorded in SafarAI only.*not a reservation with the charging operator/));
  await visible(recorded.getByText('Fixture Charge Point', { exact: true }));
  await recorded.getByRole('link', { name: 'My charging holds' }).click();
  await page.waitForURL('**/stations/bookings');
  const createdCard = page.getByRole('listitem').filter({ hasText: '12121212-0000-4000-8000-000000000003' });
  await visible(createdCard.getByText('Hold recorded', { exact: true }));
  assert(createCalls === 1, 'exactly one creation request');
  // Lose both the committed creation response and the first history read. Retrying must be read-only.
  loseCreateResponse = true;
  await page.goto(base + '/stations/' + stationId + '/book');
  listFailure = true;
  await page.getByRole('button', {name: 'Record Slot Hold'}).click();
  const check = await visible(page.getByRole('button', {name: 'Check hold history'}));
  listFailure = false;
  await check.click();
  await visible(page.getByRole('dialog', {name: 'Charging Session Record'}));
  assert(createCalls === 2, 'an uncertain creation can be reconciled without another POST');
  loseCreateResponse = false;
  await page.getByRole('dialog').getByRole('link', {name:'My charging holds'}).click();
  await page.waitForURL('**/stations/bookings');


  await page.setViewportSize({ width: 1280, height: 800 });
  loseCancellationResponse = true;
  const lostReplyHistory = deferredResponse();
  heldHistory = lostReplyHistory;
  await createdCard.getByRole('button', { name: 'Cancel hold at ' + fixture.stationName }).click();
  await dialog.getByRole('button', { name: 'Cancel hold', exact: true }).click();
  await visible(dialog.getByRole('button', { name: /Cancelling/ }));
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await visible(page.getByText('Waiting for the cancellation result.', { exact: false }));
  await visible(page.getByRole('alert').filter({ hasText: 'Cancellation could not be confirmed' }));
  await lostReplyHistory.started;
  lostReplyHistory.release();
  await lostReplyHistory.finished;
  const refreshed = page.getByRole('listitem').filter({ hasText: '12121212-0000-4000-8000-000000000003' });
  await visible(refreshed.getByText('Cancelled', { exact: true }));
  assert(await page.getByText('Cancellation could not be confirmed', { exact: true }).count() === 0,
    'terminal history must clear uncertainty even when the acknowledgement never arrives');
  assert(deleteCalls === 3, 'uncertain request must not replay automatically');
  assert(await page.getByText('Hold cancelled', { exact: true }).count() === 0, 'lost response does not produce a success banner');

  loseCancellationResponse = false;
  const navigatingHold = { ...fixture, id: '12121212-0000-4000-8000-000000000006', stationName: 'Navigation hold' };
  const independentHold = { ...fixture, id: '12121212-0000-4000-8000-000000000007', stationName: 'Independent hold' };
  const switchingHold = { ...fixture, id: '12121212-0000-4000-8000-000000000008', stationName: 'Account A hold' };
  const secondAccountHold = { ...fixture, id: '12121212-0000-4000-8000-000000000009', stationName: 'Account B hold', userId: otherId };
  rows = [...rows, navigatingHold, independentHold, switchingHold, secondAccountHold];
  const openHistory = () => page.getByRole('link', { name: 'My charging holds' }).click();
  const beginCancellation = async (name) => {
    await page.getByRole('button', { name: 'Cancel hold at ' + name }).click();
    await dialog.getByRole('button', { name: 'Cancel hold', exact: true }).click();
  };
  const navGate = deferredResponse();
  heldDeletes.set(navigatingHold.id, navGate);
  await page.getByRole('link', { name: 'Browse stations' }).click();
  await openHistory();
  await beginCancellation(navigatingHold.stationName);
  await navGate.started;
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Browse stations' }).click();
  await openHistory();
  const navigationAction = await visible(page.getByRole('button', { name: 'Cancel hold at Navigation hold' }));
  assert(await navigationAction.isDisabled(), 'returning must restore the cancellation guard');
  assert(deleteCalls === 4, 'returning must not issue a second DELETE');
  await beginCancellation(independentHold.stationName);
  const independentCard = page.getByRole('listitem').filter({ hasText: independentHold.stationName });
  await visible(independentCard.getByText('Cancelled', { exact: true }));
  assert(await navigationAction.isDisabled(), 'completing another hold cannot release the first hold');
  navGate.release();
  await navGate.finished;
  const navigationCard = page.getByRole('listitem').filter({ hasText: navigatingHold.stationName });
  await visible(navigationCard.getByText('Cancelled', { exact: true }));
  assert(deleteCalls === 5, 'exactly one DELETE per hold across navigation');

  async function verifyHistoryBeforeAcknowledgement(width, height) {
    await page.setViewportSize({ width, height });
    const timedHold = { ...fixture, id: '12121212-0000-4000-8000-00000001' + String(width).padStart(4, '0'), stationName: 'Timed out hold ' + width };
    const separateHold = { ...fixture, id: '12121212-0000-4000-8000-00000002' + String(width).padStart(4, '0'), stationName: 'Separate hold ' + width };
    rows = [...rows, timedHold, separateHold];

    await page.getByRole('link', { name: 'Browse stations' }).click();
    await openHistory();
    const timedAction = await visible(page.getByRole('button', { name: 'Cancel hold at ' + timedHold.stationName }));
    const commit = deferredResponse();
    const gate = { ...deferredResponse(), commit };
    heldDeletes.set(timedHold.id, gate);
    await beginCancellation(timedHold.stationName);
    await gate.started;
    assert(deletesByHold.get(timedHold.id) === 1, 'the first DELETE must be dispatched before testing the deadline');
    const uncertainty = page.getByText('Cancellation could not be confirmed', { exact: true });
    const success = page.getByText('Hold cancelled', { exact: true });
    const separateAction = page.getByRole('button', { name: 'Cancel hold at ' + separateHold.stationName });
    const reconciled = new Promise((resolve) => { observeHistory = resolve; });
    await visible(uncertainty);
    const readRows = await reconciled;
    assert(readRows.find(({ id }) => id === timedHold.id)?.status === 'BOOKED', 'the post-deadline GET must still be BOOKED');
    const timedCard = page.getByRole('listitem').filter({ hasText: timedHold.stationName });
    await visible(timedCard.getByText('Hold recorded', { exact: true }));
    assert(await timedAction.isDisabled(), 'BOOKED reconciliation must retain cancellation protection');
    assert(await separateAction.isEnabled(), 'another hold must remain actionable after the deadline');
    assert(await success.count() === 0, 'no success before acknowledgement');

    await page.getByRole('link', { name: 'Browse stations' }).click();
    const navigationRead = new Promise((resolve) => { observeHistory = resolve; });
    await openHistory();
    const returnedRows = await navigationRead;
    assert(returnedRows.find(({ id }) => id === timedHold.id)?.status === 'BOOKED', 'the navigation GET must still be BOOKED');
    await visible(timedAction);
    await visible(uncertainty);
    assert(await timedAction.isDisabled(), 'navigation must retain the unknown cancellation');
    assert(await separateAction.isEnabled(), 'another hold must remain actionable after navigation');
    await timedAction.evaluate((button) => button.click());
    assert(await dialog.count() === 0 && deletesByHold.get(timedHold.id) === 1, 'the unresolved hold cannot dispatch another DELETE');

    commit.release();
    await commit.finished;
    const terminalRead = new Promise((resolve) => { observeHistory = resolve; });
    await page.getByRole('button', { name: 'Refresh history' }).click();
    const terminalRows = await terminalRead;
    assert(terminalRows.find(({ id }) => id === timedHold.id)?.status === 'CANCELLED', 'history must show the committed row while the response is held');
    await visible(timedCard.getByText('Cancelled', { exact: true }));
    assert(await timedAction.count() === 0, 'terminal history removes the original action');
    await uncertainty.waitFor({ state: 'hidden' });
    assert(await success.count() === 0, 'terminal history alone must not claim acknowledgement');
    assert(await separateAction.isEnabled(), 'another hold must remain actionable before acknowledgement');

    gate.release();
    await gate.finished;
    await visible(success);
    assert(await uncertainty.count() === 0, 'late acknowledgement must not restore stale uncertainty');
    assert(await timedCard.getByText('Cancelled', { exact: true }).isVisible(), 'the acknowledged hold stays cancelled');
    assert(deletesByHold.get(timedHold.id) === 1, 'one DELETE across deadline, history refresh, navigation and acknowledgement');
    heldDeletes.delete(timedHold.id);

    await beginCancellation(separateHold.stationName);
    const separateCard = page.getByRole('listitem').filter({ hasText: separateHold.stationName });
    await visible(separateCard.getByText('Cancelled', { exact: true }));
    assert(deletesByHold.get(separateHold.id) === 1, 'the unrelated hold can be cancelled independently');
  }

  await verifyHistoryBeforeAcknowledgement(375, 812);
  await verifyHistoryBeforeAcknowledgement(1280, 800);

  const otherTab = await context.newPage();
  await otherTab.goto(base + '/stations/bookings');
  await visible(otherTab.getByRole('heading', { name: switchingHold.stationName }));
  const switchGate = deferredResponse();
  heldDeletes.set(switchingHold.id, switchGate);
  await page.evaluate(() => { window.holdReviewDocument = true; });
  await beginCancellation(switchingHold.stationName);
  await switchGate.started;
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Browse stations' }).click();
  const oldHistory = deferredResponse();
  heldHistory = oldHistory;
  await openHistory();
  await oldHistory.started;
  failLogout = true;
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/login\?next=%2Fstations%2Fbookings/);
  await visible(page.getByText('Server sign-out is unconfirmed'));
  await otherTab.waitForURL(/\/login\?next=/);
  await otherTab.goto(base + '/stations/bookings');
  await otherTab.waitForURL(/\/login\?next=/);
  assert(account === ownerId, 'server cookie is still active after failed sign-out');
  await visible(otherTab.getByText('Server sign-out is unconfirmed'));
  failLogout = false;
  await otherTab.getByRole('button', { name: 'Retry sign-out' }).click();
  await otherTab.getByText('Server sign-out is unconfirmed').waitFor({ state: 'hidden' });
  assert(account === null, 'retry completed server sign-out');
  await otherTab.close();
  await page.getByLabel('Email').fill('second@example.test');
  await page.locator('input[name=password], input[type=password]').fill('fixture-only-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await visible(page.getByRole('heading', { name: secondAccountHold.stationName }));
  assert(await page.evaluate(() => window.holdReviewDocument), 'account switch must preserve the document');
  oldHistory.release();
  switchGate.release();
  await Promise.all([oldHistory.finished, switchGate.finished]);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert(await page.getByRole('heading', { name: switchingHold.stationName }).count() === 0, 'late A history must not overwrite B');
  assert(await page.getByText(/hold cancelled|cancellation could not be confirmed|waiting for the cancellation result/i).count() === 0,
    'late A cancellation must not leak feedback or pending status');
  assert(await page.getByRole('button', { name: 'Cancel hold at Account B hold' }).isEnabled(), 'B retains its own action');

  // Use a cold history query for the loading-state regression, after the same-document switch assertion.
  await page.goto(base + '/stations');
  await visible(page.getByRole('link', { name: 'My charging holds' }));
  await page.evaluate(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => timeout(ms === 10_000 ? 750 : ms);
  });
  const refresh = deferredResponse();
  heldRefresh = refresh;
  rejectHistoryAuth = true;
  await openHistory();
  await visible(page.getByText(/Loading your charging holds/));
  await refresh.started;
  await visible(page.getByRole('alert').filter({ hasText: 'Check your connection and try again' }));
  assert(await page.getByText('Loading your charging holds').count() === 0, 'a stalled refresh must leave loading and offer retry');
  rejectHistoryAuth = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await visible(page.getByRole('heading', { name: secondAccountHold.stationName }));
  refresh.release();
  await visible(page.getByRole('button', { name: 'Cancel hold at Account B hold' }));

  return 'PASS: independently gated CANCELLED history before DELETE acknowledgement at 375x812 and 1280x800; one DELETE, no stale or premature feedback, independent holds, terminal rejection, navigation, account switch and offline recovery.';
}
