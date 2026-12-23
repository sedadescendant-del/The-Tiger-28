export const NATIONAL_DELEGATE_CAMPAIGN_ID = 'ak28';
export const NATIONAL_DELEGATE_COLLECTION = 'iemocMembers';

export const REGIONAL_EXECUTIVE_REGIONS = [
  'Eastern Region',
  'Southern Region',
  'North East Region',
  'North West Region',
  'Western Region',
];

export const DISTRICTS_BY_REGION: Record<string, string[]> = {
  'Eastern Region': ['Kailahun District', 'Kenema District', 'Kono District'],
  'Southern Region': ['Bo District', 'Bonthe District', 'Moyamba District', 'Pujehun District'],
  'North East Region': [
    'Bombali District',
    'Falaba District',
    'Koinadugu District',
    'Tonkolili District',
  ],
  'North West Region': ['Kambia District', 'Karene District', 'Port Loko District'],
  'Western Region': [
    'Western Rural District',
    'Western Urban District',
    'East Rural District',
    'Central District',
    'West Urban District',
    'East Urban District',
    'Western Central-West',
    'Western East-Urban',
  ],
};

export const PARLIAMENT_DISTRICTS = [
  'Kailahun District',
  'Kenema District',
  'Kono District',
  'Falaba District',
  'Koinadugu District',
  'Tonkolili District',
  'Bombali District',
  'Kambia District',
  'Karene District',
  'Port Loko District',
  'Bo District',
  'Bonthe District',
  'Moyamba District',
  'Pujehun District',
  'Western Rural District',
  'Western Urban District',
  'Western Central-West',
  'Western East-Urban',
];

export const COUNCILLOR_DISTRICTS = [
  'Kailahun District',
  'Kenema District',
  'Kono District',
  'Bo District',
  'Bonthe District',
  'Moyamba District',
  'Pujehun District',
  'Falaba District',
  'Koinadugu District',
  'Bombali District',
  'Tonkolili District',
  'Kambia District',
  'Karene District',
  'Port Loko District',
  'Western Area',
  'Western Rural District',
  'Western Urban District',
  'Western Central-West',
  'Western East-Urban',
];

export const DISTRICT_EXECUTIVE_DISTRICTS = [
  'Kailahun District',
  'Kenema District',
  'Kono District',
  'Bo District',
  'Bonthe District',
  'Moyamba District',
  'Pujehun District',
  'Tonkolili District',
  'Bombali District',
  'Koinadugu District',
  'Falaba District',
  'Port Loko District',
  'Kambia District',
  'Karene District',
  'Western Rural District',
  'East Rural District',
  'Central District',
  'West Urban District',
  'East Urban District',
  'Western Central-West',
  'Western East-Urban',
];

export const DIASPORA_COUNTRIES = [
  'North America Region',
  'United Kingdom and Ireland',
  'Canada',
  'France',
  'Turkey',
  'Holland',
  'Australia',
  'Liberia',
  'Gambia',
  'Guinea',
  'Ghana',
];

function makeConstituencyRange(start: number, end: number): string[] {
  const list: string[] = [];
  for (let i = start; i <= end; i += 1) {
    list.push(`Constituency ${String(i).padStart(3, '0')}`);
  }
  return list;
}

export const CONSTITUENCIES_BY_DISTRICT: Record<string, string[]> = {
  'Kailahun District': makeConstituencyRange(1, 10),
  'Kenema District': makeConstituencyRange(11, 21),
  'Kono District': makeConstituencyRange(22, 30),
  'Bombali District': makeConstituencyRange(31, 38),
  'Falaba District': makeConstituencyRange(39, 42),
  'Koinadugu District': makeConstituencyRange(43, 46),
  'Tonkolili District': makeConstituencyRange(47, 56),
  'Kambia District': makeConstituencyRange(57, 62),
  'Karene District': makeConstituencyRange(63, 67),
  'Port Loko District': makeConstituencyRange(68, 77),
  'Bo District': makeConstituencyRange(78, 88),
  'Bonthe District': makeConstituencyRange(89, 98),
  'Moyamba District': [],
  'Pujehun District': makeConstituencyRange(99, 104),
  'East Rural District': makeConstituencyRange(105, 108),
  'Western Rural District': makeConstituencyRange(109, 112),
  'East Urban District': makeConstituencyRange(113, 123),
  'Central District': makeConstituencyRange(124, 125),
  'Western Urban District': makeConstituencyRange(126, 132),
  'Western Central-West': [],
  'Western East-Urban': [],
};

