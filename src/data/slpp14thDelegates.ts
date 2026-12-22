import type { DelegateRecord, DelegateSex, TerritoryUnit } from '../types/campaign';
import { CORE_DELEGATE_TUPLES } from './slpp14thDelegatesCore';
import { CONSTITUENCY_DELEGATE_TUPLES } from './slpp14thConstituencies';

export const DELEGATE_DOCUMENT_URL = '/assets/aistudio/14th_NATIONAL_DELEGATE_LIST_2e270e14.pdf';
export const DELEGATE_DOCUMENT_TITLE = 'SLPP 14th National Delegate Conference 2025';
export const DELEGATE_DOCUMENT_SUBTITLE = 'Article 48 (1–18) · Bintumani Conference Center · 30–31 July 2025';

export const DELEGATE_LIST_CATEGORIES = [
  'IEMOC Members 2025',
  'National Officers',
  'Former Leaders, Chairmen, SG, Mayors & Chairmen',
  'Regional Executive',
  'Members of Parliament',
  'Councillors',
  'District Executive',
  'Diaspora Regional Executive',
  'Diaspora Branches & Chapters',
  'Constituency Delegates',
  'Former Members of Parliament',
  'National Council of Elders',
  'Party Organisations',
  'Tertiary Students',
  'Former National Officers (Running Again)',
] as const;

export type DelegateListCategory = (typeof DELEGATE_LIST_CATEGORIES)[number];

export interface OfficialDelegateEntry {
  id: string;
  fullName: string;
  position: string;
  category: DelegateListCategory;
  region: string;
  district: string;
  constituency: string;
  page: number;
  normalizedKey: string;
}

export interface DelegateMergeSettings {
  autoMatchEnabled: boolean;
  stripHonorifics: boolean;
  showVerifiedBadges: boolean;
  defaultMergeStatus: 'active' | 'on_field' | 'inactive';
  preferDocumentPosition: boolean;
  batchMergeSize: 10 | 20 | 25;
}

export const DEFAULT_DELEGATE_MERGE_SETTINGS: DelegateMergeSettings = {
  autoMatchEnabled: true,
  stripHonorifics: true,
  showVerifiedBadges: true,
  defaultMergeStatus: 'active',
  preferDocumentPosition: true,
  batchMergeSize: 10,
};

const HONORIFIC_REGEX =
  /\b(his excellency|ambassador|amb|hon|dr|prof|professor|alhaji|alhajie|hajie|haja|rev|rtd|capt|mr|mrs|ms|ing|esq|dpt|chair|shiekh|sheikh|sheik)\b/gi;

export function normalizeDelegateName(raw: string, stripHonorifics = true): string {
  let clean = raw.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  if (stripHonorifics) {
    clean = clean.replace(HONORIFIC_REGEX, ' ');
  }
  return clean.replace(/\s+/g, ' ').trim();
}

