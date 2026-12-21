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
  const matchedRegion =
    regions.find((r) => {
      const rn = r.name.toLowerCase();
      if (regionKeyword.includes('west')) return rn.includes('western');
      if (regionKeyword.includes('north')) return rn.includes('northern');
      if (regionKeyword.includes('south')) return rn.includes('southern');
      if (regionKeyword.includes('east')) return rn.includes('eastern');
      return false;
    }) || regions[0];

  const districts = territories.filter(
    (t) => t.level === 'district' && t.regionId === matchedRegion.id
  );
  const districtKeyword = entry.district.toLowerCase();
  const matchedDistrict =
    districts.find((d) => {
      const dn = d.name.toLowerCase();
      if (districtKeyword.includes('rural')) return dn.includes('rural');
      if (districtKeyword.includes('urban') || districtKeyword.includes('central')) {
        return dn.includes('urban');
      }
      return dn.includes(districtKeyword);
    }) ||
    districts[0] ||
    territories.find((t) => t.level === 'district');

  if (!matchedDistrict) return null;

  const constituents = territories.filter(
    (t) => t.level === 'constituent' && t.districtId === matchedDistrict.id
  );
  const conMatchNum = entry.constituency.match(/\d+/);
  const matchedConstituent =
    (conMatchNum
      ? constituents.find((c) => c.code.includes(conMatchNum[0]) || c.name.includes(conMatchNum[0]))
      : undefined) ||
    constituents[0] ||
    territories.find((t) => t.level === 'constituent');

  if (!matchedConstituent) return null;

  const matchedSection =
    territories.find(
      (t) => t.level === 'section' && t.constituentId === matchedConstituent.id
    ) || territories.find((t) => t.level === 'section');

  if (!matchedSection) return null;

  const matchedZone =
    territories.find((t) => t.level === 'zone' && t.sectionId === matchedSection.id) ||
    territories.find((t) => t.level === 'zone');

  if (!matchedZone) return null;

  const territoryPath = `${entry.region} / ${entry.district} / ${entry.constituency} (${entry.category} · p.${entry.page})`;

  return {
    regionId: matchedRegion.id,
    districtId: matchedDistrict.id,
    constituentId: matchedConstituent.id,
    sectionId: matchedSection.id,
    zoneId: matchedZone.id,
    territoryPath: territoryPath.slice(0, 300),
    lat: matchedZone.lat,
    lng: matchedZone.lng,
  };
}
