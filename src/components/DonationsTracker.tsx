import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { resolveTerritoryForOfficialEntry } from '../data/slpp14thDelegates';
import { createDonation, updateDonationStatus } from '../lib/campaignService';
import type { OfficialMatchLookup } from '../lib/delegateInsights';
import {
  findNationalDelegateByName,
  formatTerritoryPath,
  getEntryDisplayCategory,
  type CommitteeEntryRecord,
} from '../lib/nationalDelegates';
import { formatTimestamp } from '../lib/firebase';
import type {
  CampaignSettings,
  CurrencyCode,
  DelegateRecord,
  DonationRecord,
  DonationStatus,
  DonorCategory,
  PaymentMethod,
  TerritoryUnit,
  UserRole,
} from '../types/campaign';

interface Props {
  donations: DonationRecord[];
  delegates?: DelegateRecord[];
  nationalDelegates?: CommitteeEntryRecord[];
  territories: TerritoryUnit[];
  settings: CampaignSettings;
  currentUserUid: string;
  currentUserName: string;
  currentUserRole: UserRole;
  viewerIds: string[];
  matchLookup?: OfficialMatchLookup;
  showVerifiedBadges?: boolean;
  requireBiometricCheck: (actionLabel: string, onVerified: () => Promise<void>) => void;
  onAudit: (action: string, summary: string) => Promise<void>;
  onExportPdf: () => void;
  onExportExcel: () => void;
}

