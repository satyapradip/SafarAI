import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

/**
 * R0 containment guard. Production surfaces must not ship fabricated data. Each test reads a surface's
 * source with comments stripped (so explanatory notes do not count) and fails if a known fabrication
 * returns. Behaviour is covered by the lib/*.test.ts unit tests; rendered-component tests arrive with
 * Testing Library in R2.
 */

const SRC = fileURLToPath(new URL('.', import.meta.url));

function code(relPath: string): string {
  const raw = readFileSync(join(SRC, relPath), 'utf8');
  // Block comments, then line comments. `(^|[^:])` keeps URLs such as https://… intact.
  return raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function expectAbsent(relPath: string, markers: Array<string | RegExp>) {
  const text = code(relPath);
  for (const marker of markers) {
    if (typeof marker === 'string') {
      expect(text, `${relPath} must not contain "${marker}"`).not.toContain(marker);
    } else {
      expect(text, `${relPath} must not match ${marker}`).not.toMatch(marker);
    }
  }
}

describe('R0 A: no fake SOS dispatch, landmark, safe haven or ETA', () => {
  const files = ['app/(dashboard)/sos/page.tsx', 'components/copilot/QuickSOSButton.tsx', 'lib/emergency.ts'];

  it('has no dispatch lifecycle, responder, rescue vehicle, ETA, SLA or invented hotline', () => {
    for (const f of files) {
      expectAbsent(f, [
        'Vikram',
        'MH 14',
        /technician/i,
        /rescue (van|fleet|unit)/i,
        /\bETA\b/,
        "'EN_ROUTE'",
        "'ASSIGNED'",
        'BROADCAST',
        /broadcasting/i,
        /\bSLA\b/,
        /guarantee/i,
        /tel:\+?1800/,
        '1800-SAFAR',
        'tel:+919820199887',
        'Math.random',
        'mockIncident',
        'nearestSafeHaven',
        'nearestLandmark',
        'Khandala',
        'Mumbai-Pune',
        '98765 43210',
        '98201 55432',
        /\bDispatched\b/,
        'Lock Bay',
      ]);
    }
  });

  it('shows the NOT_CONNECTED dispatch state and never a default position', () => {
    for (const f of ['app/(dashboard)/sos/page.tsx', 'components/copilot/QuickSOSButton.tsx']) {
      const text = code(f);
      expect(text).toContain('SOS_DISPATCH_NOT_CONNECTED');
      // R1-F: failures go through describeSosRecordFailure (lib/emergency.ts), which still returns
      // SOS_RECORD_FAILED for any non-auth failure and adds the guest sign-in message.
      expect(text).toMatch(/SOS_RECORD_FAILED|describeSosRecordFailure/);
      expect(text).not.toContain('19.0657');
      expect(text).not.toContain('72.8688');
    }
  });

  it('sends the SOS request in the backend schema shape (top-level coordinates)', () => {
    const button = code('components/copilot/QuickSOSButton.tsx');
    expect(button).toContain('latitude: currentLocation.latitude');
    expect(button).not.toMatch(/location:\s*\{/);
    expect(button).not.toContain("issueType: 'ACCIDENT_BREAKDOWN'");
  });
});

describe('R0 B: no hardcoded Copilot trip, vehicle, position or SOC', () => {
  const files = [
    'components/copilot/FloatingCoPilotButton.tsx',
    'components/copilot/AIAssistantDrawer.tsx',
    'lib/copilot-context.ts',
  ];

  it('passes no assumed SOC, position, route names or charger guidance', () => {
    for (const f of files) {
      expectAbsent(f, [
        'currentSocPercent={80}',
        /currentSocPercent\s*=\s*80/,
        '19.0657',
        '72.8688',
        '15.4909',
        '73.8278',
        'Origin Hub',
        'Destination Hub',
        'Active Highway Corridor',
        'Route Context Active',
        '12 km ahead',
        '12 किमी',
        'REROUTE_CHARGER',
        'Reroute to Nearest Charger',
        'Places highlighted on HUD',
        'Safety alert logged',
        'Gemini 3.5',
      ]);
    }
  });

  it('builds the request body from known context only', () => {
    expect(code('components/copilot/AIAssistantDrawer.tsx')).toContain('buildCopilotQueryPayload(');
  });
});

describe('R0 C: charging fallback cannot produce fabricated stations', () => {
  const files = [
    'app/(dashboard)/stations/page.tsx',
    'app/(dashboard)/stations/[id]/page.tsx',
    'components/station/StationCard.tsx',
    'components/map/StationLocatorMap.tsx',
  ];

  it('has no fallback station data, legacy slot rendering or booking lock claims', () => {
    for (const f of files) {
      expectAbsent(f, [
        'FALLBACK_STATIONS',
        'getDynamicFallback',
        'dynamicFallback',
        'DEMO_FIXTURE_NOT_REAL_DATA',
        'availableSlots',
        'Tata Power',
        'Jio-bp',
        'Statiq',
        'ChargeZone',
        'Zeon',
        /Lock 30-Min/i,
        /Reserve 30-Min/i,
        /\/book\b/,
        /guarantee/i,
        /\|\|\s*4\.9/,
        /\|\|\s*18\b/,
        'Live Station Telemetry',
        'PostGIS',
        'Bays Free',
        'Wait ~15m',
        'Solar Canopy',
        'Open 24 hours',
      ]);
    }
  });

  it('starts empty, reports load failure, and reads canonical availability', () => {
    const page = code('app/(dashboard)/stations/page.tsx');
    expect(page).toContain('useState<ChargingStationDto[]>([])');
    expect(page).toContain('NO_VERIFIED_CHARGING_DATA');
    expect(page).toContain('setLoadFailed(true)');
    expect(page).toContain('isReportedAvailable(st.availability)');
    expect(code('components/station/StationCard.tsx')).toContain('describeStationAvailability(station.availability)');
    expect(code('components/map/StationLocatorMap.tsx')).toContain('describeStationAvailability(st.availability)');
  });
});

describe('R0 D: dashboard cannot expose fabricated metrics', () => {
  const dash = 'app/(dashboard)/dashboard/page.tsx';

  it('shows no static vehicle, battery, savings, trip, weather, safety, energy or charger figures', () => {
    expectAbsent(dash, [
      'Nexon',
      '40.5',
      '340 km',
      '96.4',
      'Pristine Anode',
      '36,400',
      '840 kg',
      '24 Completed',
      '3,420',
      '94 / 100',
      '88 / 100',
      '27°C',
      'Rain Swapped',
      '76.2 kWh',
      '24.5 kWh',
      '0.145',
      '|| 164',
      '1 Stop (60kW)',
      '3 Fast Stops',
      'Jio-BP',
      'bay open now',
      /guarantee/i,
      '/trips/demo',
      'Active Demo',
      'Mumbai',
      'Goa',
      '19.0657',
      'Origin Hub',
      'ESG Carbon Pass',
      'Intelligence Core is online',
      'dispatch, police radar',
    ]);
  });

  // DEC-063 (2026-11-01): the dashboard now reads account endpoints. Its components must still never render SOC,
  // connector, consumption or odometer (possible schema defaults) or cost/savings/CO2 claims, and every section
  // keeps its explicit empty state.
  const dashboardFiles = [
    dash,
    'components/dashboard/JourneyCard.tsx',
    'components/dashboard/VehicleCard.tsx',
    'components/dashboard/RecentTrips.tsx',
    'components/dashboard/QuickActions.tsx',
  ];

  it('never renders default-prone vehicle fields or savings/carbon claims', () => {
    for (const f of dashboardFiles) {
      expectAbsent(f, [
        'currentSocPercent',
        'preferredConnector',
        'baseConsumptionKwhKm',
        'odometerKm',
        'usableCapacityKwh',
        'costIncurred',
        'iceCostBaseline',
        'netFinancialSavings',
        'co2SavedKg',
        /carbon|CO₂ saved|savings/i,
      ]);
    }
  });

  it('uses explicit empty states, the stored-trip hook and real endpoints only', () => {
    const text = code(dash);
    expect(text).toContain('useLastPlannedTrip()');
    expect(text).toContain("apiClient<VehicleDto[]>('/vehicles')");
    expect(text).toContain("apiClient<TripDto[]>('/trips')");
    expect(code('components/dashboard/RecentTrips.tsx')).toContain('DASHBOARD_NO_TRIPS');
    expect(code('components/dashboard/VehicleCard.tsx')).toContain('DASHBOARD_NO_VEHICLE');
    expect(code('components/dashboard/JourneyCard.tsx')).toContain('DASHBOARD_NO_JOURNEY');
  });
});

describe('R0 E: no fabricated battery health or telemetry', () => {
  it('has no fallback vehicles or SOH dataset, coach claims or simulator on the battery page', () => {
    expectAbsent('app/(dashboard)/battery/page.tsx', [
      'FALLBACK_',
      '96.4',
      '248000',
      'Nexon',
      '40.5',
      'demo-driver',
      'AiBatteryCoach',
      'DcfcSimulator',
      'Real-time electrochemical',
      'Export Health Audit',
      'Seamless Fallback',
    ]);
    const page = code('app/(dashboard)/battery/page.tsx');
    expect(page).toContain('deriveBatteryHealthState(');
    expect(page).toContain("view.kind === 'ESTIMATED'");
  });

  it('draws no invented history, projection or comparative claims', () => {
    expectAbsent('components/battery/SohDegradationChart.tsx', [
      'Factory New',
      'Year 0.5',
      'Year 8',
      'projectedSoh',
      '+15.4%',
      '85.4%',
      'fleet average',
      'AI Forward Projection',
    ]);
    expectAbsent('components/battery/SohCircularGauge.tsx', ['Anode SEI', 'Deterministic Chemistry', 'stress detected', 'Pristine Health']);
  });
});

describe('R0 F: Live Trip cannot expose fabricated telemetry', () => {
  const live = 'app/trips/[id]/live/page.tsx';

  it('has no simulator, assumed SOC, pack, range, power draw, progress, ETA or default position', () => {
    expectAbsent(live, [
      'SIMULATOR',
      'simSpeedMultiplier',
      'setCurrentCoordIndex',
      'progressPercent',
      // The old simulator's own 'COMPLETE' phase (the lifecycle status COMPLETED is real server state, DEC-068).
      /'COMPLETE'/,
      'useState(85)',
      '?? 85',
      'setSocPercent',
      'socPercent',
      '40.5',
      '0.145',
      'powerDraw',
      'isRegenActive',
      'estimatedRangeKm',
      'TelemetryGauge',
      '19.0657',
      '72.8688',
      "'demo-trip'",
      '1-Click Reroute',
      'Simulated fast charge',
      'dynamicEta',
      'Est. Arrival',
      'ESG',
      'Real-Time Device GPS Stream Active',
      'calculateDistanceKm',
      'soundCues',
    ]);
  });

  it('states that telemetry is not connected and uses only device-reported speed', () => {
    const text = code(live);
    expect(text).toContain('LIVE_TELEMETRY_NOT_CONNECTED');
    expect(text).toContain('speedFromDevice(pos.coords.speed)');
    // DEC-068: no turn-by-turn panel at all; the page states that guidance is unavailable.
    expect(text).toContain('TURN_BY_TURN_UNAVAILABLE');
    expect(text).not.toMatch(/currentManeuver=\{(?!null)/);
  });

  it('uses the owned trip record for post-trip measurements and shows no fabricated certificate', () => {
    expect(code(live)).toMatch(/trip\.status === 'COMPLETED' && \(\s*<ButtonLink href=\{`\/trips\/\$\{encodeURIComponent\(trip\.id\)\}\/summary`\}/);
    const summary = code('app/trips/[id]/summary/page.tsx');
    expect(summary).toContain('apiClient<TripDto>(`/trips/${encodeURIComponent(id)}`, { signal })');
    expect(summary).toContain('tripHistoryRow(detail.data)');
    expectAbsent('app/trips/[id]/summary/page.tsx', [
      /certificate/i,
      /JOURNEY COMPLETED/i,
      'SAFAR-ESG',
      '0.145',
      'Grove Guardian',
      'Math.random',
    ]);
  });
});

describe('R0 G: unsupported landing and marketing claims are removed', () => {
  const files = [
    'app/page.tsx',
    // Frontend rebuild slice 2: the landing page was redesigned; the same rules apply to its new components.
    'components/landing/LandingHeader.tsx',
    'components/landing/LandingHero.tsx',
    'components/landing/JourneyStarter.tsx',
    'components/landing/RouteIllustration.tsx',
    'components/landing/LandingSections.tsx',
    'components/landing/LandingFooter.tsx',
  ];

  it('has no invented statistics, guarantees, SLAs, testimonial, pricing, hotline, live claims or demo entry', () => {
    for (const f of files) {
      expectAbsent(f, [
        '14,200',
        '12,000',
        '12,480',
        '500K',
        '99.8%',
        /\bSLA\b/,
        /guarantee/i,
        'Rohan Mehta',
        'Verified Driver',
        '₹499',
        '₹3,999',
        '₹1,240',
        /tel:1800|1800-SAFAR/,
        'Demo Explorer',
        'loginAsDemoTraveler',
        '/trips/demo',
        'Slot Locked',
        'Bay Lock',
        'Booster Van',
        'Bays Online',
        '42% • 2 Fast Stops',
        '+18% Downhill Regen',
        '587 km',
        'Zero Range Anxiety',
        'Thermal Runaway',
        'Weather-AI',
        '(Locked)',
        '* 400',
        'Most Popular',
        'Certified Audit',
      ]);
    }
  });

  it('shows no invented charger count or unsupported weather capability on the sign-in page', () => {
    // The sign-in page's labelled demo-account card is demo/auth behaviour, handled in the R1 auth review.
    expectAbsent('app/(auth)/login/page.tsx', ['14,200', 'Weather-AI', 'Dynamic Swap', /guarantee/i, /\bSLA\b/]);
  });

  it('does not prefill the travel console with a vehicle, battery level, route or location', () => {
    const text = code('components/landing/JourneyStarter.tsx');
    expect(text).not.toMatch(/useState\('(Mumbai|Goa|Tata|Pune|18\.5204)/);
    expect(text).not.toMatch(/useState\(85\)/);
    expect(text).not.toContain('estimatedRangeKm');
  });
});
