import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { CAMPAIGN_SETTINGS_DOC_ID, type TerritoryUnit } from '../types/campaign';

export const SEED_TERRITORIES: Omit<TerritoryUnit, 'createdBy' | 'createdAt' | 'updatedAt'>[] = [
  // Regions (Sierra Leone)
  {
    id: 'reg_western_area',
    campaignId: 'ak28',
    level: 'region',
    name: 'Western Area',
    code: 'WA-01',
    lat: 8.4657,
    lng: -13.2317,
    targetVolunteers: 1400,
  },
  {
    id: 'reg_northern',
    campaignId: 'ak28',
    level: 'region',
    name: 'Northern Province',
    code: 'NP-02',
    lat: 8.8861,
    lng: -12.0442,
    targetVolunteers: 1100,
  },
  {
    id: 'reg_southern',
    campaignId: 'ak28',
    level: 'region',
    name: 'Southern Province',
    code: 'SP-03',
    lat: 7.9647,
    lng: -11.7383,
    targetVolunteers: 950,
  },
  {
    id: 'reg_eastern',
    campaignId: 'ak28',
    level: 'region',
    name: 'Eastern Province',
    code: 'EP-04',
    lat: 7.8767,
    lng: -11.1875,
    targetVolunteers: 900,
  },
  // Districts
  {
    id: 'dist_western_urban',
    campaignId: 'ak28',
    level: 'district',
    name: 'Western Area Urban (Freetown)',
    code: 'WAU-01',
    parentId: 'reg_western_area',
    regionId: 'reg_western_area',
    lat: 8.484,
    lng: -13.2344,
    targetVolunteers: 850,
  },
  {
    id: 'dist_western_rural',
    campaignId: 'ak28',
    level: 'district',
    name: 'Western Area Rural (Waterloo)',
    code: 'WAR-02',
    parentId: 'reg_western_area',
    regionId: 'reg_western_area',
    lat: 8.3389,
    lng: -13.0709,
    targetVolunteers: 550,
  },
  {
    id: 'dist_bombali',
    campaignId: 'ak28',
    level: 'district',
    name: 'Bombali District',
    code: 'BOM-01',
    parentId: 'reg_northern',
    regionId: 'reg_northern',
    lat: 8.8861,
    lng: -12.0442,
    targetVolunteers: 650,
  },
  {
    id: 'dist_bo',
    campaignId: 'ak28',
    level: 'district',
    name: 'Bo District',
    code: 'BO-01',
    parentId: 'reg_southern',
    regionId: 'reg_southern',
    lat: 7.9647,
    lng: -11.7383,
    targetVolunteers: 600,
  },
  // Constituents
  {
    id: 'con_freetown_central',
    campaignId: 'ak28',
    level: 'constituent',
    name: 'Constituency 124 (Freetown Central)',
    code: 'C124',
    parentId: 'dist_western_urban',
    regionId: 'reg_western_area',
    districtId: 'dist_western_urban',
    lat: 8.4871,
    lng: -13.2356,
    targetVolunteers: 340,
  },
  {
    id: 'con_aberdeen_lumley',
    campaignId: 'ak28',
    level: 'constituent',
    name: 'Constituency 130 (Lumley / Aberdeen)',
    code: 'C130',
    parentId: 'dist_western_urban',
    regionId: 'reg_western_area',
    districtId: 'dist_western_urban',
    lat: 8.4368,
    lng: -13.2794,
    targetVolunteers: 280,
  },
  {
    id: 'con_waterloo_central',
    campaignId: 'ak28',
    level: 'constituent',
    name: 'Constituency 110 (Waterloo)',
    code: 'C110',
    parentId: 'dist_western_rural',
    regionId: 'reg_western_area',
    districtId: 'dist_western_rural',
    lat: 8.3389,
    lng: -13.0709,
    targetVolunteers: 260,
  },
  {
    id: 'con_makeni_city',
    campaignId: 'ak28',
    level: 'constituent',
    name: 'Constituency 034 (Makeni City)',
    code: 'C034',
    parentId: 'dist_bombali',
    regionId: 'reg_northern',
    districtId: 'dist_bombali',
    lat: 8.8861,
    lng: -12.0442,
    targetVolunteers: 320,
  },
  {
    id: 'con_bo_town',
    campaignId: 'ak28',
    level: 'constituent',
    name: 'Constituency 082 (Bo Town Central)',
    code: 'C082',
    parentId: 'dist_bo',
    regionId: 'reg_southern',
    districtId: 'dist_bo',
    lat: 7.9647,
    lng: -11.7383,
    targetVolunteers: 300,
  },
  // Wards (stored under internal level 'section' for schema compatibility)
  {
    id: 'sec_tower_hill',
    campaignId: 'ak28',
    level: 'section',
    name: 'Tower Hill / Kingtom Ward',
    code: 'THK-01',
    parentId: 'con_freetown_central',
    regionId: 'reg_western_area',
    districtId: 'dist_western_urban',
    constituentId: 'con_freetown_central',
    lat: 8.4852,
    lng: -13.237,
    targetVolunteers: 160,
  },
  {
    id: 'sec_lumley_beach',
    campaignId: 'ak28',
    level: 'section',
    name: 'Lumley Roundabout Ward',
    code: 'LRS-01',
    parentId: 'con_aberdeen_lumley',
    regionId: 'reg_western_area',
    districtId: 'dist_western_urban',
    constituentId: 'con_aberdeen_lumley',
    lat: 8.4368,
    lng: -13.2794,
    targetVolunteers: 140,
  },
  {
    id: 'sec_waterloo_market',
    campaignId: 'ak28',
    level: 'section',
    name: 'Waterloo Junction Ward',
    code: 'WJS-01',
    parentId: 'con_waterloo_central',
    regionId: 'reg_western_area',
    districtId: 'dist_western_rural',
    constituentId: 'con_waterloo_central',
    lat: 8.3389,
    lng: -13.0709,
    targetVolunteers: 120,
  },
  {
    id: 'sec_makeni_central',
    campaignId: 'ak28',
    level: 'section',
    name: 'Makeni Clock Tower Ward',
    code: 'MCT-01',
    parentId: 'con_makeni_city',
    regionId: 'reg_northern',
    districtId: 'dist_bombali',
    constituentId: 'con_makeni_city',
    lat: 8.8861,
    lng: -12.0442,
    targetVolunteers: 150,
  },
  {
    id: 'sec_bo_coronation',
    campaignId: 'ak28',
    level: 'section',
    name: 'Bo Coronation Field Ward',
    code: 'BCF-01',
    parentId: 'con_bo_town',
    regionId: 'reg_southern',
    districtId: 'dist_bo',
    constituentId: 'con_bo_town',
    lat: 7.9647,
    lng: -11.7383,
    targetVolunteers: 140,
  },
  // Zones
  {
    id: 'zone_tower_hill_a',
    campaignId: 'ak28',
    level: 'zone',
    name: 'Zone A - Siaka Stevens Ward',
    code: 'ZN-A1',
    parentId: 'sec_tower_hill',
    regionId: 'reg_western_area',
    districtId: 'dist_western_urban',
    constituentId: 'con_freetown_central',
    sectionId: 'sec_tower_hill',
    lat: 8.4867,
    lng: -13.2349,
    targetVolunteers: 55,
  },
  {
    id: 'zone_lumley_b',
    campaignId: 'ak28',
    level: 'zone',
    name: 'Zone B - Wilkinson Road Corridor',
    code: 'ZN-B2',
    parentId: 'sec_lumley_beach',
    regionId: 'reg_western_area',
    districtId: 'dist_western_urban',
    constituentId: 'con_aberdeen_lumley',
    sectionId: 'sec_lumley_beach',
    lat: 8.4425,
    lng: -13.2712,
    targetVolunteers: 48,
  },
  {
    id: 'zone_makeni_c',
    campaignId: 'ak28',
    level: 'zone',
    name: 'Zone C - Rogbane Ward',
    code: 'ZN-C1',
    parentId: 'sec_makeni_central',
    regionId: 'reg_northern',
    districtId: 'dist_bombali',
    constituentId: 'con_makeni_city',
    sectionId: 'sec_makeni_central',
    lat: 8.8878,
    lng: -12.0431,
    targetVolunteers: 50,
  },
  {
    id: 'zone_bo_d',
    campaignId: 'ak28',
    level: 'zone',
    name: 'Zone D - Sewa Road Precinct',
    code: 'ZN-D1',
    parentId: 'sec_bo_coronation',
    regionId: 'reg_southern',
    districtId: 'dist_bo',
    constituentId: 'con_bo_town',
    sectionId: 'sec_bo_coronation',
    lat: 7.9635,
    lng: -11.7368,
    targetVolunteers: 45,
  },
];

