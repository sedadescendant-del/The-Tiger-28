import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  GitMerge,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { OfficialDelegateMergePanel } from './OfficialDelegateMergePanel';
import {
  SLPP_14TH_DELEGATE_LIST,
  inferDelegateSex,
  normalizeDelegateName,
  resolveTerritoryForOfficialEntry,
  type DelegateMergeSettings,
  type OfficialDelegateEntry,
} from '../data/slpp14thDelegates';
import {
  createOfficialMatchLookup,
  loadDelegateMergeSettings,
  saveDelegateMergeSettings,
} from '../lib/delegateInsights';
import {
  createOrUpdateDelegate,
  fetchDelegatePrivateContact,
  removeDelegate,
} from '../lib/campaignService';
import type {
  DelegateRecord,
  DelegateSex,
  DelegateStatus,
  TerritoryUnit,
  UserRole,
} from '../types/campaign';

interface Props {
  delegates: DelegateRecord[];
  allDelegates?: DelegateRecord[];
  territories: TerritoryUnit[];
  currentUserUid: string;
  currentUserRole: UserRole;
  viewerIds: string[];
  mergeSettings?: DelegateMergeSettings;
  onUpdateMergeSettings?: (next: DelegateMergeSettings) => void;
  subTab?: 'roster' | 'merge';
  onChangeSubTab?: (tab: 'roster' | 'merge') => void;
  onAudit: (action: string, summary: string) => Promise<void>;
  onExportPdf: (enriched: DelegateRecord[]) => void;
  onExportExcel: (enriched: DelegateRecord[]) => void;
}

const PRESET_PORTRAITS = [
  '/src/assets/images/delegate_portrait_1_1795948656857.jpg',
  '/src/assets/images/delegate_portrait_2_1795948657063.jpg',
  '/src/assets/images/delegate_portrait_3_1795948658056.jpg',
];

