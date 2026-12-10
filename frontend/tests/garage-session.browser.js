// Run against the production frontend on loopback. Intercept every external request.
async (page) => {
  const base = 'http://127.0.0.1:3196';
  const people = ['First', 'Second'].map((name, i) => ({
    id: '00000000-0000-4000-8000-00000000000' + i,
    name, email: name.toLowerCase() + '@example.test', role: 'TRAVELER',
  }));
  let account = people[0];
  let releaseSecond, secondRequest;
  const waiting = new Promise(resolve => { releaseSecond = resolve; });
  const requested = new Promise(resolve => { secondRequest = resolve; });
  const session = () => ({ user: account, accessToken: 'synthetic-' + account.id });
  await page.context().route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base || url.pathname.startsWith('/socket.io')) return route.abort();
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    const path = url.pathname.slice(7);
    const ok = data => route.fulfill({ json: { success: true, data } });
    if (path === '/auth/login') {
      account = people.find(user => route.request().postDataJSON().email === user.email);
      if (account) return ok(session());
    }
    if (path === '/auth/logout') { account = null; return ok(null); }
    if (!account) return route.fulfill({ status: 401, json: {success:false} });
    if (path === '/auth/refresh') return ok(session());
    if (path === '/auth/me') return ok(account);
    if (path === '/vehicles' && account === people[1] && new URL(page.url()).pathname === '/profile') {
      secondRequest();
      await waiting;
    }
    if (path === '/vehicles') return ok([{id: account.id, userId: account.id, make: 'Fixture', model: account.name + ' roadster',
      year: 2025, batteryCapacityKwh: 50, odometerKm: 0}]);
    return ok([]);
  });
  const first = page.getByText(/First roadster/i);
  const second = page.getByText(/Second roadster/i);
  const checkAbsent = async () => {
    if (await first.count()) throw Error('Previous garage remained visible');
  };
  await page.goto(base + '/dashboard');
  await page.getByRole('heading', {name:/First/}).first().waitFor();
  await page.goto(base + '/profile');
  await first.first().waitFor();
  await page.getByRole('button',{name:'Sign out',exact:true}).first().click();
  await page.waitForURL(url => ['/login','/'].includes(url.pathname));
  await page.goBack();
  await checkAbsent();
  await page.goto(base + '/profile');
  await page.waitForURL(url => url.pathname === '/login');
  await page.reload();
  await checkAbsent();
  await page.getByLabel(/^Email/).fill(people[1].email);
  await page.locator('input[autocomplete="current-password"]').fill('Fixture-' + await page.evaluate(() => crypto.randomUUID()));
  await page.locator('button[type=submit]').click();
  await page.waitForURL(url => url.pathname !== '/login');
  if (new URL(page.url()).pathname !== '/profile') await page.goto(base + '/profile');
  try {
    await Promise.race([requested, page.waitForTimeout(10000).then(() => { throw Error('Missing second garage request'); })]);
    await checkAbsent();
  } finally {
    releaseSecond();
  }
  await second.first().waitFor();
  await checkAbsent();
  await page.reload();
  await second.first().waitFor();
  await checkAbsent();
  return 'PASS two distinct garages, sign-out, Back, protected reload, sign-in and reload';
}
