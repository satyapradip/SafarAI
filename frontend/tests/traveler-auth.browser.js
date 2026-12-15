// Run with Playwright CLI against the isolated Next frontend on loopback port 3194.
// No email, database or external provider is involved. Account responses are synthetic.
async (page) => {
  const origin = 'http://127.0.0.1:3194';
  const context = page.context();
  const traveler = { id: 'aaaaaaaa-0000-4000-8000-00000000000a', name: 'Journey QA',
    role: 'TRAVELER', email: 'journey@example.test' };
  const session = { user: traveler, accessToken: 'fixture-access' };
  const counts = { register: 0, login: 0, refresh: 0, forgot: 0, reset: 0 };
  let registered = false;
  const resetToken = 'x'.repeat(43);
  const check = (value, message) => { if (!value) throw new Error(message); };
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    const ok = (data, status = 200) => route.fulfill({ status, json: { success: true, data } });
    const fail = (status) => route.fulfill({ status, json: { success: false, error: { message: 'Fixture request declined' } } });
    switch (url.pathname.slice(7)) {
      case '/auth/register': {
        const payload = route.request().postDataJSON();
        check(payload.role === 'TRAVELER' && payload.email === traveler.email, 'registration contract');
        counts.register++; registered = true; return ok(session, 201);
      }
      case '/auth/login': counts.login++; return fail(401);
      case '/auth/refresh': counts.refresh++; return registered ? ok(session) : fail(401);
      case '/auth/me': return ok(traveler);
      case '/auth/forgot-password': counts.forgot++; return ok({ message: 'Request received' }, 202);
      case '/auth/reset-password':
        counts.reset++;
        check(route.request().postDataJSON().token === resetToken, 'expected synthetic fragment');
        return counts.reset === 1 ? fail(400) : ok({ message: 'Password changed' });
      default: return ok([]);
    }
  });
  try {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(origin + '/login');
    const secret = await page.evaluate(() => 'A1' + crypto.randomUUID());
    await page.getByLabel(/^Email/).fill(traveler.email);
    await page.locator('input[autocomplete="current-password"]').fill(secret);
    await page.locator('button[type=submit]').click();
    await page.getByTestId('login-error').waitFor();
    check(counts.login === 1 && new URL(page.url()).pathname === '/login', 'rejected login stays on the form');
    const attemptsBeforeRegistration = counts.login;
    await page.goto(origin + '/register');
    await page.getByLabel(/^Name/).fill(traveler.name);
    await page.getByLabel(/^Email/).fill(traveler.email);
    await page.locator('input[autocomplete="new-password"]').fill(secret);
    await page.getByRole('checkbox').check();
    await page.locator('button[type=submit]').click();
    await page.waitForURL(url => ['/dashboard', '/login'].includes(url.pathname));
    check(counts.register === 1 && counts.login === attemptsBeforeRegistration && new URL(page.url()).pathname === '/dashboard',
      'Registration must use the issued session without a second login');
    const restored = page.waitForResponse(response => response.url() === origin + '/api/v1/auth/refresh' && response.ok());
    await page.reload();
    await restored;
    await page.getByRole('heading', { name: /Journey/ }).first().waitFor();
    check(new URL(page.url()).pathname === '/dashboard', 'reload should retain the registered session');
    await page.goto(origin + '/forgot-password');
    await page.getByLabel(/^Email/).fill(traveler.email);
    await page.getByRole('button', { name: 'Request recovery email' }).click();
    await page.getByText('Request received', { exact: true }).waitFor();
    check(counts.forgot === 1, 'single recovery request');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(origin + '/reset-password');
    await page.getByText('Recovery link required', { exact: true }).waitFor();
    await page.goto(origin + '/login');
    await page.goto(origin + '/reset-password#' + resetToken);
    const password = page.locator('input[autocomplete="new-password"]');
    await password.waitFor();
    check(!new URL(page.url()).hash && counts.reset === 0, 'preview must scrub the fragment without submitting');
    const toggle = page.getByRole('button', { name: 'Show password' });
    check(await password.getAttribute('type') === 'password', 'recovery password starts masked');
    await toggle.click();
    check(await password.getAttribute('type') === 'text' && await toggle.getAttribute('aria-pressed') === 'true', 'reveal reset password');
    await toggle.click();
    check(await password.getAttribute('type') === 'password' && counts.reset === 0, 'mask again without submitting');
    await password.fill(secret);
    await page.getByRole('button', { name: 'Change password' }).click();
    await page.getByText('Could not complete recovery', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Change password' }).click();
    await page.getByText('Password changed', { exact: true }).waitFor();
    check(counts.reset === 2, 'manual reset retry');
    // Both tabs share a rotating HTTP-only cookie. Hold the first refresh until the
    // second tab is hydrated and either waits for its turn or starts a concurrent POST.
    const second = await context.newPage();
    let calls = 0;
    let release;
    const firstGate = new Promise(resolve => { release = resolve; });
    const filter = '**/api/v1/auth/refresh';
    await context.route(filter, async route => {
      if (++calls === 1) await firstGate;
      await route.fulfill({ json: { success: true, data: session } });
    });
    try {
      const firstResponse = page.waitForResponse(response => response.url().endsWith('/auth/refresh'));
      await page.goto(origin + '/dashboard');
      const deadline = Date.now() + 10000;
      while (!calls && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
      check(calls === 1, 'first tab should request a refresh');
      await second.goto(origin + '/dashboard');
      while (calls === 1 && Date.now() < deadline) {
        const queued = await second.evaluate(async () => (await navigator.locks.query()).pending
          .some(lock => lock.name === 'safarai:refresh'));
        if (queued) break;
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      check(calls === 1 && Date.now() < deadline, 'two tabs must queue refresh requests for the shared cookie');
      release();
      await firstResponse;
      await second.getByRole('heading', { name: /Journey/ }).first().waitFor();
      check(calls === 2, 'both tabs should restore through serialized refresh requests');
    } finally {
      release();
      await second.close();
      await context.unroute(filter);
    }
    return 'PASS rejected sign-in, registration, reload, recovery, reset rejection and retry, and serialized two-tab restore';
  } finally { await context.unrouteAll({ behavior: 'wait' }); }
}
