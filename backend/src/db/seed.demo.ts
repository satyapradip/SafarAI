/**
 * DEMO / TEST ONLY - NOT REAL DATA.
 *
 * Every station, user, vehicle, log and credential created here is fabricated for local
 * development. It must never run against a production database and is NOT part of any
 * automatic setup path (see `pnpm seed:demo`). Station rows are tagged with
 * sourceName 'DEMO_FIXTURE_NOT_REAL_DATA' and carry no availability observations.
 */
import argon2 from 'argon2';
import { prisma } from './prisma.js';

async function seed() {
  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error(
      'Refusing to run DEMO seed: it inserts fabricated data and known passwords. ' +
        'Set ALLOW_DEMO_SEED=true on a NON-production database to proceed.'
    );
  }
  console.log('🌱 Starting SafarAI Deterministic Database Seeding...');

  const passwordHash = await argon2.hash('Password123!', {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  // 1. Create Demo Fleet
  const fleet = await prisma.fleet.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'GreenTransit Logistics Fleet',
      contactEmail: 'ops@greentransit.io',
    },
  });

  // 2. Create Demo Users (Traveler + Operational Roles)
  await prisma.user.upsert({
    where: { email: 'traveler@safarai.io' },
    update: { passwordHash },
    create: {
      name: 'Aarav Mehta (Explorer)',
      email: 'traveler@safarai.io',
      passwordHash,
      role: 'TRAVELER' as any,
      phoneNumber: '+91 98200 12345',
    },
  });

  const driver = await prisma.user.upsert({
    where: { email: 'driver@safarai.io' },
    update: { passwordHash },
    create: {
      name: 'Rohan Sharma (Driver)',
      email: 'driver@safarai.io',
      passwordHash,
      role: 'DRIVER',
      phoneNumber: '+91 98765 43210',
    },
  });

  await prisma.user.upsert({
    where: { email: 'fleet@safarai.io' },
    update: { passwordHash, fleetId: fleet.id },
    create: {
      name: 'Anita Verma (Fleet Manager)',
      email: 'fleet@safarai.io',
      passwordHash,
      role: 'FLEET_MANAGER',
      fleetId: fleet.id,
      phoneNumber: '+91 98765 43211',
    },
  });

  const stationAdmin = await prisma.user.upsert({
    where: { email: 'admin@safarai.io' },
    update: { passwordHash },
    create: {
      name: 'Karan Patel (Station Admin)',
      email: 'admin@safarai.io',
      passwordHash,
      role: 'STATION_ADMIN',
      phoneNumber: '+91 98765 43212',
    },
  });

  await prisma.user.upsert({
    where: { email: 'support@safarai.io' },
    update: { passwordHash },
    create: {
      name: 'Priya Iyer (Support Desk)',
      email: 'support@safarai.io',
      passwordHash,
      role: 'SUPPORT_STAFF',
      phoneNumber: '+91 98765 43213',
    },
  });

  console.log('✅ Demo accounts created for all 4 roles:');
  console.log('   - Driver: driver@safarai.io / Password123!');
  console.log('   - Fleet Manager: fleet@safarai.io / Password123!');
  console.log('   - Station Admin: admin@safarai.io / Password123!');
  console.log('   - Support Staff: support@safarai.io / Password123!');

  // 3. Create Demo Vehicles
  const vehicle1 = await prisma.vehicle.upsert({
    where: { id: '11111111-1111-1111-1111-111111111111' },
    update: {},
    create: {
      id: '11111111-1111-1111-1111-111111111111',
      userId: driver.id,
      make: 'Tata Motors',
      model: 'Nexon EV Max',
      year: 2024,
      batteryCapacityKwh: 40.5,
      usableCapacityKwh: 38.0,
      currentSocPercent: 78.0,
      preferredConnector: 'CCS2',
      baseConsumptionKwhKm: 0.145,
      odometerKm: 14200.0,
    },
  });

  await prisma.vehicle.upsert({
    where: { id: '22222222-2222-2222-2222-222222222222' },
    update: {},
    create: {
      id: '22222222-2222-2222-2222-222222222222',
      userId: driver.id,
      fleetId: fleet.id,
      make: 'Hyundai',
      model: 'Ioniq 5 Long Range',
      year: 2023,
      batteryCapacityKwh: 72.6,
      usableCapacityKwh: 70.0,
      currentSocPercent: 88.0,
      preferredConnector: 'CCS2',
      baseConsumptionKwhKm: 0.160,
      odometerKm: 28500.0,
    },
  });

  const vehicle3 = await prisma.vehicle.upsert({
    where: { id: '33333333-3333-3333-3333-333333333333' },
    update: {},
    create: {
      id: '33333333-3333-3333-3333-333333333333',
      userId: driver.id,
      fleetId: fleet.id,
      make: 'Mahindra',
      model: 'XUV400 EL',
      year: 2024,
      batteryCapacityKwh: 39.4,
      usableCapacityKwh: 37.0,
      currentSocPercent: 45.0,
      preferredConnector: 'CCS2',
      baseConsumptionKwhKm: 0.152,
      odometerKm: 9800.0,
    },
  });

  // 4. Create Demo Charging Stations
  const stationsData = [
    {
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      adminUserId: stationAdmin.id,
      name: 'Tata Power EZ Charge - Bandra Kurla Complex',
      networkName: 'Tata Power EZ',
      address: 'G Block, BKC, Bandra East, Mumbai, Maharashtra 400051',
      latitude: 19.0657,
      longitude: 72.8688,
      connectorTypes: ['CCS2', 'TYPE2'] as const,
      maxPowerKw: 60.0,
      tariffPerKwh: 18.5,
      totalSlots: 6,
      availableSlots: 4,
      status: 'ACTIVE' as const,
    },
    {
      id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      adminUserId: stationAdmin.id,
      name: 'Jio-bp pulse EV Charging Hub - Vashi Expressway',
      networkName: 'Jio-bp pulse',
      address: 'Sion-Panvel Highway, Sector 17, Vashi, Navi Mumbai 400703',
      latitude: 19.0771,
      longitude: 72.9986,
      connectorTypes: ['CCS2', 'CHADEMO', 'TYPE2'] as const,
      maxPowerKw: 120.0,
      tariffPerKwh: 21.0,
      totalSlots: 8,
      availableSlots: 6,
      status: 'ACTIVE' as const,
    },
    {
      id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
      adminUserId: stationAdmin.id,
      name: 'Statiq Supercharger - Khalapur Food Plaza',
      networkName: 'Statiq',
      address: 'Mumbai-Pune Expressway, Khalapur Toll Plaza, MH 410203',
      latitude: 18.8415,
      longitude: 73.2872,
      connectorTypes: ['CCS2'] as const,
      maxPowerKw: 150.0,
      tariffPerKwh: 22.5,
      totalSlots: 10,
      availableSlots: 7,
      status: 'ACTIVE' as const,
    },
    {
      id: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
      adminUserId: stationAdmin.id,
      name: 'Zeon Fast Charging - Lonavala Hill Resort',
      networkName: 'Zeon Charging',
      address: 'Old Mumbai-Pune Highway, Valvan, Lonavala 410401',
      latitude: 18.7557,
      longitude: 73.4182,
      connectorTypes: ['CCS2', 'TYPE2'] as const,
      maxPowerKw: 60.0,
      tariffPerKwh: 19.0,
      totalSlots: 4,
      availableSlots: 2,
      status: 'ACTIVE' as const,
    },
    {
      id: 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
      adminUserId: stationAdmin.id,
      name: 'ChargeZone High-Speed Hub - Hinjewadi Phase 1',
      networkName: 'ChargeZone',
      address: 'Hinjewadi Rajiv Gandhi Infotech Park, Pune, Maharashtra 411057',
      latitude: 18.5913,
      longitude: 73.7389,
      connectorTypes: ['CCS2', 'TYPE2'] as const,
      maxPowerKw: 120.0,
      tariffPerKwh: 20.0,
      totalSlots: 8,
      availableSlots: 5,
      status: 'ACTIVE' as const,
    },
  ];

  for (const st of stationsData) {
    await prisma.chargingStation.upsert({
      where: { id: st.id },
      update: {},
      create: {
        id: st.id,
        adminUserId: st.adminUserId,
        name: st.name,
        networkName: st.networkName,
        address: st.address,
        latitude: st.latitude,
        longitude: st.longitude,
        maxPowerKw: st.maxPowerKw,
        status: st.status,
        sourceType: 'USER_REPORTED',
        sourceName: 'DEMO_FIXTURE_NOT_REAL_DATA',
        // Connectors only: no tariff, no slot counts, no availability are invented.
        connectors: {
          create: st.connectorTypes.map((connectorType) => ({
            connectorType,
            powerKw: st.maxPowerKw,
            sourceType: 'USER_REPORTED' as const,
            sourceName: 'DEMO_FIXTURE_NOT_REAL_DATA',
          })),
        },
      },
    });
  }

  // 5. Create Battery Health Logs
  await prisma.batteryHealthLog.createMany({
    data: [
      {
        vehicleId: vehicle1.id,
        sohPercent: 98.5,
        fastChargeCount: 12,
        totalChargeCycles: 85,
        avgTemperatureC: 28.5,
        highTempExposureHrs: 45.0,
        recordedAt: new Date(Date.now() - 90 * 86400 * 1000),
      },
      {
        vehicleId: vehicle1.id,
        sohPercent: 97.2,
        fastChargeCount: 28,
        totalChargeCycles: 145,
        avgTemperatureC: 29.8,
        highTempExposureHrs: 90.0,
        recordedAt: new Date(Date.now() - 30 * 86400 * 1000),
      },
      {
        vehicleId: vehicle1.id,
        sohPercent: 96.4,
        fastChargeCount: 42,
        totalChargeCycles: 210,
        avgTemperatureC: 31.0,
        highTempExposureHrs: 130.0,
        recordedAt: new Date(),
      },
    ],
  });

  // 6. Create Demo Completed Trips
  await prisma.trip.createMany({
    data: [
      {
        userId: driver.id,
        vehicleId: vehicle1.id,
        status: 'COMPLETED', // legacy completed-trip log (DEC-045)
        startLocationName: 'Bandra Kurla Complex, Mumbai',
        endLocationName: 'Hinjewadi Tech Park, Pune',
        startLatitude: 19.0657,
        startLongitude: 72.8688,
        endLatitude: 18.5913,
        endLongitude: 73.7389,
        distanceKm: 148.5,
        durationMinutes: 165,
        energyUsedKwh: 23.4,
        avgSpeedKmh: 54.0,
        costIncurred: 432.9,
        iceCostBaseline: 1410.75, // Assuming ~15 km/l @ ₹105/L petrol
        co2SavedKg: 21.5,
        createdAt: new Date(Date.now() - 2 * 86400 * 1000),
      },
      {
        userId: driver.id,
        vehicleId: vehicle1.id,
        status: 'COMPLETED', // legacy completed-trip log (DEC-045)
        startLocationName: 'Powai Lake, Mumbai',
        endLocationName: 'Navi Mumbai Palm Beach Rd',
        startLatitude: 19.129,
        startLongitude: 72.909,
        endLatitude: 19.033,
        endLongitude: 73.029,
        distanceKm: 28.0,
        durationMinutes: 45,
        energyUsedKwh: 3.9,
        avgSpeedKmh: 37.3,
        costIncurred: 72.15,
        iceCostBaseline: 266.0,
        co2SavedKg: 4.1,
        createdAt: new Date(Date.now() - 5 * 86400 * 1000),
      },
    ],
  });

  // 7. Create Demo Reviews & Fault Reports
  await prisma.stationReview.create({
    data: {
      stationId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      userId: driver.id,
      rating: 5,
      comment: 'Super fast 60kW charging! Clean lounge and active security guards.',
      faultReported: false,
    },
  });

  // 8. Create Demo SOS Incident Ticket
  await prisma.sosRequest.create({
    data: {
      userId: driver.id,
      vehicleId: vehicle3.id,
      latitude: 18.8415,
      longitude: 73.2872,
      locationAddress: 'Near Khalapur Food Plaza, Mumbai-Pune Expressway (KM 38)',
      issueType: 'BATTERY_DEPLETED',
      notes: 'SOC dropped to 2% unexpectedly during steep ghat climb. Vehicle safely stopped on emergency shoulder.',
      status: 'OPEN',
    },
  });

  console.log('🎉 Seeding completed successfully!');
}

seed()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