export function inferDelegateSex(position: string, fullName: string): DelegateSex {
  if (/women'?s leader/i.test(position)) return 'Female';
  const lower = fullName.toLowerCase();
  if (
    /\b(mrs|haja|fatmata|mariama|aminata|kadiatu|isatu|isata|hawa|rugiatu|jeneba|jenneh|memunatu|fatu|adama|saffiatu|safiatu|alice|beatrice|rebecca|victoria|theresa|teresa|elizabeth|margaret|juliana|emilia|veronica|marie|nancy|martha|binta|sally|sallay|edith|amie|kumba|mamie|agnes|agness|salamatu|saliamatu|rosalie|rosemarie|cynthia|yvonne|sandra|lilian|janet|josephine|glady|gladys|patricia|deborah|paulina|anne|ann|mary|sarah|sara|fanta|maya|regina|christiana|claire|geeta|sitta|maweyah|jariatu|oullematu|jemiatu|teneh|tenneh|wuyatta|wuyata|mabinty|maseray|massah|zainab|musu|neneh|abibatu|ramatu|ramtulai|yatta|finda|finday|stella|susan|esther|komeh|alima|lucklyn|lawrine|catherine)\b/.test(
      lower
    )
  ) {
    return 'Female';
  }
  return 'Male';
}

export const SLPP_14TH_DELEGATE_LIST: OfficialDelegateEntry[] = [
  ...CORE_DELEGATE_TUPLES,
  ...CONSTITUENCY_DELEGATE_TUPLES,
].map(([categoryIndex, region, district, constituency, fullName, position, page], idx) => ({
  id: `slpp14_p${page}_${idx + 1}`,
  fullName,
  position,
  category: DELEGATE_LIST_CATEGORIES[categoryIndex],
  region,
  district,
  constituency,
  page,
  normalizedKey: normalizeDelegateName(fullName, true),
}));

export const SLPP_14TH_REGIONS = Array.from(
  new Set(SLPP_14TH_DELEGATE_LIST.map((e) => e.region))
).sort();

export function buildOfficialMatchMap(
  stripHonorifics: boolean
): Record<string, OfficialDelegateEntry> {
  const map: Record<string, OfficialDelegateEntry> = {};
  for (const entry of SLPP_14TH_DELEGATE_LIST) {
    const key = normalizeDelegateName(entry.fullName, stripHonorifics);
    if (key && !map[key]) {
      map[key] = entry;
    }
  }
  return map;
}

export function buildRosterMatchMap(
  delegates: DelegateRecord[],
  stripHonorifics: boolean
): Record<string, DelegateRecord> {
  const map: Record<string, DelegateRecord> = {};
  for (const d of delegates) {
    const key = normalizeDelegateName(d.fullName, stripHonorifics);
    if (key && !map[key]) {
      map[key] = d;
    }
  }
  return map;
}

const SIERRA_LEONE_REGION_COORDS: Record<string, { lat: number; lng: number }> = {
  western: { lat: 8.4657, lng: -13.2317 },
  eastern: { lat: 7.8767, lng: -11.1875 },
  southern: { lat: 7.9647, lng: -11.7383 },
  'north east': { lat: 8.8861, lng: -12.0442 },
  'north west': { lat: 8.766, lng: -12.787 },
  national: { lat: 8.4856, lng: -13.2932 }, // Bintumani Conference Center, Freetown
  diaspora: { lat: 8.4822, lng: -13.2896 }, // Diaspora Liaison Hub, Aberdeen/Freetown
};

const SIERRA_LEONE_DISTRICT_COORDS: Record<string, { lat: number; lng: number }> = {
  // Eastern Province
  kailahun: { lat: 8.2789, lng: -10.573 },
  kenema: { lat: 7.8767, lng: -11.1875 },
  kono: { lat: 8.6439, lng: -10.9714 }, // Koidu City
  eastern: { lat: 7.8767, lng: -11.1875 },
  // Southern Province
  bo: { lat: 7.9647, lng: -11.7383 },
  bonthe: { lat: 7.5264, lng: -12.505 },
  moyamba: { lat: 8.159, lng: -12.4317 },
  pujehun: { lat: 7.3581, lng: -11.7208 },
  southern: { lat: 7.9647, lng: -11.7383 },
  // North East Province
  bombali: { lat: 8.8861, lng: -12.0442 }, // Makeni
  tonkolili: { lat: 8.7231, lng: -11.9488 }, // Magburaka
  koinadugu: { lat: 9.5889, lng: -11.5526 }, // Kabala
  falaba: { lat: 9.8396, lng: -11.3396 }, // Mongo / Falaba
  'north east': { lat: 8.8861, lng: -12.0442 },
  // North West Province
  'port loko': { lat: 8.766, lng: -12.787 },
  kambia: { lat: 9.125, lng: -12.9182 },
  karene: { lat: 9.1365, lng: -12.5705 }, // Kamakwie
  'north west': { lat: 8.766, lng: -12.787 },
  // Western Area
  'western area': { lat: 8.4657, lng: -13.2317 },
  'western urban': { lat: 8.484, lng: -13.2344 },
  'west urban': { lat: 8.4682, lng: -13.2688 },
  'east urban': { lat: 8.4741, lng: -13.1924 },
  central: { lat: 8.4871, lng: -13.2356 },
  'central west': { lat: 8.4793, lng: -13.2498 },
  'western rural': { lat: 8.3389, lng: -13.0709 }, // Waterloo
  'east rural': { lat: 8.3612, lng: -13.1051 }, // Hastings / Jui
  // National & Diaspora hubs (kept in Freetown so Victory Map stays focused on Sierra Leone)
  national: { lat: 8.4856, lng: -13.2932 },
  'north america': { lat: 8.4822, lng: -13.2896 },
  'uk & ireland': { lat: 8.4812, lng: -13.2874 },
  canada: { lat: 8.4801, lng: -13.2856 },
  france: { lat: 8.4792, lng: -13.2842 },
  turkey: { lat: 8.4781, lng: -13.2828 },
  holland: { lat: 8.477, lng: -13.2815 },
  australia: { lat: 8.4759, lng: -13.2802 },
  liberia: { lat: 8.4748, lng: -13.279 },
  gambia: { lat: 8.4737, lng: -13.2778 },
  guinea: { lat: 8.4726, lng: -13.2766 },
  ghana: { lat: 8.4715, lng: -13.2754 },
};

function deterministicCoordinateOffset(seed: string, spreadDegrees = 0.011): {
  dLat: number;
  dLng: number;
} {
  let h1 = 2166136261;
  let h2 = 16777619;
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619);
    h2 ^= ch * (i + 3);
    h2 = Math.imul(h2, 2246822507);
  }
  const n1 = ((h1 >>> 0) % 1000) / 1000 - 0.5;
  const n2 = ((h2 >>> 0) % 1000) / 1000 - 0.5;
  return {
    dLat: n1 * spreadDegrees * 2,
    dLng: n2 * spreadDegrees * 2,
  };
}

