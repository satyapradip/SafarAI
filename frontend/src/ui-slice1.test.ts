import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';

// UI overhaul slice 1 (DEC-057): functional-correctness source guards for wiring the lib/ logic tests cannot
// reach (no component rendering in this suite). Comments are stripped so they cannot satisfy or break a guard.

const SRC = fileURLToPath(new URL('.', import.meta.url));

function raw(relPath: string): string {
  return readFileSync(join(SRC, relPath), 'utf8');
}

function code(relPath: string): string {
  return raw(relPath)
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const sourceFiles = walk(SRC).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));

describe('A. wizard place selection', () => {
  const step = code('components/wizard/StepRoute.tsx');
  const page = code('app/trips/plan/page.tsx');

  it('typing never keeps the previous coordinates', () => {
    expect(step).not.toMatch(/\.\.\.origin,\s*name/);
    expect(step).not.toMatch(/\.\.\.destination,\s*name/);
    // Phase 2: the input lives in components/ui/combobox.tsx; the field still turns every keystroke into
    // unselected text.
    expect(code('components/wizard/PlaceSearchField.tsx')).toContain('onInputChange={(value) => onChange(typePlace(value))}');
  });

  it('the wizard has no preset places and submits only resolved, ready places', () => {
    expect(page).not.toMatch(/DEFAULT_ORIGIN|DEFAULT_DESTINATION/);
    expect(page).toContain('routeSelection(originDraft, destinationDraft)');
    expect(page).toMatch(/if \(!origin \|\| !destination \|\| !selection\.ready\)/);
    expect(page).toContain('canSubmit={selection.ready}');
  });

  it('steps after the route cannot be reached until both places are chosen', () => {
    expect(page).toMatch(/if \(step > ROUTE_STEP && !selection\.ready\)/);
    expect(page).toContain('onClick={() => goToStep(stepNum)}');
    expect(page).not.toMatch(/setCurrentStep\(\(prev\) => Math\.min\(TOTAL_STEPS/);
  });

  it('places stored by the old wizard (v2) are restored as text only', () => {
    expect(page).toContain('queryOnlyDraft(parsed.origin?.name)');
    expect(page).toContain('restorePlaceDraft(parsed.originDraft)');
  });

  it('the place search reuses the planner geocoder and offers only valid results', () => {
    const field = code('components/wizard/PlaceSearchField.tsx');
    expect(field).toContain("from '@/lib/geocoding'");
    expect(field).toContain('searchPlaces(draft.query, controller.signal)');
    expect(field).toContain('selectPlace(hub) !== null');
    // The ARIA combobox pattern is the shared primitive the field is built on.
    expect(field).toContain("from '@/components/ui/combobox'");
    const combobox = code('components/ui/combobox.tsx');
    expect(combobox).toMatch(/role="combobox"/);
    expect(combobox).toMatch(/role="listbox"/);
  });

  it('quick-pick corridors show no unsourced distances', () => {
    expect(step).not.toMatch(/distanceKm:\s*\d/);
  });
});

describe('B. landing travel console', () => {
  const consoleSrc = code('components/landing/FloatingTravelConsole.tsx');

  it('has no fields that are discarded (SOC, vehicle, connector, power, battery, SOS)', () => {
    expect(consoleSrc).not.toMatch(/<select/);
    expect(consoleSrc).not.toMatch(/setSoc|setVehicle|setConnectorType|setMinPower|setBatteryModel|setOdometerKm|setDcfcRatio|setSosLocation|setSosIssue/);
  });

  it('passes the places it collects to the wizard', () => {
    expect(consoleSrc).toContain('router.push(wizardPrefillHref(origin, destination))');
    expect(consoleSrc).toMatch(/htmlFor="trip-starter-from"/);
    expect(consoleSrc).toMatch(/htmlFor="trip-starter-to"/);
  });
});

describe('C. navigation and sharing', () => {
  it('the footer /#scenic link has a target', () => {
    expect(code('components/landing/LandingFooter.tsx')).toContain('href="/#scenic"');
    expect(code('components/landing/ScenicCorridorsGrid.tsx')).toMatch(/<section id="scenic"/);
  });

  it('the 404 search plans a trip through the wizard, not an unread planner parameter', () => {
    const notFound = code('components/error/NotFoundView.tsx');
    expect(notFound).not.toContain('/routes/planner?destination=');
    expect(notFound).toContain("router.push(wizardPrefillHref('', searchQuery))");
  });

  it('nothing links to an unread planner destination parameter', () => {
    for (const file of sourceFiles) {
      expect(readFileSync(file, 'utf8'), relative(SRC, file)).not.toContain('routes/planner?destination');
    }
  });

  it('trip sharing falls back to the clipboard and reports the outcome', () => {
    const trip = code('app/trips/[id]/page.tsx');
    expect(trip).toContain('shareOrCopyLink({ title: itinerary.title, url: window.location.href }, navigator)');
    expect(trip).not.toMatch(/if \(navigator\.share\)/);
    expect(trip).toMatch(/role="status"[^>]*data-testid="share-status"/);
  });

  it('no link to the always-unavailable trip summary or an ESG certificate', () => {
    const trip = code('app/trips/[id]/page.tsx');
    expect(trip).not.toMatch(/summaryUrl|\/summary|ESG|Certificate/);
    expect(code('components/shared/Sidebar.tsx')).not.toMatch(/tripSummaryHref|Trip summary/);
  });

  // Every static internal link in the UI must resolve to a page in app/ (route groups and dynamic segments
  // handled). Dynamic hrefs are covered by the trip-navigation helpers' own tests.
  it('every static internal link points to an existing page', () => {
    const appDir = join(SRC, 'app');
    const routes = walk(appDir)
      .filter((f) => f.endsWith(`${sep}page.tsx`))
      .map((f) =>
        relative(appDir, f)
          .split(sep)
          .slice(0, -1)
          .filter((seg) => !/^\(.*\)$/.test(seg))
      );
    const publicDir = join(SRC, '..', 'public');
    const exists = (path: string) => {
      // Static assets (favicon etc.) are served from public/.
      if (/\.[a-z0-9]+$/i.test(path)) return readdirSync(publicDir).includes(path.slice(1));
      const segs = path.split('/').filter(Boolean);
      return routes.some(
        (route) => route.length === segs.length && route.every((r, i) => /^\[.*\]$/.test(r) || r === segs[i])
      );
    };

    const linkPattern = /(?:href=["']|href:\s*['"]|router\.(?:push|replace)\(\s*['"])(\/[^"'`?#]*)/g;
    const broken: string[] = [];
    for (const file of sourceFiles.filter((f) => /[\\/](app|components)[\\/]/.test(f))) {
      for (const match of code(relative(SRC, file)).matchAll(linkPattern)) {
        const path = match[1] === '' ? '/' : match[1];
        if (!exists(path)) broken.push(`${relative(SRC, file)} → ${path}`);
      }
    }
    expect(broken).toEqual([]);
  });
});

describe('D. geolocation only after a user action', () => {
  it('the Copilot button does not request location on load; the drawer asks on tap', () => {
    const fab = code('components/copilot/FloatingCoPilotButton.tsx');
    expect(fab).not.toMatch(/navigator\.geolocation\.getCurrentPosition/);
    expect(fab).toContain('onRequestLocation={handleRequestLocation}');
    const drawer = code('components/copilot/AIAssistantDrawer.tsx');
    expect(drawer).toContain('onClick={onRequestLocation}');
    expect(drawer).toContain('COPILOT_LOCATION_EXPLANATION');
  });

  it('the stations page asks only from its "Use my location" control', () => {
    const stations = code('app/(dashboard)/stations/page.tsx');
    expect(stations).not.toMatch(/navigator\.geolocation\.getCurrentPosition/);
    expect(stations).toContain('onClick={handleUseMyLocation}');
    expect(stations).toContain('centreLabel(centre)');
  });

  it('the stations page has no default search location and searches nothing without one', () => {
    const stations = code('app/(dashboard)/stations/page.tsx');
    expect(stations).not.toMatch(/19\.076|72\.8777|Mumbai/);
    expect(stations).toContain('useState<SearchCentre | null>(null)');
    expect(stations).toMatch(/const fetchStations = useCallback\(async \(\) => \{\s*if \(!centre\) return;/);
    expect(stations).toContain('data-testid={centre ? \'stations-search-centre\' : \'stations-no-search-location\'}');
    // The three ways forward from the empty state.
    expect(stations).toContain('Use my location');
    expect(stations).toContain('Choose a location');
    expect(stations).toContain('href="/trips/plan"');
  });

  it('only the latest stations request may update the list (no stale centre or filter results)', () => {
    const stations = code('app/(dashboard)/stations/page.tsx');
    expect(stations).toContain('const seq = ++requestSeq.current;');
    // The success, failure and loading paths are each guarded by the sequence check.
    expect(stations.match(/seq !== requestSeq\.current\) return;/g)).toHaveLength(2);
    expect(stations).toContain('if (seq === requestSeq.current) setIsLoading(false);');
  });

  it('the maps have no Mumbai default location', () => {
    for (const file of ['components/map/StationLocatorMap.tsx', 'components/map/DynamicStationMap.tsx', 'components/map/LeafletRouteMap.tsx']) {
      expect(code(file)).not.toMatch(/19\.076|72\.8777|Mumbai/);
    }
    // The station map always receives the page's search centre; there is no fallback.
    expect(code('components/map/StationLocatorMap.tsx')).toMatch(/\n\s+center: \[number, number\];/);
    expect(code('components/map/DynamicStationMap.tsx')).toMatch(/\n\s+center: \[number, number\];/);
    // Without an origin the route map opens on a country-wide overview, not a city.
    expect(code('components/map/LeafletRouteMap.tsx')).toContain(': INDIA_OVERVIEW_CENTER;');
  });

  it('the SOS page requests location only from its button, never on open', () => {
    const sos = code('app/(dashboard)/sos/page.tsx');
    expect(sos).not.toMatch(/useEffect\(\(\) => \{\s*requestDeviceLocation\(\);?\s*\}/);
    expect(sos).toMatch(/onClick=\{requestDeviceLocation\}/);
    expect(sos).toContain("'Share my location'");
  });

  it('only the opt-in live watch and the SOS page call the geolocation API directly', () => {
    const callers = sourceFiles
      .filter((f) => /navigator\.geolocation\.(getCurrentPosition|watchPosition)/.test(code(relative(SRC, f))))
      .map((f) => relative(SRC, f).split(sep).join('/'))
      .sort();
    expect(callers).toEqual(['app/(dashboard)/sos/page.tsx', 'app/trips/[id]/live/page.tsx']);
  });
});

// Findings from browser QA (slice 1).
describe('browser QA regressions', () => {
  it('F1: the wizard removes ?from=&to= after applying them, so a reload keeps the chosen places', () => {
    expect(code('app/trips/plan/page.tsx')).toMatch(
      /setCurrentStep\(ROUTE_STEP\);\s*window\.history\.replaceState\(window\.history\.state, '', window\.location\.pathname\);/
    );
  });

  it('F2: the Copilot button does not float (a moving target, and forbidden idle motion)', () => {
    expect(code('components/copilot/FloatingCoPilotButton.tsx')).not.toMatch(/animate-classy-float|animate-float|animate-bounce/);
  });

  it('F3: the 404 search button meets the minimum touch size', () => {
    const notFound = code('components/error/NotFoundView.tsx');
    expect(notFound).toMatch(/type="submit"\s*className="[^"]*min-h-\[40px\]/);
    expect(notFound).toMatch(/aria-label="Destination to plan a trip to"/);
  });

  it('F4: the stations count is shown only after a search has a location', () => {
    expect(code('app/(dashboard)/stations/page.tsx')).toMatch(
      /\{centre && !isLoading && \(\s*<div className="[^"]*" data-testid="stations-result-count">/
    );
  });
});

describe('E. truthful product language', () => {
  const visibleCopyFiles = sourceFiles.filter((f) => /[\\/](app|components)[\\/]/.test(f));

  it.each([
    [/verified boutique stays/i, 'verified boutique stays'],
    [/rain-?swaps?/i, 'weather rain-swaps'],
    [/ESG Carbon|Carbon Metrics & Certificate/i, 'ESG certificate'],
    [/Co-Pilot HUD|In-Cabin/i, 'in-car HUD wording'],
    [/live telemetry\.\.\./i, 'live telemetry loading claim'],
    [/verified modern highway plazas/i, 'verified highway plazas'],
    [/Recalculate your telemetry/i, '404 telemetry claim'],
    [/Phase 4: Unified AI/i, 'internal phase label'],
  ])('no UI file contains %s', (pattern) => {
    for (const file of visibleCopyFiles) {
      expect(code(relative(SRC, file)), relative(SRC, file)).not.toMatch(pattern);
    }
  });

  it('the realtime badge reports a connection, not "LIVE" data', () => {
    const navbar = code('components/shared/Navbar.tsx');
    expect(navbar).not.toMatch(/'LIVE'|'CONNECTING'/);
    expect(navbar).toContain("isConnected ? 'Connected' : 'Offline'");
  });
});
