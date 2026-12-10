// Run with Playwright CLI against a local production build on port 3216.
// Every account, API response and travel search used here is synthetic.
async page => {
  const origin = 'http://127.0.0.1:3216';
  const context = page.context();
  const user = { id: 'aaaaaaaa-0000-4000-8000-00000000000a', name: 'Atlas Traveler', email: 'atlas@example.test', role: 'TRAVELER' };
  const secret = 'Q7' + await page.evaluate(() => Array.from(crypto.getRandomValues(new Uint32Array(4))).join(''));
  const counts = { login: 0, register: 0 };
  const observations = [];
  const pageErrors = [];
  const check = (ok, label) => { if (!ok) throw new Error(label); };
  let signedIn = false;
  let decline = true;
  let release;
  let gate;
  const session = { user, accessToken: 'local-fixture-access' };
  page.on('pageerror', error => pageErrors.push(error.name));
  await context.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.origin !== origin || u.pathname.startsWith('/socket.io/')) return route.abort();
    if (!u.pathname.startsWith('/api/v1/')) return route.continue();
    const ok = (data, status = 200) => route.fulfill({ status, json: { success: true, data } });
    const fail = (status, message) => route.fulfill({ status, json: { success: false, error: { message } } });
    switch (u.pathname.slice(7)) {
      case '/auth/login':
      case '/auth/register': {
        const kind = u.pathname.endsWith('login') ? 'login' : 'register';
        counts[kind]++;
        if (gate) await gate;
        if (decline) return fail(kind === 'login' ? 401 : 409, kind === 'login' ? 'Invalid credentials' : 'Email already registered');
        signedIn = true;
        return ok(session, kind === 'register' ? 201 : 200);
      }
      case '/auth/refresh': return signedIn ? ok(session) : fail(401, 'Signed out');
      case '/auth/me': return ok(user);
      default: return ok([]);
    }
  });
  const email = page.locator('input[name=email]');
  const password = page.locator('input[name=password]');
  const submit = page.locator('form button[type=submit]');
  const fillAccount = async () => {
    await email.fill(user.email);
    await password.fill(secret);
  };
  const slowRejection = async (kind) => {
    gate = new Promise(resolve => { release = resolve; });
    const first = counts[kind];
    const request = page.waitForRequest(req => req.url().endsWith('/auth/' + kind));
    await password.press('Enter');
    await request;
    check(await submit.isDisabled(), kind + ' pending submit');
    await page.locator('form').evaluate(form => form.requestSubmit());
    release();
    await page.getByTestId(kind + '-error').waitFor();
    check(counts[kind] === first + 1 && await email.inputValue() === user.email, kind + ' errors retain email and send once');
    gate = null;
    decline = false;
  };
  const clean = async () => {
    const persisted = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]));
    check(!persisted.includes(secret), 'password absent from storage and URL');
  };
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 375, height: 812 });
    // Simulate missing artwork on a slow connection. The actual starter remains interactive.
    await page.route('**/_next/image*', route => route.abort());
    await page.goto(origin);
    const from = page.locator('#trip-starter-from');
    const to = page.locator('#trip-starter-to');
    await from.fill('Mysuru');
    await to.fill('Bengaluru');
    await page.getByRole('button', { name: /swap starting/i }).click();
    check(await from.inputValue() === 'Bengaluru' && await to.inputValue() === 'Mysuru', 'swap both places');
    await to.press('Tab');
    const trip = page.getByRole('button', { name: 'Plan this trip' });
    check(await trip.evaluate(el => el.matches(':focus-visible') && (getComputedStyle(el).outlineStyle !== 'none' || getComputedStyle(el).boxShadow !== 'none')), 'visible keyboard focus');
    check(await trip.evaluate(el => getComputedStyle(document.documentElement).scrollBehavior === 'auto' && parseFloat(getComputedStyle(el).transitionDuration) < .001), 'reduced motion');
    await page.keyboard.press('Enter');
    await page.waitForURL(u => u.pathname === '/trips/plan' && u.searchParams.get('from') === 'Bengaluru' && u.searchParams.get('to') === 'Mysuru');
    await page.locator('input[value="Bengaluru"]').first().waitFor();
    await page.locator('input[value="Mysuru"]').first().waitFor();
    observations.push('Guest starter and swap hand off editable place queries with unavailable artwork and reduced motion');
    await page.unroute('**/_next/image*');
    await page.goto(origin);
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('dialog').getByRole('link', { name: 'Sign in' }).click();
    await page.waitForURL('**/login');
    check(await page.getByRole('link', { name: 'Forgot password?' }).getAttribute('href') === '/forgot-password', 'forgot password destination');
    await page.getByRole('link', { name: 'Create an account', exact: true }).click();
    await page.waitForURL('**/register');
    await page.getByLabel(/^Name/).fill(user.name);
    await fillAccount();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Show password' }).click();
    check(await password.getAttribute('type') === 'text', 'password visibility');
    await page.getByRole('button', { name: 'Show password' }).click();
    check(await password.getAttribute('autocomplete') === 'new-password', 'signup autofill');
    await page.setViewportSize({ width: 375, height: 480 });
    await password.focus();
    await password.scrollIntoViewIfNeeded();
    check(await password.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight && getComputedStyle(el).fontSize === '16px' && document.documentElement.scrollWidth <= innerWidth), 'reduced keyboard viewport remains usable');
    await slowRejection('register');
    check(await page.getByLabel(/^Name/).inputValue() === user.name, 'registration retains name');
    await clean();
    await submit.click();
    await page.waitForURL('**/dashboard');
    observations.push('Mobile menu to signup, duplicate registration, slow request, keyboard viewport, retry to dashboard');
    signedIn = false;
    decline = true;
    await page.setViewportSize({ width: 1366, height: 768 });
    const next = '/trips/plan?from=Pune&to=Mumbai';
    await page.goto(origin + '/login?next=' + encodeURIComponent(next));
    await page.getByRole('link', { name: 'Create an account', exact: true }).click();
    await page.waitForURL(u => u.pathname === '/register' && u.searchParams.get('next') === next);
    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(u => u.pathname === '/login' && u.searchParams.get('next') === next);
    await fillAccount();
    check(await password.getAttribute('autocomplete') === 'current-password', 'signin autofill');
    await slowRejection('login');
    await clean();
    await email.press('Enter');
    await page.waitForURL(origin + next);
    observations.push('Desktop auth switch retains validated return path, failed signin retries to planner');
    signedIn = false;
    await page.goto(origin + '/login?next=' + encodeURIComponent('https://elsewhere.invalid/'));
    check(await page.getByRole('link', { name: 'Create an account', exact: true }).getAttribute('href') === '/register', 'unsafe return omitted');
    await fillAccount();
    await submit.click();
    await page.waitForURL('**/dashboard');
    await clean();
    observations.push('Invalid return falls back to dashboard');
    check(!pageErrors.length, 'Uncaught page errors: ' + pageErrors.join(', '));
    return { observations, counts };
  } finally {
    if (release) release();
    await context.unrouteAll({ behavior: 'wait' });
  }
}