export function getOfficialDistrictCoordinates(
  entry: Pick<OfficialDelegateEntry, 'id' | 'region' | 'district'>
): { lat: number; lng: number } {
  const dKey = entry.district.toLowerCase().trim();
  const rKey = entry.region.toLowerCase().trim();
  const base =
    SIERRA_LEONE_DISTRICT_COORDS[dKey] ||
    SIERRA_LEONE_REGION_COORDS[rKey] ||
    SIERRA_LEONE_REGION_COORDS.western;
  const { dLat, dLng } = deterministicCoordinateOffset(
    entry.id,
    rKey === 'diaspora' || rKey === 'national' ? 0.004 : 0.012
  );
  return {
    lat: Number((base.lat + dLat).toFixed(5)),
    lng: Number((base.lng + dLng).toFixed(5)),
  };
}

export interface ResolvedTerritoryPath {
  regionId: string;
  districtId: string;
  constituentId: string;
  sectionId: string;
  zoneId: string;
  territoryPath: string;
  lat: number;
  lng: number;
}

export function resolveTerritoryForOfficialEntry(
  entry: OfficialDelegateEntry,
  territories: TerritoryUnit[]
): ResolvedTerritoryPath | null {
  const regions = territories.filter((t) => t.level === 'region');
  if (regions.length === 0) return null;

  const regionKeyword = entry.region.toLowerCase();
  const westernRegion = regions.find((r) => r.name.toLowerCase().includes('western'));
  const matchedRegion =
    regions.find((r) => {
      const rn = r.name.toLowerCase();
      if (regionKeyword.includes('west')) return rn.includes('western');
      if (regionKeyword.includes('north')) return rn.includes('northern');
      if (regionKeyword.includes('south')) return rn.includes('southern');
      if (regionKeyword.includes('east')) return rn.includes('eastern');
      if (regionKeyword.includes('national') || regionKeyword.includes('diaspora')) {
        return rn.includes('western');
      }
      return false;
    }) ||
    westernRegion ||
    regions[0];

  const regionDistricts = territories.filter(
    (t) => t.level === 'district' && t.regionId === matchedRegion.id
  );
  const districtKeyword = entry.district.toLowerCase();
  const matchedDistrict =
    regionDistricts.find((d) => {
      const dn = d.name.toLowerCase();
      if (districtKeyword.includes('rural')) return dn.includes('rural');
      if (
        districtKeyword.includes('urban') ||
        districtKeyword.includes('central') ||
        districtKeyword.includes('national')
      ) {
        return dn.includes('urban');
      }
      return dn.includes(districtKeyword);
    }) ||
    regionDistricts[0] ||
    territories.find((t) => t.level === 'district');

  if (!matchedDistrict) return null;

  const districtConstituents = territories.filter(
    (t) => t.level === 'constituent' && t.districtId === matchedDistrict.id
  );
  const regionConstituents = territories.filter(
    (t) => t.level === 'constituent' && t.regionId === matchedRegion.id
  );
  const conMatchNum = entry.constituency.match(/\d+/);
  const matchedConstituent =
    (conMatchNum
      ? districtConstituents.find(
          (c) => c.code.includes(conMatchNum[0]) || c.name.includes(conMatchNum[0])
        )
      : undefined) ||
    districtConstituents[0] ||
    regionConstituents[0] ||
    territories.find((t) => t.level === 'constituent');

  if (!matchedConstituent) return null;

  const matchedSection =
    territories.find(
      (t) => t.level === 'section' && t.constituentId === matchedConstituent.id
    ) ||
    territories.find((t) => t.level === 'section' && t.regionId === matchedRegion.id) ||
    territories.find((t) => t.level === 'section');

  if (!matchedSection) return null;

  const matchedZone =
    territories.find((t) => t.level === 'zone' && t.sectionId === matchedSection.id) ||
    territories.find((t) => t.level === 'zone' && t.regionId === matchedRegion.id) ||
    territories.find((t) => t.level === 'zone');

  if (!matchedZone) return null;

  const coords = getOfficialDistrictCoordinates(entry);
  const territoryPath = `${entry.region} / ${entry.district} / ${entry.constituency} (${entry.category} · p.${entry.page})`;

  return {
    regionId: matchedRegion.id,
    districtId: matchedDistrict.id,
    constituentId: matchedConstituent.id,
    sectionId: matchedSection.id,
    zoneId: matchedZone.id,
    territoryPath: territoryPath.slice(0, 300),
    lat: coords.lat,
    lng: coords.lng,
  };
}
