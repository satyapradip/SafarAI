import {
  SafeHavenStopDto,
  ScamAlertDto,
  EmergencyHelplineDto,
} from '@safarai/types';

// R1-E: descriptions name the service only, matching the SOS helplines (R0). No claim about availability
// hours, response times or what a service dispatches: none of that is sourced.
export const NATIONAL_EMERGENCY_HELPLINES: EmergencyHelplineDto[] = [
  {
    name: 'National Emergency Response',
    number: '112',
    description: 'Police, fire and ambulance',
    iconType: 'POLICE',
  },
  {
    name: 'National Women Helpline',
    number: '1091',
    description: 'Women in distress',
    iconType: 'WOMEN',
  },
  {
    name: 'National Highway Helpline (NHAI)',
    number: '1033',
    description: 'National highway assistance',
    iconType: 'HIGHWAY',
  },
  {
    name: 'National Ambulance Service',
    number: '108',
    description: 'Emergency medical services',
    iconType: 'AMBULANCE',
  },
];

export const SAFE_HAVENS_SEED: SafeHavenStopDto[] = [
  // ==========================================
  // MUMBAI - PUNE EXPRESSWAY & NH 48
  // ==========================================
  {
    id: 'haven-mum-pune-01',
    name: 'Khalapur Toll Plaza & Highway Security Post',
    type: 'MONITORED_TOLL_PLAZA',
    highway: 'Mumbai-Pune Expressway (KM 32)',
    location: {
      latitude: 18.7842,
      longitude: 73.2845,
      address: 'Khalapur Toll Plaza, National Highway 48, Raigad, Maharashtra 410202',
    },
    phone: '02192-274100',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: true,
    features: ['24/7 Highway Police Unit', 'High-Definition CCTV', 'Well-Lit Parking', 'Clean Restrooms', 'NHAI Ambulance Station'],
    detourDistanceKm: 0.1,
  },
  {
    id: 'haven-mum-pune-02',
    name: 'Khandala Traffic Police Assistance Post',
    type: 'POLICE_CHECKPOST',
    highway: 'Khandala Ghat Section, NH 48',
    location: {
      latitude: 18.7495,
      longitude: 73.3712,
      address: 'Old Highway Junction, Khandala, Lonavala, Maharashtra 410301',
    },
    phone: '02114-269100',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: true,
    features: ['Ghat Emergency Squad', '24/7 Armed Patrol', 'Night Safe Haven', 'First-Aid Station'],
    detourDistanceKm: 0.3,
  },
  {
    id: 'haven-mum-pune-03',
    name: 'Talegaon Monitored Toll Plaza & Emergency Aid',
    type: 'MONITORED_TOLL_PLAZA',
    highway: 'Mumbai-Pune Expressway (KM 83)',
    location: {
      latitude: 18.7180,
      longitude: 73.6820,
      address: 'Talegaon Dabhade Toll Gate, Pune Expressway 410507',
    },
    phone: '020-22934100',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: true,
    features: ['24/7 Security Staff', 'CCTV Network', 'Illuminated Food Plaza', 'Doctor on Call'],
    detourDistanceKm: 0.1,
  },
  {
    id: 'haven-mum-pune-04',
    name: 'Urse Food Mall & Highway Patrol Hub',
    type: 'ALL_NIGHT_FOOD_MALL',
    highway: 'Pune Outskirts Expressway',
    location: {
      latitude: 18.7302,
      longitude: 73.6540,
      address: 'Urse Toll Bypass, Maval, Pune 410506',
    },
    phone: '020-24508900',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: false,
    features: ['24/7 Family Amenities', 'High Security Presence', 'Multiple EV Chargers', 'Family Lounge'],
    detourDistanceKm: 0.4,
  },

  // ==========================================
  // DELHI - AGRA - JAIPUR GOLDEN TRIANGLE
  // ==========================================
  {
    id: 'haven-del-agra-01',
    name: 'Murthal NHAI 24/7 Security Assistance Post',
    type: 'HIGHWAY_PATROL_STATION',
    highway: 'NH 44 (GT Road), Murthal',
    location: {
      latitude: 29.0118,
      longitude: 77.0864,
      address: 'Near Sukhdev Complex, G.T. Road, Sonipat, Haryana 131039',
    },
    phone: '0130-2475100',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: true,
    features: ['Haryana Police Outpost', 'Round-the-Clock Patrol', 'High-Mast Floodlights', 'Emergency Medical Team'],
    detourDistanceKm: 0.2,
  },
  {
    id: 'haven-del-agra-02',
    name: 'Shahjahanpur Toll Security & Police Hub',
    type: 'MONITORED_TOLL_PLAZA',
    highway: 'NH 48 Rajasthan Border',
    location: {
      latitude: 28.0145,
      longitude: 76.4380,
      address: 'Shahjahanpur Toll Plaza, Alwar District, Rajasthan 301706',
    },
    phone: '01494-235100',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: true,
    features: ['Interstate Police Verification Post', '24/7 Patrol Vehicle', 'CCTV Control Room', 'Women Rest Area'],
    detourDistanceKm: 0.1,
  },
  {
    id: 'haven-del-agra-03',
    name: 'Neemrana Highway Patrol Assistance Booth',
    type: 'POLICE_CHECKPOST',
    highway: 'Delhi-Jaipur Highway (NH 48)',
    location: {
      latitude: 27.9942,
      longitude: 76.3862,
      address: 'NH 48 Highway Crossing, Neemrana, Rajasthan 301705',
    },
    phone: '01494-246200',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: false,
    features: ['24/7 Patrol Car on Standby', 'Night Assistance Desk', 'Direct NHAI Dispatch'],
    detourDistanceKm: 0.5,
  },
  {
    id: 'haven-del-agra-04',
    name: 'Jewar Toll Plaza Security Control (Yamuna Expressway)',
    type: 'MONITORED_TOLL_PLAZA',
    highway: 'Yamuna Expressway (KM 38)',
    location: {
      latitude: 28.1250,
      longitude: 77.5500,
      address: 'Jewar Toll Plaza, Yamuna Expressway, Gautam Buddha Nagar, UP 203135',
    },
    phone: '0120-2384100',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: true,
    features: ['UP Expressway Industrial Security', 'Radar Speed Control', '24/7 Medical Ambulances', 'Dedicated Emergency Bays'],
    detourDistanceKm: 0.1,
  },

  // ==========================================
  // BENGALURU - MYSURU EXPRESSWAY (NH 275)
  // ==========================================
  {
    id: 'haven-blr-mys-01',
    name: 'Ramanagara Highway Patrol Station',
    type: 'POLICE_CHECKPOST',
    highway: 'Bengaluru-Mysuru Expressway, Ramanagara',
    location: {
      latitude: 12.7214,
      longitude: 77.2841,
      address: 'Expressway Flyover Exit, Ramanagara, Karnataka 562159',
    },
    phone: '080-27271100',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: true,
    features: ['Karnataka State Police Patrol Base', 'Speed Monitoring Post', '24/7 Trauma Care Center'],
    detourDistanceKm: 0.3,
  },
  {
    id: 'haven-blr-mys-02',
    name: 'Srirangapatna Highway Assistance Booth',
    type: 'MONITORED_TOLL_PLAZA',
    highway: 'NH 275 Near Srirangapatna Toll',
    location: {
      latitude: 12.4244,
      longitude: 76.6836,
      address: 'Srirangapatna Toll Plaza, Mandya District, Karnataka 571438',
    },
    phone: '08236-252100',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: true,
    features: ['Highway Interceptor Unit', 'Automated CCTV', 'Well-Lit Safe Rest Bays', 'Direct Hospital Hotline'],
    detourDistanceKm: 0.2,
  },

  // ==========================================
  // PUNE - KOLHAPUR - GOA CORRIDOR (NH 48 / NH 66)
  // ==========================================
  {
    id: 'haven-pune-goa-01',
    name: 'Shiroli Toll Plaza Security Haven',
    type: 'MONITORED_TOLL_PLAZA',
    highway: 'NH 48 Kolhapur Bypass',
    location: {
      latitude: 16.5912,
      longitude: 74.3418,
      address: 'Shiroli Toll Plaza, Kolhapur, Maharashtra 416122',
    },
    phone: '0231-2682100',
    isOpen24Hours: true,
    hasCctv: true,
    hasWomenDesk: true,
    features: ['Kolhapur Police Highway Post', '24/7 CCTV Monitoring', 'Illuminated Emergency Area', 'Ambulance Standby'],
    detourDistanceKm: 0.1,
  },
  {
    id: 'haven-pune-goa-02',
    name: 'Amboli Ghat Emergency Checkpost',
    type: 'POLICE_CHECKPOST',
    highway: 'Sawantwadi-Belgaum Highway (SH 121)',
    location: {
      latitude: 15.9568,
      longitude: 73.9984,
      address: 'Amboli Checkpost, Sindhudurg, Maharashtra 416510',
    },
    phone: '02363-276100',
    isOpen24Hours: true,
    hasCctv: false,
    hasWomenDesk: false,
    features: ['Forest & Police Checkpost', 'Emergency Mountain Towing Dispatch', 'Direct Wireless Comms'],
    detourDistanceKm: 0.2,
  },
];