export const DelegatesManager: React.FC<Props> = ({
  delegates,
  allDelegates,
  territories,
  currentUserUid,
  currentUserRole,
  viewerIds,
  mergeSettings: controlledMergeSettings,
  onUpdateMergeSettings: controlledUpdateMergeSettings,
  subTab: controlledSubTab,
  onChangeSubTab: controlledChangeSubTab,
  onAudit,
  onExportPdf,
  onExportExcel,
}) => {
  const [localSubTab, setLocalSubTab] = useState<'roster' | 'merge'>('roster');
  const [localMergeSettings, setLocalMergeSettings] = useState<DelegateMergeSettings>(
    loadDelegateMergeSettings
  );
  const activeSubTab = controlledSubTab ?? localSubTab;
  const setActiveSubTab = (tab: 'roster' | 'merge') => {
    if (controlledChangeSubTab) {
      controlledChangeSubTab(tab);
    } else {
      setLocalSubTab(tab);
    }
  };
  const mergeSettings = controlledMergeSettings ?? localMergeSettings;
  const handleUpdateMergeSettings = (next: DelegateMergeSettings) => {
    if (controlledUpdateMergeSettings) {
      controlledUpdateMergeSettings(next);
    } else {
      setLocalMergeSettings(next);
      saveDelegateMergeSettings(next);
    }
  };
  const rosterForGlobalMatch = allDelegates ?? delegates;

  const [search, setSearch] = useState('');
  const [sexFilter, setSexFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [contactCache, setContactCache] = useState<
    Record<string, { telephone: string; address: string }>
  >({});
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Modal Form State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [position, setPosition] = useState('Zone Mobilizer');
  const [sex, setSex] = useState<DelegateSex>('Female');
  const [pictureUrl, setPictureUrl] = useState(PRESET_PORTRAITS[0]);
  const [telephone, setTelephone] = useState('');
  const [address, setAddress] = useState('');
  const [status, setStatus] = useState<DelegateStatus>('active');
  const [regionId, setRegionId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [constituentId, setConstituentId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Load private telephone & address for visible delegates
  useEffect(() => {
    let active = true;
    delegates.forEach((d) => {
      if (contactCache[d.id]) return;
      if (
        currentUserRole === 'super_admin' ||
        currentUserRole === 'coordinator' ||
        d.ownerId === currentUserUid
      ) {
        fetchDelegatePrivateContact(d.id)
          .then((contact) => {
            if (active && contact) {
              setContactCache((prev) => ({ ...prev, [d.id]: contact }));
            }
          })
          .catch(() => {
            // Permission restricted for non-owner
          });
      }
    });
    return () => {
      active = false;
    };
  }, [delegates, currentUserRole, currentUserUid, contactCache]);

  const enrichedDelegates: DelegateRecord[] = delegates.map((d) => ({
    ...d,
    telephone: contactCache[d.id]?.telephone || d.telephone || 'Protected',
    address: contactCache[d.id]?.address || d.address || 'Protected',
  }));

  const filtered = enrichedDelegates.filter((d) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      d.fullName.toLowerCase().includes(q) ||
      d.position.toLowerCase().includes(q) ||
      d.territoryPath.toLowerCase().includes(q) ||
      (d.telephone || '').toLowerCase().includes(q);
    const matchesSex = !sexFilter || d.sex === sexFilter;
    const matchesStatus = !statusFilter || d.status === statusFilter;
    return matchesSearch && matchesSex && matchesStatus;
  });

  const regions = territories.filter((t) => t.level === 'region');
  const districts = territories.filter((t) => t.level === 'district' && t.regionId === regionId);
  const constituents = territories.filter(
    (t) => t.level === 'constituent' && t.districtId === districtId
  );
  const sections = territories.filter(
    (t) => t.level === 'section' && t.constituentId === constituentId
  );
  const zones = territories.filter((t) => t.level === 'zone' && t.sectionId === sectionId);

  const openCreateModal = () => {
    const defReg = regions[0]?.id || '';
    const defDist = territories.find((t) => t.level === 'district' && t.regionId === defReg)?.id || '';
    const defCon =
      territories.find((t) => t.level === 'constituent' && t.districtId === defDist)?.id || '';
    const defSec =
      territories.find((t) => t.level === 'section' && t.constituentId === defCon)?.id || '';
    const defZone = territories.find((t) => t.level === 'zone' && t.sectionId === defSec)?.id || '';

    setEditingId(null);
    setFullName('');
    setPosition('Zone Mobilizer');
    setSex('Female');
    setPictureUrl(PRESET_PORTRAITS[0]);
    setTelephone('');
    setAddress('');
    setStatus('active');
    setRegionId(defReg);
    setDistrictId(defDist);
    setConstituentId(defCon);
    setSectionId(defSec);
    setZoneId(defZone);
    setFormError('');
    setModalOpen(true);
  };

  const matchLookup = useMemo(
    () => createOfficialMatchLookup(rosterForGlobalMatch, mergeSettings),
    [rosterForGlobalMatch, mergeSettings]
  );

  const getOfficialMatch = (d: DelegateRecord): OfficialDelegateEntry | undefined =>
    matchLookup.getOfficialMatchForDelegate(d);

  const matchedOfficialCount = matchLookup.matchedOfficialCount;

  const modalOfficialMatch = useMemo(() => {
    if (!modalOpen || editingId || !mergeSettings.autoMatchEnabled) return undefined;
    if (normalizeDelegateName(fullName, mergeSettings.stripHonorifics).length < 3) return undefined;
    return matchLookup.getOfficialMatchForName(fullName);
  }, [modalOpen, editingId, fullName, matchLookup, mergeSettings.autoMatchEnabled, mergeSettings.stripHonorifics]);

  const applyOfficialEntryToForm = (entry: OfficialDelegateEntry) => {
    if (mergeSettings.preferDocumentPosition) {
      setPosition(entry.position.slice(0, 80));
    }
    setSex(inferDelegateSex(entry.position, entry.fullName));
    const resolved = resolveTerritoryForOfficialEntry(entry, territories);
    if (resolved) {
      setRegionId(resolved.regionId);
      setDistrictId(resolved.districtId);
      setConstituentId(resolved.constituentId);
      setSectionId(resolved.sectionId);
      setZoneId(resolved.zoneId);
    }
    if (!telephone.trim()) {
      setTelephone('Pending (+232)');
    }
    if (!address.trim()) {
      setAddress(`${entry.district} — 14th NDC p.${entry.page}`);
    }
  };

  const openPrefilledModal = (entry: OfficialDelegateEntry) => {
    const resolved = resolveTerritoryForOfficialEntry(entry, territories);
    const defReg = resolved?.regionId || regions[0]?.id || '';
    const defDist =
      resolved?.districtId ||
      territories.find((t) => t.level === 'district' && t.regionId === defReg)?.id ||
      '';
    const defCon =
      resolved?.constituentId ||
      territories.find((t) => t.level === 'constituent' && t.districtId === defDist)?.id ||
      '';
    const defSec =
      resolved?.sectionId ||
      territories.find((t) => t.level === 'section' && t.constituentId === defCon)?.id ||
      '';
    const defZone =
      resolved?.zoneId ||
      territories.find((t) => t.level === 'zone' && t.sectionId === defSec)?.id ||
      '';

    setEditingId(null);
    setFullName(entry.fullName);
    setPosition(
      (mergeSettings.preferDocumentPosition ? entry.position : entry.category).slice(0, 80)
    );
    setSex(inferDelegateSex(entry.position, entry.fullName));
    setPictureUrl(PRESET_PORTRAITS[0]);
    setTelephone('Pending (+232)');
    setAddress(`${entry.district} — 14th NDC p.${entry.page}`);
    setStatus(mergeSettings.defaultMergeStatus);
    setRegionId(defReg);
    setDistrictId(defDist);
    setConstituentId(defCon);
    setSectionId(defSec);
    setZoneId(defZone);
    setFormError('');
    setModalOpen(true);
  };

  const handleMergeComplete = (
    contacts: Record<string, { telephone: string; address: string }>
  ) => {
    setContactCache((prev) => ({ ...prev, ...contacts }));
  };

  const openEditModal = (d: DelegateRecord) => {
    setEditingId(d.id);
    setFullName(d.fullName);
    setPosition(d.position);
    setSex(d.sex);
    setPictureUrl(d.pictureUrl);
    setTelephone(contactCache[d.id]?.telephone || '');
    setAddress(contactCache[d.id]?.address || '');
    setStatus(d.status);
    setRegionId(d.regionId);
    setDistrictId(d.districtId);
    setConstituentId(d.constituentId);
    setSectionId(d.sectionId);
    setZoneId(d.zoneId);
    setFormError('');
    setModalOpen(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSize = 280;
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPictureUrl(canvas.toDataURL('image/jpeg', 0.8));
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!regionId || !districtId || !constituentId || !sectionId || !zoneId) {
      setFormError('Please select the full 5-tier territory path down to Zone.');
      return;
    }

    const rName = territories.find((t) => t.id === regionId)?.name || '';
    const dName = territories.find((t) => t.id === districtId)?.name || '';
    const cName = territories.find((t) => t.id === constituentId)?.name || '';
    const sName = territories.find((t) => t.id === sectionId)?.name || '';
    const zUnit = territories.find((t) => t.id === zoneId);
    const territoryPath = `${rName} / ${dName} / ${cName} / ${sName} / ${zUnit?.name || ''}`;

    setSaving(true);
    try {
      const existing = delegates.find((x) => x.id === editingId);
      const savedId = await createOrUpdateDelegate({
        id: editingId || undefined,
        fullName,
        position,
        sex,
        pictureUrl,
        telephone,
        address,
        regionId,
        districtId,
        constituentId,
        sectionId,
        zoneId,
        territoryPath,
        lat: existing?.lat ?? zUnit?.lat ?? 8.4657,
        lng: existing?.lng ?? zUnit?.lng ?? -13.2317,
        status,
        ownerId: existing?.ownerId || currentUserUid,
        viewerIds: Array.from(new Set([currentUserUid, ...viewerIds])).slice(0, 10),
      });
      setContactCache((prev) => ({
        ...prev,
        [savedId]: { telephone: telephone.trim(), address: address.trim() },
      }));
      await onAudit(
        editingId ? 'DELEGATE_UPDATED' : 'DELEGATE_REGISTERED',
        `${editingId ? 'Updated' : 'Registered'} delegate ${fullName} (${position}) in ${zUnit?.name || 'Zone'}.`
      );
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save delegate.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (d: DelegateRecord) => {
    await removeDelegate(d.id);
    await onAudit('DELEGATE_REMOVED', `Removed delegate profile: ${d.fullName}.`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white tracking-tight">
            Grassroots Delegates & Volunteers
          </h2>
          <p className="text-sm text-emerald-200/80">
            Verified roster with encrypted contact isolation and 5-tier zone assignments
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onExportPdf(filtered)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-emerald-950 text-xs font-semibold hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4 text-emerald-700" />
            PDF Roster
          </button>
          <button
            type="button"
            onClick={() => onExportExcel(filtered)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-emerald-950 text-xs font-semibold hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            Excel Sheet
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-400 text-[#052E16] text-xs font-bold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Register Delegate
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-emerald-800/80 pb-3">
        <button
          type="button"
          onClick={() => setActiveSubTab('roster')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            activeSubTab === 'roster'
              ? 'bg-amber-400 text-[#052E16]'
              : 'bg-emerald-900/60 text-emerald-100 hover:bg-emerald-800/80'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Active Roster
          <span className="font-mono tabular-nums opacity-80">({delegates.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('merge')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            activeSubTab === 'merge'
              ? 'bg-amber-400 text-[#052E16]'
              : 'bg-emerald-900/60 text-emerald-100 hover:bg-emerald-800/80'
          }`}
        >
          <GitMerge className="w-3.5 h-3.5" />
          14th Delegate List (Merge)
          <span className="font-mono tabular-nums opacity-80">
            ({matchedOfficialCount}/{SLPP_14TH_DELEGATE_LIST.length})
          </span>
        </button>
      </div>

      {activeSubTab === 'merge' ? (
        <OfficialDelegateMergePanel
          delegates={rosterForGlobalMatch}
          territories={territories}
          currentUserUid={currentUserUid}
          viewerIds={viewerIds}
          defaultPictureUrl={PRESET_PORTRAITS[0]}
          mergeSettings={mergeSettings}
          onUpdateMergeSettings={handleUpdateMergeSettings}
          onPrefillDelegate={openPrefilledModal}
          onMergeComplete={handleMergeComplete}
          onAudit={onAudit}
        />
      ) : (
        <>
          {/* Search & Filters */}
          <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search full name, position, phone, or zone..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <select
              value={sexFilter}
              onChange={(e) => setSexFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="">All Sexes</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="">All Statuses</option>
              <option value="on_field">On Field</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {/* Delegate Directory Grid / Table */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((d) => {
              const officialMatch = getOfficialMatch(d);
              return (
                <div
                  key={d.id}
                  className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-emerald-950 border border-emerald-200 shrink-0 flex items-center justify-center">
                      {!brokenImages[d.id] && d.pictureUrl ? (
                        <img
                          src={d.pictureUrl}
                          alt={`${d.fullName} portrait`}
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenImages((prev) => ({ ...prev, [d.id]: true }))}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-7 h-7 text-emerald-200" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-display font-bold text-base text-slate-900 truncate">
                        {d.fullName}
                      </h3>
                      <p className="text-xs font-medium text-emerald-800 truncate">{d.position}</p>
                      <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                        <span>{d.sex}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{d.status.replace('_', ' ')}</span>
                      </div>
                      {officialMatch && mergeSettings.showVerifiedBadges && (
                        <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            14th NDC · {officialMatch.category} (p.{officialMatch.page})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-700 pt-3 border-t border-slate-100">
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>{d.telephone}</span>
                    </div>
                    <p className="text-slate-600 line-clamp-1">{d.address}</p>
                    <p className="text-[11px] text-slate-500 leading-snug">{d.territoryPath}</p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {d.lat.toFixed(4)}, {d.lng.toFixed(4)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {(currentUserRole === 'super_admin' ||
                        currentUserRole === 'coordinator' ||
                        d.ownerId === currentUserUid) && (
                        <button
                          type="button"
                          onClick={() => openEditModal(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 font-medium transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      )}
                      {currentUserRole === 'super_admin' && (
                        <button
                          type="button"
                          onClick={() => handleDelete(d)}
                          aria-label={`Remove ${d.fullName}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {filtered.length === 0 && (
              <div className="col-span-full bg-white text-slate-900 rounded-xl border border-emerald-200 p-10 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700">
                  No delegates match your current search or territory filter.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Register First Delegate
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('merge')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-400 text-[#052E16] text-xs font-bold hover:bg-amber-300 transition-colors"
                  >
                    <GitMerge className="w-4 h-4" />
                    Merge from 14th List
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#03190c]/85 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-2xl bg-white text-slate-900 rounded-2xl border border-emerald-200 shadow-2xl overflow-hidden my-8">
            <div className="bg-[#052E16] text-emerald-50 px-6 py-4 flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                {editingId ? 'Update Delegate Profile' : 'Register Grassroots Delegate'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-emerald-200 hover:bg-emerald-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {formError}
                </div>
              )}

              {modalOfficialMatch && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-emerald-900 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="truncate">
                      Found on 14th NDC List:{' '}
                      <strong>{modalOfficialMatch.position}</strong> ({modalOfficialMatch.district}, p.
                      {modalOfficialMatch.page})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyOfficialEntryToForm(modalOfficialMatch)}
                    className="px-2.5 py-1 rounded-md bg-emerald-800 text-white font-semibold hover:bg-emerald-900 shrink-0"
                  >
                    Apply Details
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Mohamed Koroma"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Campaign Position
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    placeholder="e.g., Zone Mobilizer"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Sex</label>
                  <select
                    value={sex}
                    onChange={(e) => setSex(e.target.value as DelegateSex)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Field Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as DelegateStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="active">Active</option>
                    <option value="on_field">On Field</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telephone Number
                  </label>
                  <input
                    type="tel"
                    required
                    minLength={5}
                    maxLength={40}
                    value={telephone}
                    onChange={(e) => setTelephone(e.target.value)}
                    placeholder="+232 76 000 000"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Residential / Duty Address
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={240}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House No., Street, Ward"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {/* Picture Upload & Presets */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={pictureUrl}
                      alt="Selected delegate preview"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-cover border border-slate-300"
                    />
                    <div>
                      <div className="text-xs font-semibold text-slate-800">Delegate Picture</div>
                      <div className="text-[11px] text-slate-500">
                        Upload portrait or choose verified campaign avatar
                      </div>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  {PRESET_PORTRAITS.map((p, idx) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPictureUrl(p)}
                      className={`rounded-lg overflow-hidden border-2 transition-all ${
                        pictureUrl === p ? 'border-emerald-700 scale-105' : 'border-transparent opacity-75'
                      }`}
                    >
                      <img
                        src={p}
                        alt={`Preset portrait ${idx + 1}`}
                        className="w-10 h-10 object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* 5-Tier Territory Assignment */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">
                  5-Tier Territory Assignment
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <select
                    required
                    value={regionId}
                    onChange={(e) => {
                      const nextReg = e.target.value;
                      setRegionId(nextReg);
                      setDistrictId('');
                      setConstituentId('');
                      setSectionId('');
                      setZoneId('');
                    }}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="">Select Region</option>
                    {regions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>

                  <select
                    required
                    value={districtId}
                    onChange={(e) => {
                      setDistrictId(e.target.value);
                      setConstituentId('');
                      setSectionId('');
                      setZoneId('');
                    }}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="">Select District</option>
                    {districts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>

                  <select
                    required
                    value={constituentId}
                    onChange={(e) => {
                      setConstituentId(e.target.value);
                      setSectionId('');
                      setZoneId('');
                    }}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="">Select Constituent</option>
                    {constituents.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  <select
                    required
                    value={sectionId}
                    onChange={(e) => {
                      setSectionId(e.target.value);
                      setZoneId('');
                    }}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="">Select Section</option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>

                  <select
                    required
                    value={zoneId}
                    onChange={(e) => setZoneId(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg sm:col-span-2"
                  >
                    <option value="">Select Zone</option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Register Delegate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
