// Run against the production frontend on loopback. The clock and session are synthetic.
async page => {
  const base = 'http://127.0.0.1:3216';
  const start = Date.UTC(2026, 0, 1);
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;
  const user = { id: 'aaaaaaaa-0000-4000-8000-00000000000a', name: 'Idle QA', role: 'TRAVELER', email: 'idle@example.test' };
  const check = (ok, message) => { if (!ok) throw new Error(message); };
  const dashboard = page.getByRole('link', { name: /^Dashboard/ });
  const activity = [];
  let until = start + day;
  await page.clock.install({time: start});
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base) return route.abort();
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    if (url.pathname !== '/api/v1/auth/refresh') return route.fulfill({json:{ success:true, data:[] }});
    const body = request.postDataJSON();
    const now = await page.evaluate(() => Date.now());
    if (now >= until) return route.fulfill({status:401,json:{success:false}});
    if (body?.activityAgeMs !== undefined) {
      activity.push(body.activityAgeMs);
      until = now + day - body.activityAgeMs;
    }
    const claims = { sub: user.id, exp: Math.floor(now / 1000) + 900, idleUntil: until };
    const accessToken = 'fixture.' + btoa(JSON.stringify(claims)) + '.fixture';
    return route.fulfill({ json: { success:true, data:{ user, accessToken } } });
  });

  await page.goto(base);
  await dashboard.waitFor();
  check(await page.locator('link[rel="icon"][href^="/favicon.svg?"]').count() === 1, 'versioned favicon');
  await page.clock.fastForward(23 * hour);
  check(await dashboard.isVisible() && activity.length === 0, 'restore and timers must not count as input');
  const synced = page.waitForResponse(r => r.url().endsWith('/auth/refresh'));
  await page.keyboard.press('Tab');
  await synced;
  await page.waitForFunction(() => document.readyState === 'complete');
  await page.waitForTimeout(100);
  check(activity.length === 1 && activity[0] < 10000, 'trusted keyboard input must be synced');
  await page.clock.fastForward(2 * hour);
  check(await dashboard.isVisible(), 'active session should outlast the original deadline');
  await page.clock.fastForward(22 * hour + 2000);
  await page.locator('.drive-nav').getByRole('link', { name: /^Sign in/ }).waitFor();
  check(!await dashboard.isVisible(), 'idle tab should clear the account');
  const rejected = page.waitForResponse(r => r.url().endsWith('/auth/refresh') && r.status() === 401);
  await page.reload();
  await rejected;
  await page.locator('.drive-nav').getByRole('link',{ name:'Sign in' }).waitFor();
  check(activity.length === 1, 'no phantom activity from automatic requests');
  return 'Versioned icon, 23h idle, real input, 24h timeout and reload passed';
}
