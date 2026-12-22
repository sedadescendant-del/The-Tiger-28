import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  FileText,
  GitMerge,
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  UserPlus,
  X,
} from 'lucide-react';
import {
  DELEGATE_DOCUMENT_SUBTITLE,
  DELEGATE_DOCUMENT_TITLE,
  DELEGATE_DOCUMENT_URL,
  DELEGATE_LIST_CATEGORIES,
  DEFAULT_DELEGATE_MERGE_SETTINGS,
  SLPP_14TH_DELEGATE_LIST,
  SLPP_14TH_REGIONS,
  buildRosterMatchMap,
  normalizeDelegateName,
  type DelegateMergeSettings,
  type OfficialDelegateEntry,
} from '../data/slpp14thDelegates';
import {
  batchMergeOfficialDelegates,
  mergeAllOfficialDelegates,
  type MergeAllProgress,
} from '../lib/campaignService';
import { seedTerritoriesOnly } from '../lib/seedData';
import type {
  DelegateRecord,
  DelegateStatus,
  TerritoryUnit,
  UserRole,
} from '../types/campaign';

interface Props {
  delegates: DelegateRecord[];
  territories: TerritoryUnit[];
  currentUserUid: string;
  currentUserRole?: UserRole;
  viewerIds: string[];
  defaultPictureUrl: string;
  mergeSettings: DelegateMergeSettings;
  onUpdateMergeSettings: (next: DelegateMergeSettings) => void;
  onPrefillDelegate: (entry: OfficialDelegateEntry) => void;
  onMergeComplete: (contacts: Record<string, { telephone: string; address: string }>) => void;
  onAudit: (action: string, summary: string) => Promise<void>;
}

const PAGE_SIZE = 25;
const MERGE_ALL_CHUNK_SIZE = 6;
const QUOTA_UPGRADE_URL =
  'https://console.firebase.google.com/project/gen-lang-client-0015642553/firestore/databases/ai-studio-remixak28movemen-816420bf-8a04-4fb8-8fe3-fbdd6fb5e7e3/data?openUpgradeDialog=true';

function formatMergeError(err: unknown): { message: string; isQuota: boolean } {
  const raw = err instanceof Error ? err.message : String(err || 'Unknown error');
  let detail = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string; path?: string };
    if (parsed && typeof parsed.error === 'string') {
      detail = parsed.path ? `${parsed.error} (${parsed.path})` : parsed.error;
    }
  } catch {
    // Plain text error
  }

  if (/quota|resource-exhausted/i.test(detail)) {
    return {
      isQuota: true,
      message:
        'Firestore daily write quota reached before finishing. Everything already merged is saved; wait for midnight Pacific reset or upgrade the database.',
    };
  }
  if (/permission-denied|insufficient permissions/i.test(detail)) {
    return {
      isQuota: false,
      message: `Write blocked by database permissions: ${detail}. Verify you are signed in with an active account and territories are initialized.`,
    };
  }
  if (/offline|unavailable|network/i.test(detail)) {
    return {
      isQuota: false,
      message: 'Unable to reach the database right now. Check your connection and try again.',
    };
  }
  return {
    isQuota: false,
    message: detail,
  };
}

