import { CONSTITUENCY_DELEGATE_TUPLES } from './slpp14thConstituencies';
import { CORE_DELEGATE_TUPLES, type DelegateTuple } from './slpp14thDelegatesCore';
import {
  NATIONAL_DELEGATE_CAMPAIGN_ID,
  type CommitteeEntryRecord,
} from '../lib/nationalDelegates';

export const ALLOCATED_PDF_OWNER_ID = 'official_pdf';
export const ALLOCATED_PDF_SOURCE_URL = '/assets/aistudio/DELEGATES_LIST_2e270e14.pdf';

const REGION_MAP: Record<string, string> = {
  Eastern: 'Eastern Region',
  Southern: 'Southern Region',
  'North East': 'North East Region',
  'North West': 'North West Region',
  Western: 'Western Region',
};

const DIASPORA_MAP: Record<string, string> = {
  'North America': 'North America Region',
  'UK & Ireland': 'United Kingdom and Ireland',
  Canada: 'Canada',
  France: 'France',
  Turkey: 'Turkey',
  Holland: 'Holland',
  Australia: 'Australia',
  Liberia: 'Liberia',
  Gambia: 'Gambia',
  Guinea: 'Guinea',
  Ghana: 'Ghana',
};

const PARLIAMENT_DISTRICT_MAP: Record<string, string> = {
  'East Urban': 'Western East-Urban',
  'Central West': 'Western Central-West',
  'West Urban': 'Western Urban District',
};

const SECTION_ID_PREFIX: Record<number, string> = {
  0: 'iemoc',
  1: 'nat_pres',
  2: 'former_ldr',
  3: 'reg_exec',
  4: 'mp_pres',
  5: 'councillor',
  6: 'dist_exec',
  7: 'diaspora_reg',
  8: 'diaspora_br',
  9: 'constit',
  10: 'mp_prev',
  11: 'elders',
  12: 'party_org',
  13: 'student',
  14: 'nat_form',
};

function ensureValidText(value: string, minLen: number, maxLen: number, fallback: string): string {
  const cleaned = value.replace(/\s+/g, ' ').trim();
  const base = cleaned.length >= minLen ? cleaned : fallback;
  return base.slice(0, maxLen);
}

function formatDistrict(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === 'Western Area') return 'Western Area';
  if (trimmed.endsWith(' District')) return trimmed;
  return `${trimmed} District`;
}

function mapCanonicalRegion(raw: string): string {
  return REGION_MAP[raw.trim()] ?? ensureValidText(raw, 1, 80, 'Western Region');
}

function mapParliamentDistrict(raw: string): string {
  const trimmed = raw.trim();
  return PARLIAMENT_DISTRICT_MAP[trimmed] ?? formatDistrict(trimmed);
}

function mapDiasporaCountry(raw: string): string {
  return DIASPORA_MAP[raw.trim()] ?? ensureValidText(raw, 1, 80, raw.trim());
}

function mapElderTitle(fullName: string): string {
  const lower = fullName.toLowerCase();
  if (lower.startsWith('rev.')) return 'Rev.';
  if (lower.startsWith('hon. alhaji')) return 'Hon. Alhaji';
  if (lower.startsWith('hon.')) return 'Hon.';
  return 'Elder';
}

function mapTupleToEntry(
  tuple: DelegateTuple,
  sequence: number
): CommitteeEntryRecord | null {
  const [categoryIndex, region, district, constituency, fullName, position, page] = tuple;
  const prefix = SECTION_ID_PREFIX[categoryIndex] ?? 'misc';
  const id = `pdf_${prefix}_p${page}_${String(sequence).padStart(4, '0')}`;
  const cleanName = ensureValidText(fullName, 2, 120, 'Delegate');
  const stamp = `2025-07-30T${String(Math.floor(sequence / 60) % 24).padStart(2, '0')}:${String(
    sequence % 60
  ).padStart(2, '0')}:00.000Z`;

  const base: CommitteeEntryRecord = {
    id,
    campaignId: NATIONAL_DELEGATE_CAMPAIGN_ID,
    section: '',
    fullName: cleanName,
    role: ensureValidText(position, 2, 120, 'Member'),
    ownerId: ALLOCATED_PDF_OWNER_ID,
    createdAt: stamp,
    updatedAt: stamp,
  };

  switch (categoryIndex) {
    case 0:
      return {
        ...base,
        section: 'IEMOC MEMBERS',
      };
    case 1:
      return {
        ...base,
        section: 'NATIONAL OFFICERS',
      };
    case 14:
      return {
        ...base,
        section: 'NATIONAL OFFICERS - FORMER',
      };
    case 2:
      return {
        ...base,
        section: 'FORMER LEADERS AND DEPUTY LEADERS',
      };
    case 3:
      return {
        ...base,
        section: 'REGIONAL EXECUTIVE DELEGATES',
        region: ensureValidText(mapCanonicalRegion(region), 1, 80, 'Western Region'),
      };
    case 4:
      return {
        ...base,
        section: 'MEMBERS OF PARLIAMENT',
        district: ensureValidText(mapParliamentDistrict(district), 1, 80, 'Bo District'),
        fullName:
          position === 'MP Representative'
            ? ensureValidText(`${cleanName} (MP Representative)`, 2, 120, cleanName)
            : cleanName,
        role: 'Present',
      };
    case 10:
      return {
        ...base,
        section: 'MEMBERS OF PARLIAMENT',
        district: ensureValidText(mapParliamentDistrict(district), 1, 80, 'Bo District'),
        role: 'Former',
      };
    case 5:
      return {
        ...base,
        section: 'COUNCILLOR',
        district: ensureValidText(formatDistrict(district), 1, 80, 'Western Area'),
        role: 'Councillor',
      };
    case 6:
      return {
        ...base,
        section: 'DISTRICT EXECUTIVE DELEGATES',
        district: ensureValidText(formatDistrict(district), 1, 80, 'Bo District'),
      };
    case 7:
    case 8:
      return {
        ...base,
        section: 'DIASPORA REGIONAL EXECUTIVE',
        region: ensureValidText(mapDiasporaCountry(district), 1, 80, 'North America Region'),
      };
    case 9:
      return {
        ...base,
        section: 'CONSTITUENT DELEGATES',
        district: ensureValidText(formatDistrict(district), 1, 80, 'Bo District'),
        constituent: ensureValidText(
          constituency.replace(/^Constituency 127B$/, 'Constituency 127'),
          1,
          80,
          'Constituency 001'
        ),
      };
    case 11:
      return {
        ...base,
        section: 'NATIONAL COUNCIL OF ELDERS',
        region: ensureValidText(mapCanonicalRegion(region), 1, 80, 'Western Region'),
        role: mapElderTitle(cleanName),
      };
    case 12:
      return {
        ...base,
        section: 'PARTY ORGANISATIONS EXECUTIVE DELEGATES',
        region: ensureValidText(constituency, 1, 80, 'Party Organisation'),
      };
    case 13:
      return {
        ...base,
        section: 'STUDENT MEMBERSHIP',
        role: ensureValidText(constituency, 2, 120, 'Tertiary Institution'),
      };
    default:
      return null;
  }
}

export const PDF_DELEGATE_ALLOCATION: CommitteeEntryRecord[] = [
  ...CORE_DELEGATE_TUPLES,
  ...CONSTITUENCY_DELEGATE_TUPLES,
]
  .map((tuple, idx) => mapTupleToEntry(tuple, idx + 1))
  .filter((item): item is CommitteeEntryRecord => item !== null);

export const PDF_DELEGATE_ID_SET = new Set(PDF_DELEGATE_ALLOCATION.map((e) => e.id));