export const CONSTITUENCY_DISTRICTS = Object.keys(CONSTITUENCIES_BY_DISTRICT);

export interface CommitteeEntryRecord {
  id: string;
  campaignId: string;
  section: string;
  region?: string;
  district?: string;
  constituent?: string;
  fullName: string;
  role: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface SectionSubConfig {
  key: string;
  label: string;
  sectionKey?: string;
  defaultRoleValue?: string;
  isDefaultFallback?: boolean;
  emptyMessage: string;
}

export interface SectionConfig {
  sectionKey: string;
  title: string;
  shortLabel: string;
  idPrefix: string;
  hasRegion?: boolean;
  regionAsInput?: boolean;
  regionLabel?: string;
  regionPlaceholder?: string;
  regionOptions?: string[];
  hasDistrict?: boolean;
  districtLabel?: string;
  districtOptions?: string[];
  districtsByRegion?: Record<string, string[]>;
  hasConstituent?: boolean;
  constituentLabel?: string;
  constituentPlaceholder?: string;
  constituentsByDistrict?: Record<string, string[]>;
  hideRole?: boolean;
  defaultRoleValue?: string;
  nameLabel: string;
  namePlaceholder: string;
  roleLabel: string;
  rolePlaceholder: string;
  tableNameHeader: string;
  tableRoleHeader: string;
  itemSingular: string;
  itemPlural: string;
  auditEntity: string;
  emptyMessage: string;
  loadingMessage: string;
  subSections?: SectionSubConfig[];
}

export const DELEGATE_SECTIONS: SectionConfig[] = [
  {
    sectionKey: 'IEMOC MEMBERS',
    title: 'NAMES OF IEMOC MEMBERS',
    shortLabel: 'IEMOC',
    idPrefix: 'iemoc',
    nameLabel: 'New Members',
    namePlaceholder: 'Enter member full name',
    roleLabel: 'Role',
    rolePlaceholder: 'Enter member role',
    tableNameHeader: 'Member Name',
    tableRoleHeader: 'Role',
    itemSingular: 'member',
    itemPlural: 'members',
    auditEntity: 'IEMOC Member',
    emptyMessage:
      'No IEMOC members added yet. Enter a name under New Members and their Role above to save.',
    loadingMessage: 'Loading IEMOC members...',
  },
  {
    sectionKey: 'NATIONAL OFFICERS',
    title: 'NATIONAL OFFICERS',
    shortLabel: 'Nat. Officers',
    idPrefix: 'nat_officer',
    nameLabel: 'New Member',
    namePlaceholder: 'Enter officer full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter officer position',
    tableNameHeader: 'Officer Name',
    tableRoleHeader: 'Position',
    itemSingular: 'officer',
    itemPlural: 'officers',
    auditEntity: 'National Officer',
    emptyMessage:
      'No National Officers added yet. Enter a name under New Member and their Position above to save.',
    loadingMessage: 'Loading National Officers...',
    subSections: [
      {
        key: 'present',
        label: 'Present',
        sectionKey: 'NATIONAL OFFICERS',
        emptyMessage:
          'No Present National Officers added yet. Enter a name under New Member and their Position above to save.',
      },
      {
        key: 'former',
        label: 'Former',
        sectionKey: 'NATIONAL OFFICERS - FORMER',
        emptyMessage:
          'No Former National Officers added yet. Enter a name under New Member and their Position above to save.',
      },
    ],
  },
  {
    sectionKey: 'FORMER LEADERS AND DEPUTY LEADERS',
    title:
      'FORMER LEADERS AND DEPUTY LEADERS, CHAIRMEN, DEPUTY CHAIRMEN, SECRETARIES GENERAL, MAYORS AND CHAIRMEN, DELEGATES',
    shortLabel: 'Former Leaders',
    idPrefix: 'former_leader',
    nameLabel: 'New Member',
    namePlaceholder: 'Enter member full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter member position',
    tableNameHeader: 'Member Name',
    tableRoleHeader: 'Position',
    itemSingular: 'member',
    itemPlural: 'members',
    auditEntity: 'Former Leader',
    emptyMessage:
      'No entries added yet. Enter a name under New Member and their Position above to save.',
    loadingMessage: 'Loading Former Leaders & Delegates...',
  },
  {
    sectionKey: 'REGIONAL EXECUTIVE DELEGATES',
    title: 'REGIONAL EXECUTIVE DELEGATES',
    shortLabel: 'Regional Exec',
    idPrefix: 'reg_exec',
    hasRegion: true,
    regionLabel: 'Region',
    regionOptions: REGIONAL_EXECUTIVE_REGIONS,
    nameLabel: 'New Member',
    namePlaceholder: 'Enter member full name',
    roleLabel: 'Title',
    rolePlaceholder: 'Enter member title',
    tableNameHeader: 'Member Name',
    tableRoleHeader: 'Title',
    itemSingular: 'delegate',
    itemPlural: 'delegates',
    auditEntity: 'Regional Executive',
    emptyMessage:
      'No Regional Executive Delegates added yet. Select a Region, then enter a New Member and Title above to save.',
    loadingMessage: 'Loading Regional Executive Delegates...',
  },
  {
    sectionKey: 'MEMBERS OF PARLIAMENT',
    title: 'MEMBERS OF PARLIAMENT',
    shortLabel: 'MPs',
    idPrefix: 'mp',
    hasDistrict: true,
    districtLabel: 'District',
    districtOptions: PARLIAMENT_DISTRICTS,
    hideRole: true,
    defaultRoleValue: 'Member of Parliament',
    nameLabel: 'New Member',
    namePlaceholder: 'Enter MP full name',
    roleLabel: 'Title',
    rolePlaceholder: '',
    tableNameHeader: 'Member Name',
    tableRoleHeader: 'Title',
    itemSingular: 'member',
    itemPlural: 'members',
    auditEntity: 'Member of Parliament',
    emptyMessage:
      'No Members of Parliament added yet. Select a District and enter a New Member above to save.',
    loadingMessage: 'Loading Members of Parliament...',
    subSections: [
      {
        key: 'present',
        label: 'Present',
        defaultRoleValue: 'Present',
        isDefaultFallback: true,
        emptyMessage:
          'No Present Members of Parliament added yet. Select a District and enter a New Member above to save.',
      },
      {
        key: 'former',
        label: 'FORMER/PREVIOUS',
        defaultRoleValue: 'Former',
        emptyMessage:
          'No Former/Previous Members of Parliament added yet. Select a District and enter a New Member above to save.',
      },
    ],
  },
  {
    sectionKey: 'COUNCILLOR',
    title: 'COUNCILLOR',
    shortLabel: 'Councillors',
    idPrefix: 'councillor',
    hasDistrict: true,
    districtLabel: 'District',
    districtOptions: COUNCILLOR_DISTRICTS,
    hideRole: true,
    defaultRoleValue: 'Councillor',
    nameLabel: 'Name/Title',
    namePlaceholder: 'Enter councillor name or title',
    roleLabel: 'Title',
    rolePlaceholder: '',
    tableNameHeader: 'Name/Title',
    tableRoleHeader: 'Title',
    itemSingular: 'councillor',
    itemPlural: 'councillors',
    auditEntity: 'Councillor',
    emptyMessage:
      'No Councillors added yet. Select a District and enter a Name/Title above to save.',
    loadingMessage: 'Loading Councillors...',
  },
  {
    sectionKey: 'DISTRICT EXECUTIVE DELEGATES',
    title: 'DISTRICT EXECUTIVE DELEGATES',
    shortLabel: 'District Exec',
    idPrefix: 'dist_exec',
    hasDistrict: true,
    districtLabel: 'District',
    districtOptions: DISTRICT_EXECUTIVE_DISTRICTS,
    nameLabel: 'Name',
    namePlaceholder: 'Enter delegate full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter position (e.g. Chairman, Secretary)',
    tableNameHeader: 'Name',
    tableRoleHeader: 'Position',
    itemSingular: 'delegate',
    itemPlural: 'delegates',
    auditEntity: 'District Executive',
    emptyMessage:
      'No District Executive Delegates added yet. Select a District, then enter a Name and Position above to save.',
    loadingMessage: 'Loading District Executive Delegates...',
  },
  {
    sectionKey: 'DIASPORA REGIONAL EXECUTIVE',
    title: 'DIASPORA REGIONAL EXECUTIVE DELEGATES',
    shortLabel: 'Diaspora Exec',
    idPrefix: 'diaspora_exec',
    hasRegion: true,
    regionAsInput: true,
    regionLabel: 'Country',
    regionPlaceholder: 'Select or type country / region',
    regionOptions: DIASPORA_COUNTRIES,
    nameLabel: 'Name',
    namePlaceholder: 'Enter delegate full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter position (e.g. Regional Vice, Chairman, Secretary)',
    tableNameHeader: 'Name',
    tableRoleHeader: 'Position',
    itemSingular: 'delegate',
    itemPlural: 'delegates',
    auditEntity: 'Diaspora Executive',
    emptyMessage:
      'No Diaspora Regional Executive Delegates added yet. Enter a Country, Name, and Position above to save.',
    loadingMessage: 'Loading Diaspora Regional Executive Delegates...',
  },
  {
    sectionKey: 'CONSTITUENT DELEGATES',
    title: 'CONSTITUENT DELEGATES',
    shortLabel: 'Constituents',
    idPrefix: 'constituent',
    hasDistrict: true,
    districtLabel: 'District',
    districtOptions: CONSTITUENCY_DISTRICTS,
    hasConstituent: true,
    constituentLabel: 'Constituent',
    constituentPlaceholder: 'Select or type constituent (e.g. Constituency 001)',
    constituentsByDistrict: CONSTITUENCIES_BY_DISTRICT,
    nameLabel: 'Name',
    namePlaceholder: 'Enter delegate full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter position (e.g. Chairman, Secretary)',
    tableNameHeader: 'Name',
    tableRoleHeader: 'Position',
    itemSingular: 'delegate',
    itemPlural: 'delegates',
    auditEntity: 'Constituent Delegate',
    emptyMessage:
      'No Constituent Delegates added yet. Select a District, enter a Constituent, Name, and Position above to save.',
    loadingMessage: 'Loading Constituent Delegates...',
  },
  {
    sectionKey: 'NATIONAL COUNCIL OF ELDERS',
    title: 'NATIONAL COUNCIL OF ELDERS',
    shortLabel: 'Elders Council',
    idPrefix: 'council_elders',
    hasRegion: true,
    regionLabel: 'Region',
    regionOptions: REGIONAL_EXECUTIVE_REGIONS,
    nameLabel: 'Name',
    namePlaceholder: 'Enter elder full name',
    roleLabel: 'Title',
    rolePlaceholder: 'Enter title (e.g. Rev., Hon., Elder)',
    tableNameHeader: 'Name',
    tableRoleHeader: 'Title',
    itemSingular: 'elder',
    itemPlural: 'elders',
    auditEntity: 'Council of Elders',
    emptyMessage:
      'No National Council of Elders members added yet. Select a Region, then enter a Name and Title above to save.',
    loadingMessage: 'Loading National Council of Elders...',
  },
  {
    sectionKey: 'PARTY ORGANISATIONS EXECUTIVE DELEGATES',
    title: 'PARTY ORGANISATIONS EXECUTIVE DELEGATES',
    shortLabel: 'Party Orgs',
    idPrefix: 'party_org',
    hasRegion: true,
    regionAsInput: true,
    regionLabel: 'Organisational Name',
    regionPlaceholder: 'Enter organisational name',
    nameLabel: 'New Member',
    namePlaceholder: 'Enter member full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter position (e.g. Chairman, Secretary)',
    tableNameHeader: 'New Member',
    tableRoleHeader: 'Position',
    itemSingular: 'delegate',
    itemPlural: 'delegates',
    auditEntity: 'Party Organisation Delegate',
    emptyMessage:
      'No Party Organisations Executive Delegates added yet. Enter an Organisational Name, New Member, and Position above to save.',
    loadingMessage: 'Loading Party Organisations Executive Delegates...',
  },
  {
    sectionKey: 'STUDENT MEMBERSHIP',
    title: 'STUDENT MEMBERSHIP',
    shortLabel: 'Students',
    idPrefix: 'student_member',
    nameLabel: 'New Member',
    namePlaceholder: 'Enter student full name',
    roleLabel: 'Institution',
    rolePlaceholder: 'Enter institution name',
    tableNameHeader: 'New Member',
    tableRoleHeader: 'Institution',
    itemSingular: 'member',
    itemPlural: 'members',
    auditEntity: 'Student Member',
    emptyMessage:
      'No Student Membership entries added yet. Enter a name under New Member and their Institution above to save.',
    loadingMessage: 'Loading Student Membership...',
  },
];

export interface NamedCount {
  name: string;
  count: number;
}

export interface NationalSectionSummary {
  sectionKey: string;
  title: string;
  shortLabel: string;
  count: number;
  subBreakdown?: { label: string; count: number }[];
  itemSingular: string;
  itemPlural: string;
}

export interface NationalDelegatesSummary {
  total: number;
  totalSections: number;
  sectionsWithData: number;
  sections: NationalSectionSummary[];
  byRegion: NamedCount[];
  byDistrict: NamedCount[];
  byCountry: NamedCount[];
  byOrganisation: NamedCount[];
  byInstitution: NamedCount[];
}

function normalizeAreaName(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function resolveCanonicalRegionFromDistrict(district?: string): string | undefined {
  if (!district) return undefined;
  const target = normalizeAreaName(district);
  if (target === 'western area') return 'Western Region';
  for (const [region, districts] of Object.entries(DISTRICTS_BY_REGION)) {
    if (districts.some((d) => normalizeAreaName(d) === target)) {
      return region;
    }
  }
  return undefined;
}

function toSortedNamedCounts(map: Map<string, number>): NamedCount[] {
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function getEntryDisplayCategory(entry: CommitteeEntryRecord): string {
  for (const sec of DELEGATE_SECTIONS) {
    if (sec.subSections && sec.subSections.length > 0) {
      const matchedByKey = sec.subSections.find(
        (sub) => sub.sectionKey && sub.sectionKey === entry.section
      );
      if (matchedByKey) {
        return `${sec.shortLabel} (${matchedByKey.label})`;
      }
      if (sec.sectionKey === entry.section) {
        const normalizedRole = entry.role.trim().toLowerCase();
        const matchedByRole = sec.subSections.find(
          (sub) => sub.defaultRoleValue && normalizedRole === sub.defaultRoleValue.toLowerCase()
        );
        if (matchedByRole) {
          return `${sec.shortLabel} (${matchedByRole.label})`;
        }
        const fallback = sec.subSections.find((sub) => sub.isDefaultFallback);
        if (fallback) {
          return `${sec.shortLabel} (${fallback.label})`;
        }
        return sec.shortLabel;
      }
    } else if (sec.sectionKey === entry.section) {
      return sec.shortLabel;
    }
  }
  return entry.section || 'Other';
}

export function summarizeNationalDelegates(
  entries: CommitteeEntryRecord[]
): NationalDelegatesSummary {
  const bySectionKey = new Map<string, CommitteeEntryRecord[]>();
  for (const entry of entries) {
    const list = bySectionKey.get(entry.section);
    if (list) {
      list.push(entry);
    } else {
      bySectionKey.set(entry.section, [entry]);
    }
  }

  const regionMap = new Map<string, number>();
  const districtMap = new Map<string, number>();
  const countryMap = new Map<string, number>();
  const orgMap = new Map<string, number>();
  const institutionMap = new Map<string, number>();

  for (const entry of entries) {
    if (entry.section === 'DIASPORA REGIONAL EXECUTIVE') {
      const country = entry.region?.trim();
      if (country) countryMap.set(country, (countryMap.get(country) ?? 0) + 1);
      continue;
    }
    if (entry.section === 'PARTY ORGANISATIONS EXECUTIVE DELEGATES') {
      const org = entry.region?.trim();
      if (org) orgMap.set(org, (orgMap.get(org) ?? 0) + 1);
      continue;
    }
    if (entry.section === 'STUDENT MEMBERSHIP') {
      const inst = entry.role.trim();
      if (inst) institutionMap.set(inst, (institutionMap.get(inst) ?? 0) + 1);
      continue;
    }

    const district = entry.district?.trim();
    if (district) {
      districtMap.set(district, (districtMap.get(district) ?? 0) + 1);
      const inferredRegion = resolveCanonicalRegionFromDistrict(district);
      if (inferredRegion) {
        regionMap.set(inferredRegion, (regionMap.get(inferredRegion) ?? 0) + 1);
      }
      continue;
    }

    const region = entry.region?.trim();
    if (region) {
      regionMap.set(region, (regionMap.get(region) ?? 0) + 1);
    }
  }

  const sections: NationalSectionSummary[] = DELEGATE_SECTIONS.map((sec) => {
    if (sec.subSections && sec.subSections.length > 0) {
      const keys = new Set<string>([sec.sectionKey]);
      for (const sub of sec.subSections) {
        if (sub.sectionKey) keys.add(sub.sectionKey);
      }
      const sectionItems: CommitteeEntryRecord[] = [];
      for (const k of keys) {
        const found = bySectionKey.get(k);
        if (found) sectionItems.push(...found);
      }

      const subBreakdown = sec.subSections.map((sub) => {
        if (sub.sectionKey) {
          return { label: sub.label, count: bySectionKey.get(sub.sectionKey)?.length ?? 0 };
        }
        const baseItems = bySectionKey.get(sec.sectionKey) ?? [];
        const targetRole = (sub.defaultRoleValue ?? '').toLowerCase();
        const count = baseItems.filter((entry) => {
          const normalizedRole = entry.role.trim().toLowerCase();
          if (targetRole && normalizedRole === targetRole) return true;
          if (sub.isDefaultFallback) {
            const matchesOther = sec.subSections?.some(
              (other) =>
                other.key !== sub.key &&
                other.defaultRoleValue &&
                normalizedRole === other.defaultRoleValue.toLowerCase()
            );
            return !matchesOther;
          }
          return false;
        }).length;
        return { label: sub.label, count };
      });

      return {
        sectionKey: sec.sectionKey,
        title: sec.title,
        shortLabel: sec.shortLabel,
        count: sectionItems.length,
        subBreakdown,
        itemSingular: sec.itemSingular,
        itemPlural: sec.itemPlural,
      };
    }

    const count = bySectionKey.get(sec.sectionKey)?.length ?? 0;
    return {
      sectionKey: sec.sectionKey,
      title: sec.title,
      shortLabel: sec.shortLabel,
      count,
      itemSingular: sec.itemSingular,
      itemPlural: sec.itemPlural,
    };
  });

  const knownSectionTotal = sections.reduce((sum, s) => sum + s.count, 0);

  return {
    total: knownSectionTotal,
    totalSections: DELEGATE_SECTIONS.length,
    sectionsWithData: sections.filter((s) => s.count > 0).length,
    sections,
    byRegion: toSortedNamedCounts(regionMap),
    byDistrict: toSortedNamedCounts(districtMap),
    byCountry: toSortedNamedCounts(countryMap),
    byOrganisation: toSortedNamedCounts(orgMap),
    byInstitution: toSortedNamedCounts(institutionMap),
  };
}

export function countNationalDelegatesForArea(
  summary: NationalDelegatesSummary,
  level: 'region' | 'district',
  areaName: string
): number {
  const target = normalizeAreaName(areaName);
  if (level === 'region') {
    const base = target.replace(/\s+region$/, '');
    return summary.byRegion
      .filter((r) => {
        const rn = normalizeAreaName(r.name);
        return rn === target || rn.replace(/\s+region$/, '') === base;
      })
      .reduce((sum, r) => sum + r.count, 0);
  }
  const base = target.replace(/\s+district$/, '');
  return summary.byDistrict
    .filter((d) => {
      const dn = normalizeAreaName(d.name);
      return dn === target || dn.replace(/\s+district$/, '') === base;
    })
    .reduce((sum, d) => sum + d.count, 0);
}

export function findNationalDelegateByName(
  entries: CommitteeEntryRecord[],
  name: string
): CommitteeEntryRecord | undefined {
  const target = normalizeAreaName(name);
  if (target.length < 3) return undefined;
  return entries.find((e) => normalizeAreaName(e.fullName) === target);
}

const HIDDEN_PDF_DELEGATES_KEY = 'ak28_hidden_pdf_delegates';

export function loadHiddenPdfDelegateIds(): string[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_PDF_DELEGATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

export function saveHiddenPdfDelegateIds(ids: string[]): void {
  try {
    const unique = Array.from(new Set(ids));
    window.localStorage.setItem(HIDDEN_PDF_DELEGATES_KEY, JSON.stringify(unique));
  } catch {
    // ignore storage errors
  }
}

export function mergeOfficialPdfWithFirestoreEntries(
  pdfEntries: CommitteeEntryRecord[],
  liveEntries: CommitteeEntryRecord[],
  hiddenIds: ReadonlySet<string> = new Set()
): CommitteeEntryRecord[] {
  const liveById = new Map<string, CommitteeEntryRecord>();
  for (const item of liveEntries) {
    liveById.set(item.id, item);
  }

  const merged: CommitteeEntryRecord[] = [];
  const includedIds = new Set<string>();

  for (const pdfEntry of pdfEntries) {
    if (hiddenIds.has(pdfEntry.id)) continue;
    const override = liveById.get(pdfEntry.id);
    if (override) {
      merged.push(override);
    } else {
      merged.push(pdfEntry);
    }
    includedIds.add(pdfEntry.id);
  }

  for (const liveItem of liveEntries) {
    if (includedIds.has(liveItem.id) || hiddenIds.has(liveItem.id)) continue;
    merged.push(liveItem);
  }

  return merged;
}