export const DonationsTracker: React.FC<Props> = ({
  donations,
  delegates = [],
  nationalDelegates = [],
  territories,
  settings,
  currentUserUid,
  currentUserName,
  currentUserRole,
  viewerIds,
  matchLookup,
  showVerifiedBadges = true,
  requireBiometricCheck,
  onAudit,
  onExportPdf,
  onExportExcel,
}) => {
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedDelegateId, setSelectedDelegateId] = useState('');

  const [donorName, setDonorName] = useState('');
  const [donorCategory, setDonorCategory] = useState<DonorCategory>('Individual');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(settings.defaultCurrency);
  const [method, setMethod] = useState<PaymentMethod>('Mobile Money');
  const [regionId, setRegionId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const regions = territories.filter((t) => t.level === 'region');
  const districts = territories.filter((t) => t.level === 'district' && t.regionId === regionId);

  const verifiedTotal = donations
    .filter((d) => d.status === 'verified')
    .reduce((s, d) => s + d.amount, 0);
  const pendingTotal = donations
    .filter((d) => d.status === 'pending')
    .reduce((s, d) => s + d.amount, 0);
  const flaggedCount = donations.filter((d) => d.status === 'flagged').length;

  const delegateMatchedDonations = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const d of donations) {
      if (
        matchLookup?.getOfficialMatchForName(d.donorName) ||
        matchLookup?.getRosterMatchForName(d.donorName) ||
        findNationalDelegateByName(nationalDelegates, d.donorName)
      ) {
        count += 1;
        total += d.amount;
      }
    }
    return { count, total };
  }, [donations, matchLookup, nationalDelegates]);

  const modalOfficialMatch = useMemo(() => {
    if (!modalOpen || !matchLookup || donorName.trim().length < 3) return undefined;
    return matchLookup.getOfficialMatchForName(donorName);
  }, [modalOpen, matchLookup, donorName]);

  const visibleDonations = donations.filter(
    (d) => !statusFilter || d.status === statusFilter
  );

  const openLogModal = () => {
    setSelectedDelegateId('');
    setDonorName('');
    setDonorCategory('Individual');
    setAmount('');
    setCurrency(settings.defaultCurrency);
    setMethod('Mobile Money');
    setRegionId(regions[0]?.id || '');
    setDistrictId('');
    setNotes('');
    setError('');
    setModalOpen(true);
  };

  const handleLinkDelegateChange = (delegateId: string) => {
    setSelectedDelegateId(delegateId);
    const del = delegates.find((d) => d.id === delegateId);
    if (!del) return;
    setDonorName(del.fullName);
    setRegionId(del.regionId);
    setDistrictId(del.districtId);
    const match = matchLookup?.getOfficialMatchForDelegate(del);
    if (match) {
      setNotes(`Delegate contribution (${match.category}, 14th NDC p.${match.page})`);
    } else if (!notes.trim()) {
      setNotes(`Delegate contribution (${del.position})`);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Enter a valid positive donation amount.');
      return;
    }
    if (!regionId) {
      setError('Select a campaign region.');
      return;
    }

    const rName = territories.find((t) => t.id === regionId)?.name || '';
    const dName = territories.find((t) => t.id === districtId)?.name || '';
    const territoryPath = dName ? `${rName} / ${dName}` : rName;

    setSaving(true);
    try {
      await createDonation({
        donorName,
        donorCategory,
        amount: numAmount,
        currency,
        method,
        regionId,
        districtId: districtId || undefined,
        territoryPath,
        notes,
        recordedByUid: currentUserUid,
        recordedByName: currentUserName,
        viewerIds: Array.from(new Set([currentUserUid, ...viewerIds])).slice(0, 10),
        initialStatus: currentUserRole === 'super_admin' ? 'verified' : 'pending',
      });
      await onAudit(
        'DONATION_LOGGED',
        `Recorded ${currency} ${numAmount.toLocaleString()} contribution from ${donorName} via ${method}.`
      );
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save donation.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = (d: DonationRecord, nextStatus: DonationStatus) => {
    requireBiometricCheck(
      `Authorize donation ${d.receiptRef} as ${nextStatus.toUpperCase()}`,
      async () => {
        await updateDonationStatus(d.id, nextStatus);
        await onAudit(
          `DONATION_${nextStatus.toUpperCase()}`,
          `Marked donation ${d.receiptRef} (${d.currency} ${d.amount.toLocaleString()}) as ${nextStatus}.`
        );
      }
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white tracking-tight">
            Secure Donation Ledger
          </h2>
          <p className="text-sm text-emerald-200/80">
            Tamper-locked campaign contributions with receipt audits and biometric admin approval
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-emerald-950 text-xs font-semibold hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4 text-emerald-700" />
            PDF Ledger
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white text-emerald-950 text-xs font-semibold hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            Excel Ledger
          </button>
          <button
            type="button"
            onClick={openLogModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-400 text-[#052E16] text-xs font-bold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Record Donation
          </button>
        </div>
      </div>

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="text-xs font-medium text-slate-500">Verified Campaign Funds</div>
          <div className="font-mono text-2xl font-bold text-emerald-900 tabular-nums mt-1">
            {settings.defaultCurrency} {verifiedTotal.toLocaleString()}
          </div>
        </div>
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="text-xs font-medium text-slate-500">Pending Verification</div>
          <div className="font-mono text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {settings.defaultCurrency} {pendingTotal.toLocaleString()}
          </div>
        </div>
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="text-xs font-medium text-slate-500">Delegate / 14th NDC Pledges</div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {settings.defaultCurrency} {delegateMatchedDonations.total.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {delegateMatchedDonations.count} linked contribution
            {delegateMatchedDonations.count === 1 ? '' : 's'}
          </div>
        </div>
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="text-xs font-medium text-slate-500">Flagged Audits</div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {flaggedCount}
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-emerald-950/75 border border-emerald-700/50 rounded-lg w-fit">
        {[
          { key: '', label: `All (${donations.length})` },
          { key: 'verified', label: 'Verified' },
          { key: 'pending', label: 'Pending' },
          { key: 'flagged', label: 'Flagged' },
        ].map((tab) => (
          <button
            key={tab.key || 'all'}
            type="button"
            onClick={() => setStatusFilter(tab.key)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
              statusFilter === tab.key
                ? 'bg-white text-emerald-950'
                : 'text-emerald-200 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Ledger Table */}
      <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-emerald-950 text-emerald-50 text-xs font-semibold">
                <th className="py-3 px-4">Receipt Ref</th>
                <th className="py-3 px-4">Donor & Category</th>
                <th className="py-3 px-4">Territory</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Recorded</th>
                {currentUserRole === 'super_admin' && (
                  <th className="py-3 px-4 text-right">Admin Audit</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {visibleDonations.map((d) => {
                const officialMatch = showVerifiedBadges
                  ? matchLookup?.getOfficialMatchForName(d.donorName)
                  : undefined;
                const rosterMatch = !officialMatch
                  ? matchLookup?.getRosterMatchForName(d.donorName)
                  : undefined;
                const nationalMatch = !officialMatch && !rosterMatch
                  ? findNationalDelegateByName(nationalDelegates, d.donorName)
                  : undefined;
                return (
                <tr key={d.id} className="hover:bg-emerald-50/40 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {d.receiptRef}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{d.donorName}</div>
                    <div className="text-slate-500">{d.donorCategory}</div>
                    {officialMatch && (
                      <div className="text-[11px] font-semibold text-emerald-700 mt-0.5 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        14th NDC · {officialMatch.category} (p.{officialMatch.page})
                      </div>
                    )}
                    {rosterMatch && (
                      <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                        Delegate · {rosterMatch.position}
                      </div>
                    )}
                    {nationalMatch && (
                      <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                        National Delegate · {getEntryDisplayCategory(nationalMatch)}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-600 max-w-[220px] truncate">
                    {formatTerritoryPath(d.territoryPath)}
                  </td>
                  <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{d.method}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {d.currency} {d.amount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {d.status === 'verified' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified
                      </span>
                    )}
                    {d.status === 'pending' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Pending
                      </span>
                    )}
                    {d.status === 'flagged' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Flagged
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                    <div>{d.recordedByName}</div>
                    <div className="font-mono text-[11px]">{formatTimestamp(d.createdAt)}</div>
                  </td>
                  {currentUserRole === 'super_admin' && (
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      {d.status !== 'verified' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(d, 'verified')}
                          className="px-2.5 py-1 rounded bg-emerald-800 text-white font-semibold hover:bg-emerald-900 transition-colors"
                        >
                          Verify
                        </button>
                      )}
                      {d.status !== 'flagged' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(d, 'flagged')}
                          className="px-2.5 py-1 rounded border border-red-200 text-red-700 font-semibold hover:bg-red-50 transition-colors"
                        >
                          Flag
                        </button>
                      )}
                    </td>
                  )}
                </tr>
                );
              })}
              {visibleDonations.length === 0 && (
                <tr>
                  <td
                    colSpan={currentUserRole === 'super_admin' ? 8 : 7}
                    className="py-10 text-center text-slate-500"
                  >
                    No donations found in this view.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Donation Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#03190c]/85 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white text-slate-900 rounded-2xl border border-emerald-200 shadow-2xl overflow-hidden">
            <div className="bg-[#052E16] text-emerald-50 px-6 py-4 flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Record Campaign Contribution</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-emerald-200 hover:bg-emerald-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {error}
                </div>
              )}

              {delegates.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Link Registered Delegate (Optional)
                  </label>
                  <select
                    value={selectedDelegateId}
                    onChange={(e) => handleLinkDelegateChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-slate-50"
                  >
                    <option value="">Select delegate to autofill donor &amp; territory...</option>
                    {delegates.map((d) => {
                      const match = matchLookup?.getOfficialMatchForDelegate(d);
                      return (
                        <option key={d.id} value={d.id}>
                          {d.fullName} — {d.position}
                          {match ? ` (14th NDC p.${match.page})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {modalOfficialMatch && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-emerald-900 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="truncate">
                      14th NDC Match: <strong>{modalOfficialMatch.position}</strong> (
                      {modalOfficialMatch.district}, p.{modalOfficialMatch.page})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const resolved = resolveTerritoryForOfficialEntry(
                        modalOfficialMatch,
                        territories
                      );
                      if (resolved) {
                        setRegionId(resolved.regionId);
                        setDistrictId(resolved.districtId);
                      }
                      if (!notes.trim()) {
                        setNotes(
                          `14th NDC verified (${modalOfficialMatch.category}, p.${modalOfficialMatch.page})`
                        );
                      }
                    }}
                    className="px-2.5 py-1 rounded-md bg-emerald-800 text-white font-semibold hover:bg-emerald-900 shrink-0"
                  >
                    Apply Territory
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Donor Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    placeholder="Full name or organization"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Donor Category
                  </label>
                  <select
                    value={donorCategory}
                    onChange={(e) => setDonorCategory(e.target.value as DonorCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="Individual">Individual</option>
                    <option value="Grassroots Group">Grassroots Group</option>
                    <option value="Diaspora">Diaspora</option>
                    <option value="Patron">Patron</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Currency & Method
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                      className="px-2 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      <option value="SLL">SLL</option>
                      <option value="USD">USD</option>
                    </select>
                    <select
                      value={method}
                      onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                      className="px-2 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      <option value="Mobile Money">Mobile Money</option>
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Region
                  </label>
                  <select
                    required
                    value={regionId}
                    onChange={(e) => {
                      setRegionId(e.target.value);
                      setDistrictId('');
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">Select Region</option>
                    {regions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    District (Optional)
                  </label>
                  <select
                    value={districtId}
                    onChange={(e) => setDistrictId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">Regional Level</option>
                    {districts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Audit Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Purpose or bank transaction reference..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50"
                >
                  {saving ? 'Recording...' : 'Save Contribution'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
