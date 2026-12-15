// Run with Playwright against the local production frontend. No account or live API required.
async page => {
  const origin = 'http://127.0.0.1:3216';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 401, json: { success: false } });
    return route.continue();
  });
  const verify = (ok, message) => { if (!ok) throw new Error(message); };
  const button = name => page.getByRole('button', { name, exact: true });
  const hero = page.locator('.drive');
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(w => innerWidth === w, width);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  const scene = async name => {
    await page.locator('.drive[data-scene="' + name + '"]').waitFor({ timeout: 12000 });
    verify(await hero.locator('h1').count() === 1, 'one active headline');
  };

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin);
  await scene('mountains');
  await page.locator('.drive[data-playing="true"]').waitFor();
  const started = Date.now();
  await scene('desert');
  verify(Date.now() - started >= 9000, 'scene should last ten seconds');
  await button('Pause journey').click();
  verify(await hero.getAttribute('data-playing') === 'false', 'paused');
  await button('Next scene').click();
  await scene('sea');
  await page.reload();
  await scene('mountains');
  await button('Previous scene').click();
  await scene('sea');
  const from = page.locator('#trip-starter-from');
  await from.fill('Panaji');
  verify(await hero.getAttribute('data-playing') === 'false', 'no auto-advance during editing');
  await button('Next scene').click();
  await scene('mountains');
  verify(await from.inputValue() === 'Panaji', 'editing survives scene change');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button('Pause journey').waitFor({ state: 'hidden' });
  for (const [width, height] of [[320,640], [390,844], [768,1024], [1024,768], [1440,900]]) {
    await resize(width, height);
    for (const name of ['mountains','desert','sea']) {
      await scene(name);
      verify(await hero.getAttribute('data-playing') === 'false', 'no autoplay in reduced motion');
      verify(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page fits ' + width);
      await page.evaluate(() => document.fonts.ready);
      const nav = await page.locator('.drive-nav').boundingBox();
      verify(!await button('Ask SafarAI CoPilot').isVisible(), 'floating button clears planner ' + width);
      const heading = await hero.locator('h1').boundingBox();
      verify(heading.y >= nav.y + nav.height - 1, 'title clears navigation ' + name + width);
      verify(await hero.locator('h1').evaluate(h => h.scrollWidth <= h.clientWidth + 2), 'heading fits ' + name + width);
      const controls = await hero.locator('.drive-controls').boundingBox();
      const form = await hero.locator('form').boundingBox();
      verify(controls.y + controls.height <= form.y || controls.x + controls.width <= form.x, 'controls clear form ' + name + width);
      await button('Next scene').click();
    }
  }
  const how = page.locator('#how');
  const steps = how.getByRole('listitem');
  verify(await steps.count() === 3, 'three planning steps');
  verify(await how.getByRole('link', { name: 'Start planning' }).getAttribute('href') === '/trips/plan', 'planning link');
  for (const width of [375, 1440]) {
    await resize(width, 820);
    const first = await steps.nth(0).boundingBox();
    const next = await steps.nth(1).boundingBox();
    verify(width < 768 ? next.y > first.y : next.x > first.x, 'step layout ' + width);
  }
  const car = page.locator('.route-car');
  const scrollRoute = async offset => {
    await page.locator('.route-model').evaluate((model, ratio) => {
      window.scrollBy({ top: model.getBoundingClientRect().top - innerHeight * ratio, behavior: 'instant' });
    }, offset);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return car.evaluate(el => parseFloat(getComputedStyle(el).offsetDistance));
  };
  verify(await scrollRoute(.7) === await scrollRoute(.1), 'car stays still with reduced motion');
  if (await page.evaluate(() => CSS.supports('animation-timeline: view()'))) {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    verify(await scrollRoute(.7) < await scrollRoute(.1), 'car follows the route as you scroll');
  }
  return 'Scroll-driven EV, rotation, reload, editing, pause, reduced motion and 15 responsive layouts passed';
}