export async function seedTerritoriesOnly(adminUid: string): Promise<void> {
  const batch = writeBatch(db);
  for (const t of SEED_TERRITORIES) {
    batch.set(doc(db, 'territories', t.id), {
      ...t,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_territories_batch');
  }
}

export async function seedInitialCampaignData(adminUid: string, adminName: string): Promise<void> {
  const batch = writeBatch(db);

  // 1. Default Campaign Settings (Sierra Leone / SLL)
  batch.set(doc(db, 'settings', CAMPAIGN_SETTINGS_DOC_ID), {
    campaignName: 'AK 28 MOVEMENT',
    flagBearerName: 'Hon. Alusine Kamara',
    slogan: 'Grassroots Victory Across Every Sierra Leone Zone',
    fundraisingGoal: 500000000,
    defaultCurrency: 'SLL',
    autoExportLogThreshold: 10,
    requireBiometricForSensitive: true,
    requireBiometricUnlock: false,
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });

  // 2. 5-Level Sierra Leone Territory Hierarchy
  for (const t of SEED_TERRITORIES) {
    batch.set(doc(db, 'territories', t.id), {
      ...t,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 3. Initial Sierra Leone Delegates + Split PII Contacts
  const delegates = [
    {
      id: 'del_mohamed_koroma',
      fullName: 'Mohamed S. Koroma',
      position: 'Western Area Field Coordinator',
      sex: 'Male' as const,
      pictureUrl: '/src/assets/images/delegate_portrait_1_1795948656857.jpg',
      regionId: 'reg_western_area',
      districtId: 'dist_western_urban',
      constituentId: 'con_freetown_central',
      sectionId: 'sec_tower_hill',
      zoneId: 'zone_tower_hill_a',
      territoryPath:
        'Western Area / Western Area Urban (Freetown) / Constituency 124 (Freetown Central) / Tower Hill / Kingtom Ward / Zone A - Siaka Stevens Ward',
      lat: 8.4867,
      lng: -13.2349,
      status: 'on_field' as const,
      telephone: '+232 76 418 291',
      address: '14 Siaka Stevens Street, Freetown',
    },
    {
      id: 'del_aminata_sesay',
      fullName: 'Aminata Bangura-Sesay',
      position: 'Northern Province Mobilization Lead',
      sex: 'Female' as const,
      pictureUrl: '/src/assets/images/delegate_portrait_2_1795948657063.jpg',
      regionId: 'reg_northern',
      districtId: 'dist_bombali',
      constituentId: 'con_makeni_city',
      sectionId: 'sec_makeni_central',
      zoneId: 'zone_makeni_c',
      territoryPath:
        'Northern Province / Bombali District / Constituency 034 (Makeni City) / Makeni Clock Tower Ward / Zone C - Rogbane Ward',
      lat: 8.8878,
      lng: -12.0431,
      status: 'on_field' as const,
      telephone: '+232 78 882 441',
      address: '22 Mabanta Road, Makeni',
    },
    {
      id: 'del_mariama_conteh',
      fullName: 'Mariama Conteh',
      position: 'Zone Volunteer Captain',
      sex: 'Female' as const,
      pictureUrl: '/src/assets/images/delegate_portrait_3_1795948658056.jpg',
      regionId: 'reg_western_area',
      districtId: 'dist_western_urban',
      constituentId: 'con_aberdeen_lumley',
      sectionId: 'sec_lumley_beach',
      zoneId: 'zone_lumley_b',
      territoryPath:
        'Western Area / Western Area Urban (Freetown) / Constituency 130 (Lumley / Aberdeen) / Lumley Roundabout Ward / Zone B - Wilkinson Road Corridor',
      lat: 8.4425,
      lng: -13.2712,
      status: 'active' as const,
      telephone: '+232 77 712 039',
      address: '88 Wilkinson Road, Freetown',
    },
  ];

  for (const d of delegates) {
    const { telephone, address, ...operational } = d;
    batch.set(doc(db, 'delegates', d.id), {
      ...operational,
      campaignId: 'ak28',
      ownerId: adminUid,
      viewerIds: [adminUid],
      lastCheckInAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'delegates', d.id, 'private', 'contact'), {
      delegateId: d.id,
      ownerId: adminUid,
      telephone,
      address,
      updatedAt: serverTimestamp(),
    });
  }

  // 4. Initial Donations in SLL
  const donations = [
    {
      id: 'don_seed_01',
      donorName: 'Alhaji Lamin Turay',
      donorCategory: 'Patron' as const,
      amount: 45000000,
      currency: 'SLL' as const,
      method: 'Bank Transfer' as const,
      receiptRef: 'AK28-SL-8801',
      regionId: 'reg_western_area',
      districtId: 'dist_western_urban',
      constituentId: 'con_freetown_central',
      sectionId: 'sec_tower_hill',
      zoneId: 'zone_tower_hill_a',
      territoryPath: 'Western Area / Western Area Urban (Freetown) / Constituency 124',
      status: 'verified' as const,
      notes: 'Logistics and polling agent mobilization grant.',
    },
    {
      id: 'don_seed_02',
      donorName: 'Makeni Traders Civic Union',
      donorCategory: 'Grassroots Group' as const,
      amount: 18500000,
      currency: 'SLL' as const,
      method: 'Mobile Money' as const,
      receiptRef: 'AK28-SL-8802',
      regionId: 'reg_northern',
      districtId: 'dist_bombali',
      constituentId: 'con_makeni_city',
      sectionId: 'sec_makeni_central',
      zoneId: 'zone_makeni_c',
      territoryPath: 'Northern Province / Bombali District / Constituency 034 (Makeni City)',
      status: 'verified' as const,
      notes: 'Community outreach townhall sponsorship (Orange/Afrimoney).',
    },
    {
      id: 'don_seed_03',
      donorName: 'Isatu Jalloh',
      donorCategory: 'Diaspora' as const,
      amount: 12000000,
      currency: 'SLL' as const,
      method: 'Card' as const,
      receiptRef: 'AK28-SL-8803',
      regionId: 'reg_southern',
      districtId: 'dist_bo',
      constituentId: 'con_bo_town',
      sectionId: 'sec_bo_coronation',
      zoneId: 'zone_bo_d',
      territoryPath: 'Southern Province / Bo District / Constituency 082 (Bo Town Central)',
      status: 'pending' as const,
      notes: 'Awaiting settlement confirmation.',
    },
  ];

  for (const don of donations) {
    batch.set(doc(db, 'donations', don.id), {
      ...don,
      campaignId: 'ak28',
      recordedByUid: adminUid,
      recordedByName: adminName,
      viewerIds: [adminUid],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 5. Initial GPS Check-Ins (Sierra Leone)
  batch.set(doc(db, 'gpsCheckins', 'chk_seed_01'), {
    id: 'chk_seed_01',
    delegateId: 'del_mohamed_koroma',
    delegateName: 'Mohamed S. Koroma',
    territoryPath:
      'Western Area / Western Area Urban (Freetown) / Constituency 124 (Freetown Central) / Tower Hill / Kingtom Ward / Zone A - Siaka Stevens Ward',
    lat: 8.4867,
    lng: -13.2349,
    accuracyMeters: 12,
    activityNote: 'Completed door-to-door canvassing briefing across Freetown Central.',
    ownerId: adminUid,
    viewerIds: [adminUid],
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'gpsCheckins', 'chk_seed_02'), {
    id: 'chk_seed_02',
    delegateId: 'del_aminata_sesay',
    delegateName: 'Aminata Bangura-Sesay',
    territoryPath:
      'Northern Province / Bombali District / Constituency 034 (Makeni City) / Makeni Clock Tower Ward / Zone C - Rogbane Ward',
    lat: 8.8878,
    lng: -12.0431,
    accuracyMeters: 15,
    activityNote: 'Makeni market association delegate verification & voter outreach.',
    ownerId: adminUid,
    viewerIds: [adminUid],
    createdAt: serverTimestamp(),
  });

  // 6. Seed Audit Log
  batch.set(doc(db, 'auditLogs', 'log_seed_01'), {
    id: 'log_seed_01',
    actorUid: adminUid,
    actorName: adminName,
    actorRole: 'super_admin',
    action: 'CAMPAIGN_INITIALIZED',
    category: 'settings',
    summary: 'Initialized Sierra Leone AK 28 Movement 5-tier territorial hierarchy, delegates, and SLL donation ledger.',
    viewerIds: [adminUid],
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_campaign_batch');
  }
}