export const OfficialDelegateMergePanel: React.FC<Props> = ({
  delegates,
  territories,
  currentUserUid,
  currentUserRole,
  viewerIds,
  defaultPictureUrl,
  mergeSettings,
  onUpdateMergeSettings,
  onPrefillDelegate,
  onMergeComplete,
  onAudit,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [mergeStatusFilter, setMergeStatusFilter] = useState<'all' | 'pending' | 'matched'>('all');
  const [currentPage, setCurrentPage] = useState(1);

  const [mergingId, setMergingId] = useState<string | null>(null);
  const [batchMerging, setBatchMerging] = useState(false);
  const [seedingTerritories, setSeedingTerritories] = useState(false);
  const [mergeAllRunning, setMergeAllRunning] = useState(false);
  const [mergeProgress, setMergeProgress] = useState<MergeAllProgress | null>(null);
  const stopMergeRef = useRef(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    isQuota?: boolean;
  } | null>(null);

  const [pdfPreviewPage, setPdfPreviewPage] = useState<number | null>(null);

  const safeAudit = async (action: string, summary: string) => {
    try {
      await onAudit(action, summary);
    } catch {
      // Do not fail a completed merge if audit logging encounters a transient issue
    }
  };

  const handleSeedTerritories = async () => {
    setSeedingTerritories(true);
    setFeedback(null);
    try {
      await seedTerritoriesOnly(currentUserUid);
      await safeAudit(
        'TERRITORIES_INITIALIZED',
        'Initialized Sierra Leone base territory hierarchy for delegate merging.'
      );
      setFeedback({
        type: 'success',
        message: 'Base Sierra Leone territories initialized. You can now merge delegates.',
      });
    } catch (err) {
      const formatted = formatMergeError(err);
      setFeedback({
        type: 'error',
        message: formatted.message,
        isQuota: formatted.isQuota,
      });
    } finally {
      setSeedingTerritories(false);
    }
  };

  const rosterMatchMap = useMemo(
    () => buildRosterMatchMap(delegates, mergeSettings.stripHonorifics),
    [delegates, mergeSettings.stripHonorifics]
  );

  const rosterIds = useMemo(() => new Set(delegates.map((d) => d.id)), [delegates]);

  const getMatchedDelegate = (entry: OfficialDelegateEntry): DelegateRecord | undefined => {
    if (rosterIds.has(entry.id)) {
      return delegates.find((d) => d.id === entry.id);
    }
    const key = normalizeDelegateName(entry.fullName, mergeSettings.stripHonorifics);
    return key ? rosterMatchMap[key] : undefined;
  };

  const totalCount = SLPP_14TH_DELEGATE_LIST.length;

  const matchedCount = useMemo(() => {
    let count = 0;
    for (const entry of SLPP_14TH_DELEGATE_LIST) {
      if (rosterIds.has(entry.id)) {
        count += 1;
        continue;
      }
      const key = normalizeDelegateName(entry.fullName, mergeSettings.stripHonorifics);
      if (key && rosterMatchMap[key]) {
        count += 1;
      }
    }
    return count;
  }, [rosterIds, rosterMatchMap, mergeSettings.stripHonorifics]);

  const pendingCount = Math.max(0, totalCount - matchedCount);
  const coveragePct = totalCount > 0 ? Math.round((matchedCount / totalCount) * 100) : 0;

  const availableDistricts = useMemo(() => {
    const source = regionFilter
      ? SLPP_14TH_DELEGATE_LIST.filter((e) => e.region === regionFilter)
      : SLPP_14TH_DELEGATE_LIST;
    return Array.from(new Set(source.map((e) => e.district))).sort();
  }, [regionFilter]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SLPP_14TH_DELEGATE_LIST.filter((entry) => {
      if (categoryFilter && entry.category !== categoryFilter) return false;
      if (regionFilter && entry.region !== regionFilter) return false;
      if (districtFilter && entry.district !== districtFilter) return false;

      if (q) {
        const hay = `${entry.fullName} ${entry.position} ${entry.district} ${entry.constituency} ${entry.region} ${entry.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (mergeStatusFilter !== 'all') {
        const isMatched =
          rosterIds.has(entry.id) ||
          Boolean(rosterMatchMap[normalizeDelegateName(entry.fullName, mergeSettings.stripHonorifics)]);
        if (mergeStatusFilter === 'matched' && !isMatched) return false;
        if (mergeStatusFilter === 'pending' && isMatched) return false;
      }

      return true;
    });
  }, [
    search,
    categoryFilter,
    regionFilter,
    districtFilter,
    mergeStatusFilter,
    rosterIds,
    rosterMatchMap,
    mergeSettings.stripHonorifics,
  ]);

  const pendingInFilter = useMemo(
    () =>
      filteredEntries.filter((entry) => {
        if (rosterIds.has(entry.id)) return false;
        const key = normalizeDelegateName(entry.fullName, mergeSettings.stripHonorifics);
        return !(key && rosterMatchMap[key]);
      }),
    [filteredEntries, rosterIds, rosterMatchMap, mergeSettings.stripHonorifics]
  );

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageEntries = filteredEntries.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleFilterChange = (fn: () => void) => {
    fn();
    setCurrentPage(1);
  };

  const handleSingleMerge = async (entry: OfficialDelegateEntry) => {
    if (territories.length === 0) {
      setFeedback({
        type: 'error',
        message:
          currentUserRole === 'super_admin'
            ? 'Base territories are missing. Click "Initialize Territories" above, then merge.'
            : 'Territory hierarchy is not ready yet. Ask a Super Admin to initialize territories.',
      });
      return;
    }

    setFeedback(null);
    setMergingId(entry.id);
    try {
      const result = await batchMergeOfficialDelegates({
        entries: [entry],
        territories,
        existingDelegates: delegates,
        mergeSettings,
        ownerId: currentUserUid,
        viewerIds,
        defaultPictureUrl,
      });

      if (result.mergedCount > 0) {
        onMergeComplete(result.contacts);
        await safeAudit(
          'DELEGATE_MERGED',
          `Merged ${entry.fullName} (${entry.category}, p.${entry.page}) from 14th National Delegate List.`
        );
        setFeedback({
          type: 'success',
          message: `Merged ${entry.fullName} into Active Roster.`,
        });
      } else if (result.skippedCount > 0) {
        setFeedback({
          type: 'success',
          message: `${entry.fullName} is already matched in the Active Roster.`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: `Unable to resolve territory path for ${entry.fullName}. Use Prefill to assign manually.`,
        });
      }
    } catch (err) {
      const formatted = formatMergeError(err);
      setFeedback({
        type: 'error',
        message: formatted.message,
        isQuota: formatted.isQuota,
      });
    } finally {
      setMergingId(null);
    }
  };

  const handleBatchMerge = async () => {
    const batchSlice = pendingInFilter.slice(0, mergeSettings.batchMergeSize);
    if (batchSlice.length === 0) return;

    if (territories.length === 0) {
      setFeedback({
        type: 'error',
        message:
          currentUserRole === 'super_admin'
            ? 'Base territories are missing. Click "Initialize Territories" above, then merge.'
            : 'Territory hierarchy is not ready yet. Ask a Super Admin to initialize territories.',
      });
      return;
    }

    setFeedback(null);
    setBatchMerging(true);
    try {
      const result = await batchMergeOfficialDelegates({
        entries: batchSlice,
        territories,
        existingDelegates: delegates,
        mergeSettings,
        ownerId: currentUserUid,
        viewerIds,
        defaultPictureUrl,
      });

      if (result.mergedCount > 0) {
        onMergeComplete(result.contacts);
        await safeAudit(
          'DELEGATES_BATCH_MERGED',
          `Batch merged ${result.mergedCount} delegates from 14th National Delegate List (${result.skippedCount} skipped${result.failedCount > 0 ? `, ${result.failedCount} failed` : ''}).`
        );
        setFeedback({
          type: 'success',
          message: `Merged ${result.mergedCount} official delegate${result.mergedCount === 1 ? '' : 's'} into the Active Roster${result.skippedCount > 0 ? ` (${result.skippedCount} already linked)` : ''}${result.failedCount > 0 ? ` · ${result.failedCount} could not be saved` : ''}.`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: 'No new delegates were merged. Selected entries may already exist or need manual territory mapping.',
        });
      }
    } catch (err) {
      const formatted = formatMergeError(err);
      setFeedback({
        type: 'error',
        message: formatted.message,
        isQuota: formatted.isQuota,
      });
    } finally {
      setBatchMerging(false);
    }
  };

  const handleMergeAll = async () => {
    if (pendingInFilter.length === 0) return;

    if (territories.length === 0) {
      setFeedback({
        type: 'error',
        message:
          currentUserRole === 'super_admin'
            ? 'Base territories are missing. Click "Initialize Territories" above, then merge.'
            : 'Territory hierarchy is not ready yet. Ask a Super Admin to initialize territories.',
      });
      return;
    }

    stopMergeRef.current = false;
    setFeedback(null);
    setMergeAllRunning(true);
    setBatchMerging(true);
    setMergeProgress({
      processed: 0,
      total: pendingInFilter.length,
      mergedTotal: 0,
      skippedTotal: 0,
      failedTotal: 0,
      chunkIndex: 0,
      totalChunks: Math.max(1, Math.ceil(pendingInFilter.length / MERGE_ALL_CHUNK_SIZE)),
    });

    try {
      const result = await mergeAllOfficialDelegates({
        entries: pendingInFilter,
        territories,
        existingDelegates: delegates,
        mergeSettings,
        ownerId: currentUserUid,
        viewerIds,
        defaultPictureUrl,
        chunkSize: MERGE_ALL_CHUNK_SIZE,
        shouldStop: () => stopMergeRef.current,
        onProgress: (progress, chunkContacts) => {
          setMergeProgress(progress);
          if (Object.keys(chunkContacts).length > 0) {
            onMergeComplete(chunkContacts);
          }
        },
      });

      if (result.mergedTotal > 0) {
        await safeAudit(
          'DELEGATES_ALL_MERGED',
          `${result.cancelled ? 'Stopped after merging' : 'Merged all'} ${result.mergedTotal} delegates from 14th National Delegate List (${result.skippedTotal} duplicate/existing skipped${result.failedTotal > 0 ? `, ${result.failedTotal} failed` : ''}).`
        );
      }

      if (result.cancelled) {
        setFeedback({
          type: 'success',
          message: `Merge paused after saving ${result.mergedTotal.toLocaleString()} delegate${result.mergedTotal === 1 ? '' : 's'} (${result.skippedTotal.toLocaleString()} skipped${result.failedTotal > 0 ? `, ${result.failedTotal.toLocaleString()} failed` : ''}). Click Merge All Pending to continue.`,
        });
      } else {
        setFeedback({
          type: 'success',
          message: `Merged ${result.mergedTotal.toLocaleString()} official delegate${result.mergedTotal === 1 ? '' : 's'} into the Active Roster${result.skippedTotal > 0 ? ` (${result.skippedTotal.toLocaleString()} duplicate or already matched entries skipped)` : ''}${result.failedTotal > 0 ? ` · ${result.failedTotal.toLocaleString()} could not be saved` : ''}.`,
        });
      }
    } catch (err) {
      const formatted = formatMergeError(err);
      setFeedback({
        type: 'error',
        message: formatted.message,
        isQuota: formatted.isQuota,
      });
    } finally {
      stopMergeRef.current = false;
      setMergeAllRunning(false);
      setBatchMerging(false);
      setMergeProgress(null);
    }
  };

  const batchButtonCount = Math.min(mergeSettings.batchMergeSize, pendingInFilter.length);
  const progressPct =
    mergeProgress && mergeProgress.total > 0
      ? Math.min(100, Math.round((mergeProgress.processed / mergeProgress.total) * 100))
      : 0;

  return (
    <div className="space-y-5">
      {/* Document Banner + Standard Merge Settings */}
      <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 overflow-hidden">
        <div className="bg-[#042411] text-emerald-50 px-5 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-emerald-800">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base text-white truncate">
                {DELEGATE_DOCUMENT_TITLE}
              </h3>
              <p className="text-xs text-emerald-200/80 truncate">{DELEGATE_DOCUMENT_SUBTITLE}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPdfPreviewPage(1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-emerald-50 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview PDF
            </button>
            <a
              href={DELEGATE_DOCUMENT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-emerald-50 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open File
            </a>
          </div>
        </div>

        {/* Standard Settings Controls */}
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-slate-900">
              <SlidersHorizontal className="w-4 h-4 text-emerald-700" />
              <span className="font-display font-semibold text-sm">
                Standard Merge Settings
              </span>
            </div>
            <button
              type="button"
              onClick={() => onUpdateMergeSettings(DEFAULT_DELEGATE_MERGE_SETTINGS)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-800 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer hover:border-emerald-300 transition-colors">
              <input
                type="checkbox"
                checked={mergeSettings.autoMatchEnabled}
                onChange={(e) =>
                  onUpdateMergeSettings({
                    ...mergeSettings,
                    autoMatchEnabled: e.target.checked,
                  })
                }
                className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <div>
                <div className="text-xs font-semibold text-slate-800">Auto-Match Roster Names</div>
                <div className="text-[11px] text-slate-500">
                  Cross-check Active Roster entries against the 14th NDC list
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer hover:border-emerald-300 transition-colors">
              <input
                type="checkbox"
                checked={mergeSettings.stripHonorifics}
                onChange={(e) =>
                  onUpdateMergeSettings({
                    ...mergeSettings,
                    stripHonorifics: e.target.checked,
                  })
                }
                className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <div>
                <div className="text-xs font-semibold text-slate-800">Ignore Honorific Titles</div>
                <div className="text-[11px] text-slate-500">
                  Match names ignoring Hon., Dr., Amb., Alhaji, Rev., and Mr./Mrs.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer hover:border-emerald-300 transition-colors">
              <input
                type="checkbox"
                checked={mergeSettings.showVerifiedBadges}
                onChange={(e) =>
                  onUpdateMergeSettings({
                    ...mergeSettings,
                    showVerifiedBadges: e.target.checked,
                  })
                }
                className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <div>
                <div className="text-xs font-semibold text-slate-800">Show Verified Labels</div>
                <div className="text-[11px] text-slate-500">
                  Display document category and page citation on matched cards
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer hover:border-emerald-300 transition-colors">
              <input
                type="checkbox"
                checked={mergeSettings.preferDocumentPosition}
                onChange={(e) =>
                  onUpdateMergeSettings({
                    ...mergeSettings,
                    preferDocumentPosition: e.target.checked,
                  })
                }
                className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <div>
                <div className="text-xs font-semibold text-slate-800">Prefer Official Position</div>
                <div className="text-[11px] text-slate-500">
                  Use the conference title when merging or prefilling forms
                </div>
              </div>
            </label>

            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-1.5">
              <label
                htmlFor="merge-default-status"
                className="text-xs font-semibold text-slate-800"
              >
                Default Merge Status
              </label>
              <select
                id="merge-default-status"
                value={mergeSettings.defaultMergeStatus}
                onChange={(e) =>
                  onUpdateMergeSettings({
                    ...mergeSettings,
                    defaultMergeStatus: e.target.value as DelegateStatus,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="active">Active</option>
                <option value="on_field">On Field</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-1.5">
              <label htmlFor="merge-batch-size" className="text-xs font-semibold text-slate-800">
                Batch Merge Size
              </label>
              <select
                id="merge-batch-size"
                value={mergeSettings.batchMergeSize}
                onChange={(e) =>
                  onUpdateMergeSettings({
                    ...mergeSettings,
                    batchMergeSize: Number(e.target.value) as 10 | 20 | 25,
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value={10}>10 delegates per batch</option>
                <option value={20}>20 delegates per batch</option>
                <option value={25}>25 delegates per batch</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Total in Document
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {totalCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">42 PDF pages · 15 categories</div>
        </div>

        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
            Matched in Roster
          </div>
          <div className="font-mono text-2xl font-bold text-emerald-800 tabular-nums mt-1">
            {matchedCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Linked to Firestore profiles</div>
        </div>

        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700">
            Pending Merge
          </div>
          <div className="font-mono text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {pendingCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {pendingInFilter.length.toLocaleString()} in current filter
          </div>
        </div>

        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-4 flex flex-col justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Merge Coverage
            </div>
            <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {coveragePct}%
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden mt-2">
            <div
              className="h-full bg-emerald-700 transition-all duration-300"
              style={{ width: `${Math.min(100, coveragePct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Missing Territories Banner */}
      {territories.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-300 bg-amber-50 text-amber-950 text-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Sierra Leone territory hierarchy is not loaded yet. Merging requires base Region and Zone records.
            </span>
          </div>
          {currentUserRole === 'super_admin' && (
            <button
              type="button"
              disabled={seedingTerritories}
              onClick={handleSeedTerritories}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800 text-white font-semibold hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap"
            >
              {seedingTerritories && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {seedingTerritories ? 'Initializing...' : 'Initialize Territories'}
            </button>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl text-xs font-medium border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-red-50 border-red-300 text-red-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <span>{feedback.message}</span>
              {feedback.isQuota && (
                <div>
                  <a
                    href={QUOTA_UPGRADE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold text-red-900 hover:text-red-700"
                  >
                    Open Firebase Database Quota Settings
                  </a>
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="p-1 rounded hover:bg-black/5 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter & Batch Action Bar */}
      <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => handleFilterChange(() => setSearch(e.target.value))}
              placeholder="Search name, position, district, or constituency..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => handleFilterChange(() => setCategoryFilter(e.target.value))}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 max-w-[220px]"
          >
            <option value="">All Categories (15)</option>
            {DELEGATE_LIST_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={regionFilter}
            onChange={(e) =>
              handleFilterChange(() => {
                setRegionFilter(e.target.value);
                setDistrictFilter('');
              })
            }
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">All Regions</option>
            {SLPP_14TH_REGIONS.map((reg) => (
              <option key={reg} value={reg}>
                {reg}
              </option>
            ))}
          </select>

          <select
            value={districtFilter}
            onChange={(e) => handleFilterChange(() => setDistrictFilter(e.target.value))}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 max-w-[180px]"
          >
            <option value="">All Districts</option>
            {availableDistricts.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </select>

          <select
            value={mergeStatusFilter}
            onChange={(e) =>
              handleFilterChange(() =>
                setMergeStatusFilter(e.target.value as 'all' | 'pending' | 'matched')
              )
            }
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Merge</option>
            <option value="matched">Matched in Roster</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="text-xs text-slate-600 font-mono tabular-nums">
            Showing {filteredEntries.length.toLocaleString()} official entries ·{' '}
            {pendingInFilter.length.toLocaleString()} pending
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mergeAllRunning ? (
              <button
                type="button"
                onClick={() => {
                  stopMergeRef.current = true;
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop Merge
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={batchMerging || batchButtonCount === 0}
                  onClick={handleBatchMerge}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  {batchMerging ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <GitMerge className="w-3.5 h-3.5" />
                  )}
                  {batchButtonCount > 0 ? `Next Batch (${batchButtonCount})` : 'Batch Complete'}
                </button>

                <button
                  type="button"
                  disabled={batchMerging || pendingInFilter.length === 0}
                  onClick={handleMergeAll}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-400 text-[#052E16] text-xs font-bold hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <GitMerge className="w-3.5 h-3.5" />
                  {pendingInFilter.length > 0
                    ? `Merge All Pending (${pendingInFilter.length.toLocaleString()})`
                    : 'All Delegates Merged'}
                </button>
              </>
            )}
          </div>
        </div>

        {mergeProgress && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-2 font-semibold text-emerald-900">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                <span>
                  Merging batch {mergeProgress.chunkIndex} of {mergeProgress.totalChunks}...
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                {mergeProgress.processed.toLocaleString()} / {mergeProgress.total.toLocaleString()}{' '}
                processed · {mergeProgress.mergedTotal.toLocaleString()} merged ·{' '}
                {mergeProgress.skippedTotal.toLocaleString()} skipped
                {mergeProgress.failedTotal > 0
                  ? ` · ${mergeProgress.failedTotal.toLocaleString()} failed`
                  : ''}{' '}
                ({progressPct}%)
              </div>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-emerald-700 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Paginated Official List Table */}
      <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wide text-[11px]">
              <tr>
                <th className="py-3 px-4 font-semibold">Delegate</th>
                <th className="py-3 px-3 font-semibold">Position</th>
                <th className="py-3 px-3 font-semibold">Category &amp; Page</th>
                <th className="py-3 px-3 font-semibold">Region / District</th>
                <th className="py-3 px-3 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageEntries.map((entry) => {
                const matched = getMatchedDelegate(entry);
                const isBusy = mergingId === entry.id || batchMerging;

                return (
                  <tr key={entry.id} className="hover:bg-emerald-50/40 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{entry.fullName}</div>
                      {matched && matched.fullName !== entry.fullName && (
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          Linked to: {matched.fullName}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 text-slate-700">{entry.position}</td>

                    <td className="py-3 px-3">
                      <div className="text-slate-700 font-medium">{entry.category}</div>
                      <button
                        type="button"
                        onClick={() => setPdfPreviewPage(entry.page)}
                        className="font-mono text-[11px] text-emerald-700 hover:text-emerald-900 hover:underline tabular-nums mt-0.5"
                      >
                        PDF p.{entry.page}
                      </button>
                    </td>

                    <td className="py-3 px-3">
                      <div className="text-slate-800">{entry.region}</div>
                      <div className="text-[11px] text-slate-500">
                        {entry.district}
                        {entry.constituency && entry.constituency !== entry.district
                          ? ` · ${entry.constituency}`
                          : ''}
                      </div>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {matched ? (
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Matched
                        </span>
                      ) : (
                        <span className="text-amber-700 font-semibold">Pending</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {!matched && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSingleMerge(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-800 text-white font-semibold hover:bg-emerald-900 disabled:opacity-50 transition-colors"
                          >
                            {mergingId === entry.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <GitMerge className="w-3 h-3" />
                            )}
                            Merge
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onPrefillDelegate(entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-100 text-slate-700 hover:bg-emerald-100 hover:text-emerald-950 font-semibold transition-colors"
                        >
                          <UserPlus className="w-3 h-3" />
                          Prefill
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {pageEntries.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-slate-500">
                    No official conference entries match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="font-mono text-slate-600 tabular-nums">
            Page {safePage} of {totalPages}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 transition-colors"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Inline PDF Source Preview Modal */}
      {pdfPreviewPage !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#03190c]/85 backdrop-blur-sm">
          <div className="w-full max-w-5xl h-[86vh] bg-white text-slate-900 rounded-2xl border border-emerald-200 shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-[#052E16] text-emerald-50 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-base truncate">
                  {DELEGATE_DOCUMENT_TITLE} — Page {pdfPreviewPage}
                </h3>
                <p className="text-[11px] text-emerald-200/80 truncate">
                  {DELEGATE_DOCUMENT_SUBTITLE}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`${DELEGATE_DOCUMENT_URL}#page=${pdfPreviewPage}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-emerald-50 text-xs font-semibold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in Tab
                </a>
                <button
                  type="button"
                  onClick={() => setPdfPreviewPage(null)}
                  aria-label="Close PDF preview"
                  className="p-2 rounded-lg text-emerald-200 hover:bg-emerald-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              title={`${DELEGATE_DOCUMENT_TITLE} PDF Viewer`}
              src={`${DELEGATE_DOCUMENT_URL}#page=${pdfPreviewPage}`}
              className="w-full flex-1 border-0 bg-slate-100"
            />
          </div>
        </div>
      )}

      {/* Floating Feedback Toast (always visible even when scrolled down table) */}
      {feedback && (
        <div
          className={`fixed bottom-16 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-40 sm:max-w-md flex items-start justify-between gap-3 px-4 py-3 rounded-xl shadow-2xl border text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-[#042411] border-amber-400/70 text-emerald-50'
              : 'bg-red-950 border-red-500/70 text-red-100'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
            )}
            <span className="leading-snug">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="p-0.5 rounded hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
