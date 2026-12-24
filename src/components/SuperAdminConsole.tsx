import React, { useState } from 'react';
import {
  CheckCircle2,
  FileLock2,
  Fingerprint,
  GitMerge,
  Layers,
  Plus,
  Save,
  Settings,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import {
  adminUpdateUserRoleAndStatus,
  createTerritoryUnit,
  deleteTerritoryUnit,
  updateCampaignSettings,
} from '../lib/campaignService';
import type { DelegateMergeSettings } from '../data/slpp14thDelegates';
import type { OfficialMatchLookup } from '../lib/delegateInsights';
import {
  buildDelegateTerritoryHierarchy,
  countNationalDelegatesForArea,
  findNationalDelegateByName,
  formatTerritoryDisplayName,
  formatTerritoryLevelLabel,
  getEntryDisplayCategory,
  summarizeNationalDelegates,
  type CommitteeEntryRecord,
  type DelegateTerritoryHierarchy,
  type NationalDelegatesSummary,
} from '../lib/nationalDelegates';
import { formatTimestamp } from '../lib/firebase';
import type {
  AuditLogEntry,
  CampaignSettings,
  CurrencyCode,
  DelegateRecord,
  DelegateStatus,
  TerritoryLevel,
  TerritoryUnit,
  UserAccount,
  UserRole,
  UserStatus,
} from '../types/campaign';

interface Props {
  users: UserAccount[];
  delegates?: DelegateRecord[];
  nationalDelegates?: CommitteeEntryRecord[];
  nationalSummary?: NationalDelegatesSummary;
  territories: TerritoryUnit[];
  hierarchy?: DelegateTerritoryHierarchy;
  auditLogs: AuditLogEntry[];
  settings: CampaignSettings;
  currentUserUid: string;
  unexportedLogCount: number;
  pdfEncryptionPassword: string;
  matchLookup?: OfficialMatchLookup;
  mergeSettings?: DelegateMergeSettings;
  onUpdateMergeSettings?: (next: DelegateMergeSettings) => void;
  onOpenDelegatesMerge?: () => void;
  onChangePdfEncryptionPassword: (next: string) => void;
  onManualEncryptedLogExport: () => Promise<void>;
  requireBiometricCheck: (actionLabel: string, onVerified: () => Promise<void>) => void;
  onAudit: (action: string, summary: string, category?: 'territory' | 'settings' | 'auth') => Promise<void>;
}

type AdminTab = 'users' | 'territories' | 'settings' | 'logs';

export const SuperAdminConsole: React.FC<Props> = ({
  users,
  delegates = [],
  nationalDelegates = [],
  nationalSummary,
  territories,
  hierarchy,
  auditLogs,
  settings,
  currentUserUid,
  unexportedLogCount,
  pdfEncryptionPassword,
  matchLookup,
  mergeSettings,
  onUpdateMergeSettings,
  onOpenDelegatesMerge,
  onChangePdfEncryptionPassword,
  onManualEncryptedLogExport,
  requireBiometricCheck,
  onAudit,
}) => {
  const [tab, setTab] = useState<AdminTab>('users');
  const [hierarchyView, setHierarchyView] = useState<'delegate_db' | 'firestore'>('delegate_db');
  const [hierarchyLevelFilter, setHierarchyLevelFilter] = useState<TerritoryLevel | 'all'>('all');
  const resolvedNationalSummary =
    nationalSummary ?? summarizeNationalDelegates(nationalDelegates);
  const resolvedHierarchy =
    hierarchy ?? buildDelegateTerritoryHierarchy(nationalDelegates, territories);

  // Territory Builder State
  const [level, setLevel] = useState<TerritoryLevel>('zone');
  const [tName, setTName] = useState('');
  const [tCode, setTCode] = useState('');
  const [tRegionId, setTRegionId] = useState('');
  const [tDistrictId, setTDistrictId] = useState('');
  const [tConstituentId, setTConstituentId] = useState('');
  const [tSectionId, setTSectionId] = useState('');
  const [tLat, setTLat] = useState('8.4657');
  const [tLng, setTLng] = useState('-13.2317');
  const [tTarget, setTTarget] = useState('50');
  const [tError, setTError] = useState('');
  const [tBusy, setTBusy] = useState(false);

  // Settings State
  const [campaignName, setCampaignName] = useState(settings.campaignName);
  const [flagBearerName, setFlagBearerName] = useState(settings.flagBearerName);
  const [slogan, setSlogan] = useState(settings.slogan);
  const [fundraisingGoal, setFundraisingGoal] = useState(String(settings.fundraisingGoal));
  const [defaultCurrency, setDefaultCurrency] = useState<CurrencyCode>(settings.defaultCurrency);
  const [autoExportThreshold, setAutoExportThreshold] = useState(
    String(settings.autoExportLogThreshold)
  );
  const [requireBiometricForSensitive, setRequireBiometricForSensitive] = useState(
    settings.requireBiometricForSensitive
  );
  const [requireBiometricUnlock, setRequireBiometricUnlock] = useState(
    settings.requireBiometricUnlock
  );
  const [settingsMsg, setSettingsMsg] = useState('');
  const [exportBusy, setExportBusy] = useState(false);

  const regions = resolvedHierarchy.regions;
  const districts = resolvedHierarchy.districts.filter(
    (d) => !tRegionId || d.regionId === tRegionId
  );
  const constituents = resolvedHierarchy.constituents.filter(
    (c) => !tDistrictId || c.districtId === tDistrictId
  );
  const wards = resolvedHierarchy.wards.filter(
    (w) => !tConstituentId || w.constituentId === tConstituentId
  );

  const handleRoleUpdate = (u: UserAccount, nextRole: UserRole, nextStatus: UserStatus) => {
    requireBiometricCheck(`Change role/status for ${u.displayName}`, async () => {
      await adminUpdateUserRoleAndStatus({
        targetUid: u.uid,
        role: nextRole,
        status: nextStatus,
        adminUid: currentUserUid,
      });
      await onAudit(
        'USER_ACCESS_UPDATED',
        `Updated ${u.displayName} role to ${nextRole} (${nextStatus}).`,
        'auth'
      );
    });
  };

  const handleCreateTerritory = async (e: React.FormEvent) => {
    e.preventDefault();
    setTError('');
    const latNum = Number(tLat);
    const lngNum = Number(tLng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      setTError('Enter valid numeric latitude and longitude.');
      return;
    }

    let parentId: string | undefined;
    if (level === 'district') parentId = tRegionId;
    if (level === 'constituent') parentId = tDistrictId;
    if (level === 'section') parentId = tConstituentId;
    if (level === 'zone') parentId = tSectionId;

    const levelLabel = formatTerritoryLevelLabel(level);
    if (level !== 'region' && !parentId) {
      setTError(`Please select the parent unit for this ${levelLabel.toLowerCase()}.`);
      return;
    }

    setTBusy(true);
    try {
      await createTerritoryUnit({
        level,
        name: tName,
        code: tCode,
        parentId,
        regionId: level === 'region' ? undefined : tRegionId || undefined,
        districtId:
          level === 'constituent' || level === 'section' || level === 'zone'
            ? tDistrictId || undefined
            : undefined,
        constituentId:
          level === 'section' || level === 'zone' ? tConstituentId || undefined : undefined,
        sectionId: level === 'zone' ? tSectionId || undefined : undefined,
        lat: latNum,
        lng: lngNum,
        targetVolunteers: Number(tTarget) || 0,
        createdBy: currentUserUid,
      });
      await onAudit('TERRITORY_ADDED', `Created ${levelLabel} "${tName}" (${tCode}).`, 'territory');
      setTName('');
      setTCode('');
    } catch (err) {
      setTError(err instanceof Error ? err.message : 'Unable to create territory unit.');
    } finally {
      setTBusy(false);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg('');
    requireBiometricCheck('Update system-wide campaign settings', async () => {
      await updateCampaignSettings({
        campaignName: campaignName.trim(),
        flagBearerName: flagBearerName.trim(),
        slogan: slogan.trim(),
        fundraisingGoal: Math.max(0, Number(fundraisingGoal) || 0),
        defaultCurrency,
        autoExportLogThreshold: Math.min(100, Math.max(3, Number(autoExportThreshold) || 10)),
        requireBiometricForSensitive,
        requireBiometricUnlock,
        updatedBy: currentUserUid,
      });
      await onAudit(
        'SYSTEM_SETTINGS_SAVED',
        'Updated global AK 28 campaign settings and security thresholds.',
        'settings'
      );
      setSettingsMsg('System-wide settings saved and broadcast to all terminals.');
    });
  };

  const handleManualExport = async () => {
    setExportBusy(true);
    try {
      await onManualEncryptedLogExport();
    } finally {
      setExportBusy(false);
    }
  };

  const thresholdPct = Math.min(
    100,
    Math.round((unexportedLogCount / Math.max(1, settings.autoExportLogThreshold)) * 100)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white tracking-tight">
            Super Admin Command & Governance
          </h2>
          <p className="text-sm text-emerald-200/80">
            Full authority over user RBAC, 5-tier territorial divisions, security policies, and encrypted audit PDFs
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-emerald-950/80 border border-emerald-700/60 rounded-lg overflow-x-auto">
          {[
            { id: 'users', label: 'Users & Roles', icon: Users },
            { id: 'territories', label: 'Territories', icon: Layers },
            { id: 'settings', label: 'System Settings', icon: Settings },
            { id: 'logs', label: 'Encrypted Logs', icon: FileLock2 },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as AdminTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-white text-emerald-950'
                    : 'text-emerald-200 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab 1: Users & Roles */}
      {tab === 'users' && (
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-base text-slate-900">
                User Access Control ({users.length})
              </h3>
              <p className="text-xs text-slate-500">
                Assign Super Admin, Regional Coordinator, or Grassroots Delegate permissions
              </p>
            </div>
            <Shield className="w-5 h-5 text-emerald-700" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-emerald-950 text-emerald-50 text-xs font-semibold">
                  <th className="py-3 px-4">Officer Name</th>
                  <th className="py-3 px-4">Username</th>
                  <th className="py-3 px-4">Biometric Security</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Account Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {users.map((u) => {
                  const isSelf = u.uid === currentUserUid;
                  const officialMatch = matchLookup?.getOfficialMatchForName(u.displayName);
                  const rosterMatch = !officialMatch
                    ? matchLookup?.getRosterMatchForName(u.displayName)
                    : undefined;
                  const nationalMatch = !officialMatch && !rosterMatch
                    ? findNationalDelegateByName(nationalDelegates, u.displayName)
                    : undefined;
                  return (
                    <tr key={u.uid} className="hover:bg-emerald-50/40">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {u.displayName}{' '}
                          {isSelf && <span className="text-emerald-700">(You)</span>}
                        </div>
                        {officialMatch && (
                          <div className="text-[11px] font-semibold text-emerald-700 mt-0.5 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            14th NDC · {officialMatch.category} (p.{officialMatch.page})
                          </div>
                        )}
                        {rosterMatch && (
                          <div className="text-[11px] text-emerald-700 mt-0.5">
                            Roster Delegate · {rosterMatch.position}
                          </div>
                        )}
                        {nationalMatch && (
                          <div className="text-[11px] text-emerald-700 mt-0.5">
                            National Delegate · {getEntryDisplayCategory(nationalMatch)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                        {u.username || `${u.uid.slice(0, 12)}...`}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                          <Fingerprint
                            className={`w-3.5 h-3.5 ${
                              u.biometricEnrolled ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                          {u.biometricEnrolled
                            ? u.biometricType === 'webauthn'
                              ? 'WebAuthn Enrolled'
                              : 'Passkey Enrolled'
                            : 'Not Enrolled'}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) =>
                            handleRoleUpdate(u, e.target.value as UserRole, u.status)
                          }
                          className="px-2.5 py-1.5 border border-slate-300 rounded-md text-xs bg-white disabled:opacity-60"
                        >
                          <option value="super_admin">Super Admin</option>
                          <option value="coordinator">Coordinator</option>
                          <option value="delegate">Delegate</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          disabled={isSelf}
                          value={u.status}
                          onChange={(e) =>
                            handleRoleUpdate(u, u.role, e.target.value as UserStatus)
                          }
                          className="px-2.5 py-1.5 border border-slate-300 rounded-md text-xs bg-white disabled:opacity-60"
                        >
                          <option value="active">Active</option>
                          <option value="suspended">Suspended</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Territory Hierarchy Builder */}
      {tab === 'territories' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCreateTerritory}
            className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5 space-y-4 h-fit"
          >
            <h3 className="font-display font-bold text-base text-slate-900">
              Add Territory Unit
            </h3>

            {tError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {tError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hierarchy Level
              </label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as TerritoryLevel)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="region">1. Region</option>
                <option value="district">2. District</option>
                <option value="constituent">3. Constituent</option>
                <option value="section">4. Ward</option>
                <option value="zone">5. Zone</option>
              </select>
            </div>

            {level !== 'region' && (
              <div className="space-y-2.5">
                <select
                  required
                  value={tRegionId}
                  onChange={(e) => {
                    setTRegionId(e.target.value);
                    setTDistrictId('');
                    setTConstituentId('');
                    setTSectionId('');
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="">Parent Region</option>
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.delegateCount})
                    </option>
                  ))}
                </select>

                {(level === 'constituent' || level === 'section' || level === 'zone') && (
                  <select
                    required
                    value={tDistrictId}
                    onChange={(e) => {
                      setTDistrictId(e.target.value);
                      setTConstituentId('');
                      setTSectionId('');
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="">Parent District</option>
                    {districts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.delegateCount})
                      </option>
                    ))}
                  </select>
                )}

                {(level === 'section' || level === 'zone') && (
                  <select
                    required
                    value={tConstituentId}
                    onChange={(e) => {
                      setTConstituentId(e.target.value);
                      setTSectionId('');
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="">Parent Constituent</option>
                    {constituents.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.delegateCount})
                      </option>
                    ))}
                  </select>
                )}

                {level === 'zone' && (
                  <select
                    required
                    value={tSectionId}
                    onChange={(e) => setTSectionId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="">Parent Ward</option>
                    {wards.map((w) => (
                      <option key={w.id} value={w.id}>
                        {formatTerritoryDisplayName(w.name)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Unit Name
                </label>
                <input
                  type="text"
                  required
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="e.g., Zone E"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Code</label>
                <input
                  type="text"
                  required
                  value={tCode}
                  onChange={(e) => setTCode(e.target.value)}
                  placeholder="ZN-E1"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Lat</label>
                <input
                  type="number"
                  step="0.0001"
                  value={tLat}
                  onChange={(e) => setTLat(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Lng</label>
                <input
                  type="number"
                  step="0.0001"
                  value={tLng}
                  onChange={(e) => setTLng(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Target
                </label>
                <input
                  type="number"
                  value={tTarget}
                  onChange={(e) => setTTarget(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={tBusy}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {tBusy ? 'Adding Unit...' : 'Add Territory Unit'}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white text-slate-900 rounded-xl border border-emerald-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base text-slate-900">
                  {hierarchyView === 'delegate_db'
                    ? 'Delegate Database Territorial Hierarchy'
                    : `Firestore Territory Units (${territories.length})`}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {resolvedHierarchy.regions.length} Regions · {resolvedHierarchy.districts.length}{' '}
                  Districts · {resolvedHierarchy.constituents.length} Constituents ·{' '}
                  {resolvedHierarchy.wards.length} Wards · {resolvedHierarchy.zones.length} Zones
                </p>
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setHierarchyView('delegate_db')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    hierarchyView === 'delegate_db'
                      ? 'bg-emerald-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Delegate DB Hierarchy
                </button>
                <button
                  type="button"
                  onClick={() => setHierarchyView('firestore')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                    hierarchyView === 'firestore'
                      ? 'bg-emerald-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Firestore Units ({territories.length})
                </button>
              </div>
            </div>

            {hierarchyView === 'delegate_db' ? (
              <div>
                <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All Tiers' },
                      { id: 'region', label: `Regions (${resolvedHierarchy.regions.length})` },
                      { id: 'district', label: `Districts (${resolvedHierarchy.districts.length})` },
                      {
                        id: 'constituent',
                        label: `Constituents (${resolvedHierarchy.constituents.length})`,
                      },
                      { id: 'section', label: `Wards (${resolvedHierarchy.wards.length})` },
                      { id: 'zone', label: `Zones (${resolvedHierarchy.zones.length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHierarchyLevelFilter(f.id)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors ${
                        hierarchyLevelFilter === f.id
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                          : 'text-slate-600 hover:bg-slate-200/70 border border-transparent'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="max-h-[440px] overflow-y-auto divide-y divide-slate-100">
                  {[
                    ...resolvedHierarchy.regions,
                    ...resolvedHierarchy.districts,
                    ...resolvedHierarchy.constituents,
                    ...resolvedHierarchy.wards,
                    ...resolvedHierarchy.zones,
                  ]
                    .filter((item) =>
                      hierarchyLevelFilter === 'all' ? true : item.level === hierarchyLevelFilter
                    )
                    .map((item) => {
                      const parentNames = [
                        item.regionId ? resolvedHierarchy.byId.get(item.regionId)?.name : undefined,
                        item.districtId
                          ? resolvedHierarchy.byId.get(item.districtId)?.name
                          : undefined,
                        item.constituentId
                          ? resolvedHierarchy.byId.get(item.constituentId)?.name
                          : undefined,
                        item.sectionId
                          ? resolvedHierarchy.byId.get(item.sectionId)?.name
                          : undefined,
                      ]
                        .filter((n): n is string => Boolean(n))
                        .map((n) => formatTerritoryDisplayName(n));

                      return (
                        <div
                          key={item.id}
                          className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-emerald-50/40"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {formatTerritoryDisplayName(item.name)}{' '}
                              {item.code && (
                                <span className="font-mono text-slate-500 font-normal">
                                  ({item.code})
                                </span>
                              )}
                            </div>
                            <div className="text-slate-500 truncate">
                              {formatTerritoryLevelLabel(item.level)}
                              {parentNames.length > 0 ? ` · ${parentNames.join(' / ')}` : ''}
                              {item.source === 'delegate_db'
                                ? ' · Delegate DB'
                                : item.source === 'merged'
                                  ? ' · Delegate DB + Firestore'
                                  : ' · Firestore'}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                              {item.delegateCount} delegate{item.delegateCount === 1 ? '' : 's'}
                            </span>
                            {item.firestoreId && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteTerritoryUnit(item.firestoreId!);
                                  await onAudit(
                                    'TERRITORY_DELETED',
                                    `Removed ${formatTerritoryLevelLabel(item.level)} "${formatTerritoryDisplayName(item.name)}".`,
                                    'territory'
                                  );
                                }}
                                className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                                aria-label={`Delete ${formatTerritoryDisplayName(item.name)}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            ) : (
              <div className="max-h-[480px] overflow-y-auto divide-y divide-slate-100">
                {territories.map((t) => {
                  const rosterCount = delegates.filter(
                    (d) =>
                      (t.level === 'region' && d.regionId === t.id) ||
                      (t.level === 'district' && d.districtId === t.id) ||
                      (t.level === 'constituent' && d.constituentId === t.id) ||
                      (t.level === 'section' && d.sectionId === t.id) ||
                      (t.level === 'zone' && d.zoneId === t.id)
                  ).length;
                  const officialStats =
                    t.level === 'region'
                      ? matchLookup?.countOfficialForRegion(t.name)
                      : t.level === 'district'
                        ? matchLookup?.countOfficialForDistrict(t.name)
                        : undefined;
                  const matchedHierarchyUnit =
                    t.level === 'region'
                      ? resolvedHierarchy.regions.find((r) => r.firestoreId === t.id)
                      : t.level === 'district'
                        ? resolvedHierarchy.districts.find((d) => d.firestoreId === t.id)
                        : t.level === 'constituent'
                          ? resolvedHierarchy.constituents.find((c) => c.firestoreId === t.id)
                          : undefined;
                  const nationalCount = matchedHierarchyUnit
                    ? matchedHierarchyUnit.delegateCount
                    : t.level === 'region' || t.level === 'district'
                      ? countNationalDelegatesForArea(resolvedNationalSummary, t.level, t.name)
                      : undefined;
                  const displayName = formatTerritoryDisplayName(t.name);
                  const levelLabel = formatTerritoryLevelLabel(t.level);
                  return (
                    <div
                      key={t.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-emerald-50/40"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {displayName}{' '}
                          <span className="font-mono text-slate-500 font-normal">({t.code})</span>
                        </div>
                        <div className="text-slate-500">
                          {levelLabel} · Roster: {rosterCount}
                          {typeof nationalCount === 'number'
                            ? ` · National Delegates: ${nationalCount}`
                            : ''}
                          {officialStats
                            ? ` · 14th NDC: ${officialStats.matched}/${officialStats.total}`
                            : ''}{' '}
                          · Target: {t.targetVolunteers} ·{' '}
                          <span className="font-mono">
                            {t.lat.toFixed(4)}, {t.lng.toFixed(4)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteTerritoryUnit(t.id);
                          await onAudit(
                            'TERRITORY_DELETED',
                            `Removed ${levelLabel} "${displayName}".`,
                            'territory'
                          );
                        }}
                        className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                        aria-label={`Delete ${displayName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
                {territories.length === 0 && (
                  <div className="px-5 py-10 text-center text-xs text-slate-500">
                    No Firestore territory documents configured yet. Use the form on the left to add
                    Wards or Zones.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: System-Wide Settings */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-6 space-y-5 max-w-3xl"
        >
          <div>
            <h3 className="font-display font-bold text-lg text-slate-900">
              System-Wide Campaign & Security Configuration
            </h3>
            <p className="text-xs text-slate-500">
              Protected by Super Admin role verification and biometric confirmation
            </p>
          </div>

          {settingsMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900">
              {settingsMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Movement / Platform Name
              </label>
              <input
                type="text"
                required
                value={campaignName}
                onChange={(e) => setCampaignName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Flag Bearer Candidate Name
              </label>
              <input
                type="text"
                required
                value={flagBearerName}
                onChange={(e) => setFlagBearerName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Campaign Slogan
              </label>
              <input
                type="text"
                required
                value={slogan}
                onChange={(e) => setSlogan(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Fundraising Goal
              </label>
              <input
                type="number"
                required
                min={0}
                value={fundraisingGoal}
                onChange={(e) => setFundraisingGoal(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Currency
              </label>
              <select
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="SLL">SLL (Sierra Leonean Leone)</option>
                <option value="USD">USD (US Dollars)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Auto-Export Encrypted PDF Threshold (Events)
              </label>
              <input
                type="number"
                min={3}
                max={100}
                value={autoExportThreshold}
                onChange={(e) => setAutoExportThreshold(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Encrypted Audit PDF Password (Session Key)
              </label>
              <input
                type="password"
                value={pdfEncryptionPassword}
                onChange={(e) => onChangePdfEncryptionPassword(e.target.value)}
                placeholder="Passphrase to open exported PDF logs"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-3 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={requireBiometricForSensitive}
                onChange={(e) => setRequireBiometricForSensitive(e.target.checked)}
                className="w-4 h-4 accent-emerald-800"
              />
              Require biometric step-up verification before donation approvals, role updates, and system changes
            </label>

            <label className="flex items-center gap-3 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={requireBiometricUnlock}
                onChange={(e) => setRequireBiometricUnlock(e.target.checked)}
                className="w-4 h-4 accent-emerald-800"
              />
              Require biometric unlock immediately after Sign-In
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900"
            >
              <Save className="w-4 h-4" />
              Save System Settings
            </button>
          </div>

          {mergeSettings && onUpdateMergeSettings && (
            <div className="pt-5 border-t border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-display font-bold text-sm text-slate-900">
                    14th National Delegate List Merge Standards
                  </h4>
                  <p className="text-xs text-slate-500">
                    Shared settings applied across Delegates, Analytics, Victory Map, Donations, and Exports
                    {matchLookup &&
                      ` · ${matchLookup.matchedOfficialCount}/${matchLookup.totalOfficial} matched (${matchLookup.coveragePct}%)`}
                  </p>
                </div>
                {onOpenDelegatesMerge && (
                  <button
                    type="button"
                    onClick={onOpenDelegatesMerge}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 text-[#052E16] text-xs font-bold hover:bg-amber-300"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    Open Merge Panel
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="flex items-center gap-2.5 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mergeSettings.autoMatchEnabled}
                    onChange={(e) =>
                      onUpdateMergeSettings({
                        ...mergeSettings,
                        autoMatchEnabled: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-emerald-800"
                  />
                  Auto-match names against 14th NDC list
                </label>

                <label className="flex items-center gap-2.5 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mergeSettings.stripHonorifics}
                    onChange={(e) =>
                      onUpdateMergeSettings({
                        ...mergeSettings,
                        stripHonorifics: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-emerald-800"
                  />
                  Ignore honorific titles during matching
                </label>

                <label className="flex items-center gap-2.5 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mergeSettings.showVerifiedBadges}
                    onChange={(e) =>
                      onUpdateMergeSettings({
                        ...mergeSettings,
                        showVerifiedBadges: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-emerald-800"
                  />
                  Show verified 14th NDC labels app-wide
                </label>

                <label className="flex items-center gap-2.5 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mergeSettings.preferDocumentPosition}
                    onChange={(e) =>
                      onUpdateMergeSettings({
                        ...mergeSettings,
                        preferDocumentPosition: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-emerald-800"
                  />
                  Prefer official conference position on merge
                </label>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Default Merge Status
                  </label>
                  <select
                    value={mergeSettings.defaultMergeStatus}
                    onChange={(e) =>
                      onUpdateMergeSettings({
                        ...mergeSettings,
                        defaultMergeStatus: e.target.value as DelegateStatus,
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="on_field">On Field</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Batch Merge Size
                  </label>
                  <select
                    value={mergeSettings.batchMergeSize}
                    onChange={(e) =>
                      onUpdateMergeSettings({
                        ...mergeSettings,
                        batchMergeSize: Number(e.target.value) as 10 | 20 | 25,
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
                  >
                    <option value={10}>10 per batch</option>
                    <option value={20}>20 per batch</option>
                    <option value={25}>25 per batch</option>
                  </select>
                </div>
              </div>
            </div>
          )}
        </form>
      )}

      {/* Tab 4: Encrypted Audit Logs */}
      {tab === 'logs' && (
        <div className="space-y-4">
          <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5 flex-1 min-w-[240px]">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Automatic Encrypted PDF Log Export Cycle</span>
                <span className="font-mono tabular-nums text-emerald-900">
                  {unexportedLogCount} / {settings.autoExportLogThreshold} events
                </span>
              </div>
              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-700 transition-all duration-300"
                  style={{ width: `${thresholdPct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Automatically exports a password-encrypted PDF archive once{' '}
                {settings.autoExportLogThreshold} new audit events accumulate. Delegate events logged:{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {auditLogs.filter((l) => l.category === 'delegate').length}
                </span>
                {' · '}National Delegate entries:{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {resolvedNationalSummary.total} ({resolvedNationalSummary.sectionsWithData}/
                  {resolvedNationalSummary.totalSections} sections)
                </span>
                .
              </p>
            </div>

            <button
              type="button"
              disabled={exportBusy || auditLogs.length === 0}
              onClick={handleManualExport}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#052E16] text-amber-300 text-xs font-bold hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FileLock2 className="w-4 h-4" />
              {exportBusy ? 'Encrypting PDF...' : 'Export Encrypted Logs PDF Now'}
            </button>
          </div>

          <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-emerald-950 text-emerald-50 text-xs font-semibold">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Actor & Role</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Operational Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {auditLogs.map((l) => (
                    <tr key={l.id} className="hover:bg-emerald-50/40">
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {formatTimestamp(l.createdAt)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{l.actorName}</div>
                        <div className="text-[11px] text-slate-500 uppercase">{l.actorRole}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 capitalize">{l.category}</td>
                      <td className="py-3 px-4 font-mono text-[11px] font-semibold text-emerald-900">
                        {l.action}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{l.summary}</td>
                    </tr>
                  ))}
                  {auditLogs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500">
                        No audit log events recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
