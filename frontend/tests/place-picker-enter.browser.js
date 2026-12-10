// Verify the real form's implicit submit path after the suggestion list settles.
async page => {
  const origin = 'http://127.0.0.1:3196';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname.startsWith('/socket.io')) return route.abort();
    if (url.pathname.startsWith('/api/')) return route.fulfill({status:401,json:{success:false}});
    return route.continue();
  });
  for (const width of [375, 1366]) {
    await page.setViewportSize({width, height:812});
    await page.goto(origin + '/trips/plan');
    const field = page.getByRole('combobox',{name:'Destination'});
    await field.fill('Karnataka');
    await page.getByRole('option').first().waitFor();
    await field.press('ArrowDown');
    await field.fill('Maharashtra');
    const pune = page.getByRole('option',{name:/Pune Hinjewadi/});
    await pune.waitFor();
    await field.evaluate(el => {
      el.form.dataset.submitCount = '0';
      el.form.addEventListener('submit', () => { el.form.dataset.submitCount = '1'; }, {once:true});
    });
    await field.press('Enter');
    if (!await field.evaluate(el => el.form.dataset.submitCount === '0' && document.activeElement === el)) {
      throw Error('Enter submitted an unconfirmed place or moved focus at ' + width);
    }
    await field.press('ArrowDown');
    await field.press('Enter');
    if (await field.inputValue() === 'Maharashtra') throw Error('Keyboard selection did not confirm a place');
  }
  return 'PASS unconfirmed Enter and explicit keyboard selection at 375px and 1366px';
}
