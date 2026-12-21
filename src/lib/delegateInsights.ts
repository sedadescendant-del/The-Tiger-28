import {
  DELEGATE_LIST_CATEGORIES,
  DEFAULT_DELEGATE_MERGE_SETTINGS,
  SLPP_14TH_DELEGATE_LIST,
  SLPP_14TH_REGIONS,
  buildOfficialMatchMap,
  buildRosterMatchMap,
  normalizeDelegateName,
  type DelegateListCategory,
  type DelegateMergeSettings,
  type OfficialDelegateEntry,
} from '../data/slpp14thDelegates';
import type { DelegateRecord } from '../types/campaign';

export const MERGE_SETTINGS_STORAGE_KEY = 'ak28_delegate_merge_settings';

export function loadDelegateMergeSettings(): DelegateMergeSettings {
  try {
    const raw = localStorage.getItem(MERGE_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_DELEGATE_MERGE_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<DelegateMergeSettings>;
    return {
      autoMatchEnabled:
        typeof parsed.autoMatchEnabled === 'boolean'
          ? parsed.autoMatchEnabled
          : DEFAULT_DELEGATE_MERGE_SETTINGS.autoMatchEnabled,
      stripHonorifics:
        typeof parsed.stripHonorifics === 'boolean'
          ? parsed.stripHonorifics
          : DEFAULT_DELEGATE_MERGE_SETTINGS.stripHonorifics,
      showVerifiedBadges:
        typeof parsed.showVerifiedBadges === 'boolean'
          ? parsed.showVerifiedBadges
          : DEFAULT_DELEGATE_MERGE_SETTINGS.showVerifiedBadges,
      defaultMergeStatus:
        parsed.defaultMergeStatus === 'active' ||
        parsed.defaultMergeStatus === 'on_field' ||
        parsed.defaultMergeStatus === 'inactive'
          ? parsed.defaultMergeStatus
          : DEFAULT_DELEGATE_MERGE_SETTINGS.defaultMergeStatus,
      preferDocumentPosition:
        typeof parsed.preferDocumentPosition === 'boolean'
          ? parsed.preferDocumentPosition
          : DEFAULT_DELEGATE_MERGE_SETTINGS.preferDocumentPosition,
      batchMergeSize:
        parsed.batchMergeSize === 10 || parsed.batchMergeSize === 20 || parsed.batchMergeSize === 25
          ? parsed.batchMergeSize
          : DEFAULT_DELEGATE_MERGE_SETTINGS.batchMergeSize,
    };
  } catch {
    return DEFAULT_DELEGATE_MERGE_SETTINGS;
  }
}

export function saveDelegateMergeSettings(next: DelegateMergeSettings): void {
  try {
    localStorage.setItem(MERGE_SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export interface GroupCoverageStat<T extends string = string> {
  label: T;
  total: number;
  matched: number;
  pending: number;
  pct: number;
}

export interface OfficialMatchLookup {
  totalOfficial: number;
  matchedOfficialCount: number;
  pendingOfficialCount: number;
  coveragePct: number;
  categoryStats: GroupCoverageStat<DelegateListCategory>[];
  regionStats: GroupCoverageStat<string>[];
  getOfficialMatchForDelegate: (
    delegate: Pick<DelegateRecord, 'id' | 'fullName'>
  ) => OfficialDelegateEntry | undefined;
  getOfficialMatchForName: (name: string) => OfficialDelegateEntry | undefined;
  getRosterMatchForEntry: (entry: OfficialDelegateEntry) => DelegateRecord | undefined;
  getRosterMatchForName: (name: string) => DelegateRecord | undefined;
  countOfficialForRegion: (territoryRegionName: string) => {
    total: number;
    matched: number;
    pending: number;
  };
  countOfficialForDistrict: (territoryDistrictName: string) => {
    total: number;
    matched: number;
    pending: number;
  };
}

export function officialRegionMatchesTerritory(
  officialRegion: string,
  territoryRegionName: string
): boolean {
  const o = officialRegion.toLowerCase();
  const t = territoryRegionName.toLowerCase();
  if (t.includes('western')) return o.includes('west');
  if (t.includes('northern')) return o.includes('north');
  if (t.includes('southern')) return o.includes('south');
  if (t.includes('eastern')) return o.includes('east');
  return o.includes(t.replace(' region', '').trim());
}

export function officialDistrictMatchesTerritory(
  officialDistrict: string,
  territoryDistrictName: string
): boolean {
  const o = officialDistrict.toLowerCase();
  const t = territoryDistrictName.toLowerCase().replace(' district', '').trim();
  if (!t) return false;
  if (t.includes('urban')) return o.includes('urban') || o.includes('central');
  if (t.includes('rural')) return o.includes('rural');
  return o.includes(t) || t.includes(o);
}

export function createOfficialMatchLookup(
  delegates: DelegateRecord[],
  mergeSettings: DelegateMergeSettings
): OfficialMatchLookup {
  const officialById: Record<string, OfficialDelegateEntry> = {};
  for (const entry of SLPP_14TH_DELEGATE_LIST) {
    officialById[entry.id] = entry;
  }

  const officialMatchMap = buildOfficialMatchMap(mergeSettings.stripHonorifics);
  const rosterMatchMap = buildRosterMatchMap(delegates, mergeSettings.stripHonorifics);
  const rosterById: Record<string, DelegateRecord> = {};
  for (const d of delegates) {
    rosterById[d.id] = d;
  }

  const getOfficialMatchForName = (name: string): OfficialDelegateEntry | undefined => {
    if (!mergeSettings.autoMatchEnabled) return undefined;
    const key = normalizeDelegateName(name, mergeSettings.stripHonorifics);
    return key ? officialMatchMap[key] : undefined;
  };

  const getOfficialMatchForDelegate = (
    delegate: Pick<DelegateRecord, 'id' | 'fullName'>
  ): OfficialDelegateEntry | undefined => {
    if (!mergeSettings.autoMatchEnabled) return undefined;
    if (officialById[delegate.id]) return officialById[delegate.id];
    return getOfficialMatchForName(delegate.fullName);
  };

  const getRosterMatchForName = (name: string): DelegateRecord | undefined => {
    const key = normalizeDelegateName(name, mergeSettings.stripHonorifics);
    return key ? rosterMatchMap[key] : undefined;
  };

  const getRosterMatchForEntry = (entry: OfficialDelegateEntry): DelegateRecord | undefined => {
    if (rosterById[entry.id]) return rosterById[entry.id];
    return getRosterMatchForName(entry.fullName);
  };

  const catBuckets = new Map<DelegateListCategory, { total: number; matched: number }>();
  for (const cat of DELEGATE_LIST_CATEGORIES) {
    catBuckets.set(cat, { total: 0, matched: 0 });
  }
  const regBuckets = new Map<string, { total: number; matched: number }>();
  for (const reg of SLPP_14TH_REGIONS) {
    regBuckets.set(reg, { total: 0, matched: 0 });
  }

  let matchedOfficialCount = 0;
  for (const entry of SLPP_14TH_DELEGATE_LIST) {
    const matched = Boolean(getRosterMatchForEntry(entry));
    if (matched) matchedOfficialCount += 1;

    const cb = catBuckets.get(entry.category);
    if (cb) {
      cb.total += 1;
      if (matched) cb.matched += 1;
    }
    const rb = regBuckets.get(entry.region);
    if (rb) {
      rb.total += 1;
      if (matched) rb.matched += 1;
    }
  }

  const totalOfficial = SLPP_14TH_DELEGATE_LIST.length;
  const pendingOfficialCount = Math.max(0, totalOfficial - matchedOfficialCount);
  const coveragePct =
    totalOfficial > 0 ? Math.round((matchedOfficialCount / totalOfficial) * 100) : 0;

  const categoryStats: GroupCoverageStat<DelegateListCategory>[] = DELEGATE_LIST_CATEGORIES.map(
    (label) => {
      const b = catBuckets.get(label) || { total: 0, matched: 0 };
      return {
        label,
        total: b.total,
        matched: b.matched,
        pending: Math.max(0, b.total - b.matched),
        pct: b.total > 0 ? Math.round((b.matched / b.total) * 100) : 0,
      };
    }
  );

  const regionStats: GroupCoverageStat<string>[] = SLPP_14TH_REGIONS.map((label) => {
    const b = regBuckets.get(label) || { total: 0, matched: 0 };
    return {
      label,
      total: b.total,
      matched: b.matched,
      pending: Math.max(0, b.total - b.matched),
      pct: b.total > 0 ? Math.round((b.matched / b.total) * 100) : 0,
    };
  });

  const countOfficialForRegion = (territoryRegionName: string) => {
    let total = 0;
    let matched = 0;
    for (const entry of SLPP_14TH_DELEGATE_LIST) {
      if (officialRegionMatchesTerritory(entry.region, territoryRegionName)) {
        total += 1;
        if (getRosterMatchForEntry(entry)) matched += 1;
      }
    }
    return { total, matched, pending: Math.max(0, total - matched) };
  };

  const countOfficialForDistrict = (territoryDistrictName: string) => {
    let total = 0;
    let matched = 0;
    for (const entry of SLPP_14TH_DELEGATE_LIST) {
      if (officialDistrictMatchesTerritory(entry.district, territoryDistrictName)) {
        total += 1;
        if (getRosterMatchForEntry(entry)) matched += 1;
      }
    }
    return { total, matched, pending: Math.max(0, total - matched) };
  };

  return {
    totalOfficial,
    matchedOfficialCount,
    pendingOfficialCount,
    coveragePct,
    categoryStats,
    regionStats,
    getOfficialMatchForDelegate,
    getOfficialMatchForName,
    getRosterMatchForEntry,
    getRosterMatchForName,
    countOfficialForRegion,
    countOfficialForDistrict,
  };
}
