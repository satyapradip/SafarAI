// Delay the client bundle on a direct planner visit. Any edit the page accepts must survive restoration.
async page => {
  const origin = 'http://127.0.0.1:3196';
  let resume;
  const gate = new Promise(resolve => { resume = resolve; });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith('/socket.io/')) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 401, json: { success: false } });
    if (url.pathname.startsWith('/_next/') && url.pathname.endsWith('.js')) await gate;
    return route.continue();
  });
  try {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(origin + '/trips/plan', { waitUntil: 'commit' });
    const field = page.locator('[data-field="destination"] input');
    await field.waitFor({ state: 'attached' });
    const acceptsInput = await field.evaluate(el => !el.disabled && !el.readOnly && !el.closest('[inert],fieldset[disabled]'));
    if (acceptsInput) await field.fill('Maharashtra');
    resume();
    await page.waitForLoadState('load');
    if (!acceptsInput) await page.getByRole('combobox', { name: 'Destination' }).fill('Maharashtra');
    await page.getByRole('option', { name: /Pune Hinjewadi/ }).waitFor();
    if (await field.inputValue() !== 'Maharashtra') throw Error('Accepted destination was replaced during restoration');
    return 'PASS the first accepted edit survives delayed hydration and yields real catalog suggestions';
  } finally {
    resume();
  }
}