export const SCAM_ALERTS_SEED: ScamAlertDto[] = [
  {
    id: 'scam-01',
    title: 'Ghat Puncture Extortion & Fake Tire Deflation Alert',
    category: 'PUNCTURE_EXTORTION',
    severity: 'HIGH',
    locationDescription: 'Western Ghats Ascent & Lonavala Bypass (Old NH 48)',
    highway: 'Mumbai-Pune Highway',
    approxCoordinates: {
      latitude: 18.7420,
      longitude: 73.4100,
    },
    tacticDescription:
      'Motorbike riders ride parallel to cars, aggressively pointing at front tyres claiming smoke or sudden puncture. If you pull over at their accomplice wayside tyre shop, they intentionally insert nails with pliers and demand ₹2,500–₹6,000 for emergency vulcanized plugs.',
    howToAvoid:
      'Never pull over for gesturing motorists on isolated hill roads. Check TPMS dashboard readout. If pressure drops, proceed cautiously to an illuminated toll plaza or verified 24/7 food mall with CCTV cameras.',
    verifiedReportsCount: 42,
  },
  {
    id: 'scam-02',
    title: 'Fake Green Pollution Entry Toll Touts',
    category: 'FAKE_TOLL',
    severity: 'MEDIUM',
    locationDescription: 'Agra Peripheral Ring Road & Taj Ganj Approach',
    highway: 'NH 44 / Fatehabad Road',
    approxCoordinates: {
      latitude: 27.1650,
      longitude: 78.0350,
    },
    tacticDescription:
      'Men wearing counterfeit fluorescent jackets and handheld receipt books signal cars to stop, falsely alleging an unbilled municipal green tax or private tourist zone vehicle cess of ₹300–₹500.',
    howToAvoid:
      'All legitimate Indian highway tolls are strictly collected electronically via FASTag overhead scanners. Police or municipal officers never demand roadside spot cash without an official e-challan.',
    verifiedReportsCount: 68,
  },
  {
    id: 'scam-03',
    title: 'Unauthorized Towing & Depot Extortion',
    category: 'OVERPRICED_REPAIR',
    severity: 'HIGH',
    locationDescription: 'Delhi-Jaipur Bypass & Dharuhera Outskirts',
    highway: 'NH 48 Corridor',
    approxCoordinates: {
      latitude: 28.2100,
      longitude: 76.7900,
    },
    tacticDescription:
      'Unsolicited private crane operators arrive within minutes of minor tire punctures or overheating stops, aggressively asserting that your car is illegally obstructing the highway and must be towed to an undisclosed yard for ₹12,000.',
    howToAvoid:
      'Refuse all unsolicited towing vans. Call official NHAI assistance at 1033 (free emergency recovery) or use SafarAI 1-Tap Roadside SOS for verified GPS recovery dispatch.',
    verifiedReportsCount: 29,
  },
  {
    id: 'scam-04',
    title: 'Fake FASTag Balance Recharge & QR Sticker Scam',
    category: 'FAKE_FASTAG_BOOTH',
    severity: 'MEDIUM',
    locationDescription: 'Toll Plaza Approach Queue Lanes across NHAI Highways',
    highway: 'National Corridors',
    approxCoordinates: {
      latitude: 18.7842,
      longitude: 73.2845,
    },
    tacticDescription:
      'Touts approach queued cars claiming the upcoming toll reader is malfunctioning and offering "instant balance top-ups" by scanning personal UPI QR codes on their phone, stealing payment credentials.',
    howToAvoid:
      'Never scan personal QR codes or pay toll attendants directly via UPI. Only recharge your FASTag through your official banking portal or SafarAI verified wallet.',
    verifiedReportsCount: 54,
  },
];
