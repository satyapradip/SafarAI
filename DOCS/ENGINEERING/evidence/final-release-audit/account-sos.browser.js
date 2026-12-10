// Run via Playwright CLI against the loopback production frontend. Every account response is synthetic.
async page => {
  const base = 'http://127.0.0.1:3196';
  const user = { id: 'bbbbbbbb-0000-4000-8000-00000000000b', name: 'Atlas Traveler', email: 'atlas@example.test', role: 'TRAVELER' };
  let active = true;
  let historyFails = true;
  let posts = 0;
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base || url.pathname.startsWith('/socket.io')) return route.abort();
    if (!url.pathname.startsWith('/api/v1/')) return route.continue();
    const path = url.pathname.slice(7);
    const ok = data => route.fulfill({json: {success:true, data}});
    const error = status => route.fulfill({status, json:{success:false,error:{message:'Fixture unavailable'}}});
    if (path === '/auth/refresh') return active ? ok({user,accessToken:'audit-fixture'}) : error(401);
    if (path === '/auth/me') return active ? ok(user) : error(401);
    if (path === '/auth/logout') { active = false; return ok(null); }
    if (path === '/trips' && historyFails) return error(503);
    if (route.request().method() === 'POST') posts++;
    return ok([]);
  });
  await page.setViewportSize({width:1366,height:768});
  await page.goto(base+'/dashboard');
  await page.getByRole('heading',{name:/Atlas/}).waitFor();
  await page.goto(base+'/trips');
  const retry=page.getByRole('button',{name:/retry|try again/i}).first();
  await retry.waitFor();
  historyFails=false;
  await retry.click();
  await page.getByTestId('trips-empty').waitFor();
  await page.getByRole('button',{name:'Sign out',exact:true}).first().click();
  await page.waitForURL(u=>u.pathname==='/login'||u.pathname==='/');
  await page.goBack();
  await page.goto(base+'/trips');
  await page.waitForURL(u=>u.pathname==='/login');
  await page.reload();
  if(await page.getByTestId('trips-empty').count())throw Error('signed-out private history visible');
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
      getCurrentPosition:(_ok,fail)=>fail({code:1,PERMISSION_DENIED:1,message:'Permission denied'})
    }});
  });
  await page.goto(base+'/sos');
  await page.getByTestId('sos-share-location').click();
  await page.getByText(/denied|blocked|allow location/i).first().waitFor();
  const emergency=page.getByRole('link',{name:/Call 112/i}).first();
  if(await emergency.getAttribute('href')!=='tel:112'||posts!==0)throw Error('SOS fallback or unexpected write');
  return 'PASS dashboard, failed history and retry, sign-out, guest route guard and SOS permission denial without a call or incident.';
}
