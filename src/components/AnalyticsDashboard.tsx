import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  GitMerge,
  Loader2,
  MapPin,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  CampaignSettings,
  DelegateRecord,
  DonationRecord,
  GpsCheckIn,
  TerritoryFilter,
  TerritoryUnit,
} from '../types/campaign';
import type { OfficialMatchLookup } from '../lib/delegateInsights';
import {
  buildDelegateTerritoryHierarchy,
  countNationalDelegatesForArea,
  formatTerritoryPath,
  summarizeNationalDelegates,
  type CommitteeEntryRecord,
  type DelegateTerritoryHierarchy,
  type NationalDelegatesSummary,
} from '../lib/nationalDelegates';
import { formatTimestamp, toIsoString } from '../lib/firebase';

interface Props {
  delegates: DelegateRecord[];
  nationalDelegates?: CommitteeEntryRecord[];
  nationalSummary?: NationalDelegatesSummary;
  nationalDelegatesLoading?: boolean;
  donations: DonationRecord[];
  territories: TerritoryUnit[];
  hierarchy?: DelegateTerritoryHierarchy;
  checkIns: GpsCheckIn[];
  settings: CampaignSettings;
  filter: TerritoryFilter;
  matchLookup?: OfficialMatchLookup;
  showVerifiedBadges?: boolean;
  onOpenDelegates?: () => void;
  onOpenDelegatesMerge?: () => void;
  onExportPdf: () => void;
  onExportExcel: () => void;
}

export const AnalyticsDashboard: React.FC<Props> = ({
  delegates,
  nationalDelegates = [],
  nationalSummary,
  nationalDelegatesLoading = false,
  donations,
  territories,
  hierarchy: hierarchyProp,
  checkIns,
  settings,
  filter,
  matchLookup,
  showVerifiedBadges = true,
  onOpenDelegates,
  onOpenDelegatesMerge,
  onExportPdf,
  onExportExcel,
}) => {
  const summary = useMemo(
    () => nationalSummary ?? summarizeNationalDelegates(nationalDelegates),
    [nationalSummary, nationalDelegates]
  );

  const hierarchy = useMemo(
    () => hierarchyProp ?? buildDelegateTerritoryHierarchy(nationalDelegates, territories),
    [hierarchyProp, nationalDelegates, territories]
  );

  const zones = hierarchy.zones.filter(
    (z) =>
      (!filter.regionId || z.regionId === filter.regionId) &&
      (!filter.districtId || z.districtId === filter.districtId) &&
      (!filter.constituentId || z.constituentId === filter.constituentId) &&
      (!filter.sectionId || z.sectionId === filter.sectionId) &&
      (!filter.zoneId || z.id === filter.zoneId)
  );

  const activeZoneIds = new Set(delegates.map((d) => d.zoneId));
  const coveredZonesCount = zones.filter((z) => activeZoneIds.has(z.id)).length;
  const verifiedDonations = donations.filter((d) => d.status === 'verified');
  const verifiedTotal = verifiedDonations.reduce((s, d) => s + d.amount, 0);
  const pendingTotal = donations
    .filter((d) => d.status === 'pending')
    .reduce((s, d) => s + d.amount, 0);
  const goalProgress = settings.fundraisingGoal
    ? Math.min(100, Math.round((verifiedTotal / settings.fundraisingGoal) * 100))
    : 0;

  // Regional Chart Data (all Regions from Delegate database hierarchy)
  const regionChartData = hierarchy.regions.map((reg) => {
    const regDelegates = delegates.filter(
      (d) =>
        (reg.firestoreId && d.regionId === reg.firestoreId) ||
        d.regionId === reg.id
    ).length;
    const regNational = countNationalDelegatesForArea(summary, 'region', reg.name);
    const regZones = hierarchy.zones.filter((z) => z.regionId === reg.id);
    const regDon = verifiedDonations
      .filter(
        (d) =>
          (reg.firestoreId && d.regionId === reg.firestoreId) ||
          d.regionId === reg.id
      )
      .reduce((s, d) => s + d.amount, 0);
    return {
      name: reg.name.replace(' Region', ''),
      nationalDelegates: regNational,
      delegates: regDelegates,
      zones: regZones.length,
      donationsK: Math.round(regDon / 100) / 10,
    };
  });

  const sectionChartData = useMemo(
    () =>
      summary.sections.map((s) => ({
        name: s.shortLabel,
        count: s.count,
      })),
    [summary.sections]
  );

  const maxSectionCount = useMemo(
    () => Math.max(1, ...summary.sections.map((s) => s.count)),
    [summary.sections]
  );

  // Donation Trend Data (grouped by day)
  const dailyBuckets: Record<string, { day: string; verified: number; pending: number }> = {};
  donations.forEach((d) => {
    const day = toIsoString(d.createdAt).slice(0, 10);
    if (!dailyBuckets[day]) {
      dailyBuckets[day] = { day: day.slice(5), verified: 0, pending: 0 };
    }
    if (d.status === 'verified') dailyBuckets[day].verified += d.amount;
    if (d.status === 'pending') dailyBuckets[day].pending += d.amount;
  });
  const donationTrendData = Object.values(dailyBuckets).sort((a, b) =>
    a.day.localeCompare(b.day)
  );

  // Demographics & 14th NDC Verification Breakdown
  const maleCount = delegates.filter((d) => d.sex === 'Male').length;
  const femaleCount = delegates.filter((d) => d.sex === 'Female').length;
  const otherCount = delegates.filter((d) => d.sex === 'Other').length;
  const totalDel = Math.max(1, delegates.length);
  const verifiedRosterCount = matchLookup
    ? delegates.filter((d) => Boolean(matchLookup.getOfficialMatchForDelegate(d))).length
    : 0;
  const unlinkedRosterCount = Math.max(0, delegates.length - verifiedRosterCount);

  // 5-Tier Command Matrix counts reflecting the Delegate database hierarchy
  const levelCounts = {
    Regions: hierarchy.regions.length,
    Districts: hierarchy.districts.length,
    Constituents: hierarchy.constituents.length,
    Wards: hierarchy.wards.length,
    Zones: hierarchy.zones.length,
  };

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white tracking-tight text-balance">
            Victory Command Analytics
          </h2>
          <p className="text-sm text-emerald-200/80">
            Flag Bearer: {settings.flagBearerName} · {settings.slogan}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onExportPdf}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-emerald-950 text-xs font-semibold hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4 text-emerald-700" />
            Export PDF
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-400 text-[#052E16] text-xs font-semibold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export Excel
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>National Delegates</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {nationalDelegatesLoading ? '—' : summary.total.toLocaleString()}
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            {summary.sectionsWithData} / {summary.totalSections} sections active ·{' '}
            {delegates.length} grassroots roster
          </p>
        </div>

        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Zone Coverage</span>
            <MapPin className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {coveredZonesCount} / {zones.length}
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            {zones.length > 0 ? Math.round((coveredZonesCount / zones.length) * 100) : 0}% active zone reach
          </p>
        </div>

        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Verified Donations</span>
            <Wallet className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="font-mono text-2xl font-bold text-emerald-900 tabular-nums">
            {settings.defaultCurrency} {verifiedTotal.toLocaleString()}
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            {goalProgress}% of goal · Pending: {settings.defaultCurrency} {pendingTotal.toLocaleString()}
          </p>
        </div>

        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium mb-2">
            <span>Field GPS Check-Ins</span>
            <Activity className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {checkIns.length}
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            {checkIns[0] ? `Latest ${formatTimestamp(checkIns[0].createdAt)}` : 'No check-ins recorded'}
          </p>
        </div>
      </div>

      {/* Live National Delegate Page Summary */}
      <section className="bg-white text-slate-900 rounded-xl border border-emerald-200 overflow-hidden shadow-sm">
        <div className="bg-[#042411] text-emerald-50 px-5 sm:px-6 py-4 border-b border-emerald-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold tracking-wide text-amber-300">
              National Delegate Page Summary
            </h3>
            <p className="text-xs text-emerald-200/80 mt-0.5">
              Live totals across all {summary.totalSections} sections recorded on the Delegate page
            </p>
          </div>
          <div className="flex items-center gap-3">
            {nationalDelegatesLoading ? (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-200/80">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Syncing...
              </span>
            ) : (
              <span className="font-mono text-sm font-bold text-white tabular-nums">
                {summary.total.toLocaleString()} total
              </span>
            )}
            {onOpenDelegates && (
              <button
                type="button"
                onClick={onOpenDelegates}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#042411] text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                Open Delegate Page
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Horizontal Bar Chart of All 12 Sections */}
            <div className="xl:col-span-5 flex flex-col">
              <div className="mb-3">
                <h4 className="font-display font-bold text-sm text-slate-900">
                  Distribution by Section
                </h4>
                <p className="text-xs text-slate-500">
                  Recorded members across every Delegate page category
                </p>
              </div>
              <div className="h-[360px] w-full">
                {nationalDelegatesLoading ? (
                  <div className="h-full flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading Delegate section totals...
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={sectionChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#475569' }}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={96}
                        tick={{ fontSize: 11, fill: '#334155' }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#052E16',
                          borderColor: '#065F46',
                          color: '#ECFDF5',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="Entries"
                        fill="#047857"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Detailed Section Breakdown Table */}
            <div className="xl:col-span-7 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <th className="py-2.5 px-3.5">Section</th>
                    <th className="py-2.5 px-3.5 hidden sm:table-cell">Breakdown</th>
                    <th className="py-2.5 px-3.5 text-right w-24">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {summary.sections.map((sec) => {
                    const widthPct = sec.count > 0 ? Math.max(4, Math.round((sec.count / maxSectionCount) * 100)) : 0;
                    return (
                      <tr key={sec.sectionKey} className="hover:bg-emerald-50/40 transition-colors">
                        <td className="py-2.5 px-3.5">
                          <div className="font-semibold text-slate-900 leading-snug">
                            {sec.shortLabel}
                          </div>
                          <div className="mt-1 h-1.5 w-full max-w-[180px] bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-700"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-3.5 text-slate-600 hidden sm:table-cell">
                          {sec.subBreakdown && sec.subBreakdown.length > 0 ? (
                            <span className="font-mono text-[11px] tabular-nums">
                              {sec.subBreakdown
                                .map((sub) => `${sub.label}: ${sub.count}`)
                                .join(' · ')}
                            </span>
                          ) : (
                            <span className="text-slate-400">
                              {sec.count === 0
                                ? 'No entries yet'
                                : `${sec.count} ${sec.count === 1 ? sec.itemSingular : sec.itemPlural}`}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-bold text-emerald-950 tabular-nums">
                          {sec.count.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-emerald-50/70 border-t border-emerald-200 text-xs font-bold text-[#042411]">
                    <td className="py-2.5 px-3.5" colSpan={2}>
                      Total National Delegate Entries ({summary.sectionsWithData} of{' '}
                      {summary.totalSections} sections populated)
                    </td>
                    <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                      {summary.total.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Secondary Breakdowns: Regions, Districts, Diaspora Countries, Organisations, Institutions */}
          {(summary.byRegion.length > 0 ||
            summary.byDistrict.length > 0 ||
            summary.byCountry.length > 0 ||
            summary.byOrganisation.length > 0 ||
            summary.byInstitution.length > 0) && (
            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {summary.byRegion.length > 0 && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    By Region
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    {summary.byRegion.map((item) => (
                      <div key={item.name} className="flex items-center justify-between gap-2">
                        <span className="text-slate-700 truncate">{item.name}</span>
                        <span className="font-mono font-semibold text-emerald-900 tabular-nums shrink-0">
                          {item.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {summary.byDistrict.length > 0 && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Top Districts
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    {summary.byDistrict.slice(0, 6).map((item) => (
                      <div key={item.name} className="flex items-center justify-between gap-2">
                        <span className="text-slate-700 truncate">{item.name}</span>
                        <span className="font-mono font-semibold text-emerald-900 tabular-nums shrink-0">
                          {item.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {summary.byCountry.length > 0 && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Diaspora Countries
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    {summary.byCountry.slice(0, 6).map((item) => (
                      <div key={item.name} className="flex items-center justify-between gap-2">
                        <span className="text-slate-700 truncate">{item.name}</span>
                        <span className="font-mono font-semibold text-emerald-900 tabular-nums shrink-0">
                          {item.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(summary.byOrganisation.length > 0 || summary.byInstitution.length > 0) && (
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    Organisations &amp; Institutions
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    {summary.byOrganisation.slice(0, 4).map((item) => (
                      <div key={`org-${item.name}`} className="flex items-center justify-between gap-2">
                        <span className="text-slate-700 truncate">{item.name}</span>
                        <span className="font-mono font-semibold text-emerald-900 tabular-nums shrink-0">
                          {item.count}
                        </span>
                      </div>
                    ))}
                    {summary.byInstitution.slice(0, 4).map((item) => (
                      <div key={`inst-${item.name}`} className="flex items-center justify-between gap-2">
                        <span className="text-slate-700 truncate">{item.name}</span>
                        <span className="font-mono font-semibold text-amber-700 tabular-nums shrink-0">
                          {item.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="mb-4">
            <h3 className="font-display font-bold text-base text-slate-900">
              Regional Mobilization &amp; Zone Footprint
            </h3>
            <p className="text-xs text-slate-500">
              National Delegates, grassroots roster, and operational zones per region
            </p>
          </div>
          <div className="h-64 w-full">
            {regionChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No regional territory data available yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regionChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#052E16',
                      borderColor: '#065F46',
                      color: '#ECFDF5',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="nationalDelegates"
                    name="National Delegates"
                    fill="#047857"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="delegates"
                    name="Grassroots Roster"
                    fill="#34d399"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar dataKey="zones" name="Zones" fill="#d97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="mb-4">
            <h3 className="font-display font-bold text-base text-slate-900">
              Campaign Donation Inflow ({settings.defaultCurrency})
            </h3>
            <p className="text-xs text-slate-500">
              Daily verified vs pending financial pledges
            </p>
          </div>
          <div className="h-64 w-full">
            {donationTrendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No donation transactions recorded in current filter.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={donationTrendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#052E16',
                      borderColor: '#065F46',
                      color: '#ECFDF5',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="verified"
                    name="Verified"
                    stroke="#047857"
                    fill="#10b981"
                    fillOpacity={0.28}
                  />
                  <Area
                    type="monotone"
                    dataKey="pending"
                    name="Pending"
                    stroke="#b45309"
                    fill="#f59e0b"
                    fillOpacity={0.22}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Split: Territory Structure & Delegate Sex Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <h3 className="font-display font-bold text-base text-slate-900 mb-3">
            5-Tier Territorial Command Matrix
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {Object.entries(levelCounts).map(([label, count]) => (
              <div key={label} className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
                <div className="text-xs text-slate-600 font-medium">{label}</div>
                <div className="font-mono text-xl font-bold text-emerald-950 tabular-nums mt-1">
                  {count}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5">
            <h4 className="text-xs font-semibold text-slate-500 mb-2">
              Recent Field GPS Telemetry
            </h4>
            <div className="divide-y divide-slate-100">
              {checkIns.slice(0, 4).map((c) => {
                const match = matchLookup?.getOfficialMatchForDelegate({
                  id: c.delegateId,
                  fullName: c.delegateName,
                });
                return (
                  <div key={c.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-slate-900 inline-flex items-center gap-1">
                        {c.delegateName}
                        {match && showVerifiedBadges && (
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                            aria-label={`14th NDC verified: ${match.category}`}
                          />
                        )}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-600">
                        {formatTerritoryPath(c.territoryPath)}
                      </span>
                    </div>
                    <div className="font-mono text-slate-500 tabular-nums">
                      {c.lat.toFixed(4)}, {c.lng.toFixed(4)} · {formatTimestamp(c.createdAt)}
                    </div>
                  </div>
                );
              })}
              {checkIns.length === 0 && (
                <p className="py-3 text-xs text-slate-500">No field check-ins recorded yet.</p>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5 space-y-4">
          <div>
            <h3 className="font-display font-bold text-base text-slate-900">
              Delegate Composition
            </h3>
            <p className="text-xs text-slate-500">Gender & fundraising goal progress</p>
          </div>

          <div className="space-y-3">
            {[
              { label: 'Female Delegates', count: femaleCount, color: 'bg-emerald-600' },
              { label: 'Male Delegates', count: maleCount, color: 'bg-emerald-900' },
              { label: 'Other', count: otherCount, color: 'bg-amber-500' },
            ].map((row) => {
              const pct = Math.round((row.count / totalDel) * 100);
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-700 font-medium">{row.label}</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {row.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${row.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {matchLookup && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700">14th NDC Verification</span>
                <span className="font-mono text-emerald-800 tabular-nums">
                  {verifiedRosterCount} / {delegates.length} in view
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                <span>{verifiedRosterCount} official matches</span>
                <span>{unlinkedRosterCount} local/unlinked</span>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-slate-700">Campaign Goal Progress</span>
              <span className="font-mono font-semibold text-emerald-800 tabular-nums">
                {goalProgress}%
              </span>
            </div>
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500"
                style={{ width: `${goalProgress}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {settings.defaultCurrency} {verifiedTotal.toLocaleString()} /{' '}
              {settings.fundraisingGoal.toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      {/* 14th National Delegate Conference Alignment Panel */}
      {matchLookup && (
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-base text-slate-900">
                14th National Delegate List Alignment
              </h3>
              <p className="text-xs text-slate-500">
                Live cross-check of the active roster against all{' '}
                {matchLookup.totalOfficial.toLocaleString()} endorsed SLPP 2025 delegates
              </p>
            </div>
            {onOpenDelegatesMerge && (
              <button
                type="button"
                onClick={onOpenDelegatesMerge}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-amber-400 text-[#052E16] text-xs font-bold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
              >
                <GitMerge className="w-3.5 h-3.5" />
                Open Merge Settings
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Official List</div>
              <div className="font-mono text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                {matchLookup.totalOfficial.toLocaleString()}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
              <div className="text-[11px] font-semibold text-emerald-700 uppercase">Matched</div>
              <div className="font-mono text-xl font-bold text-emerald-900 tabular-nums mt-0.5">
                {matchLookup.matchedOfficialCount.toLocaleString()}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200">
              <div className="text-[11px] font-semibold text-amber-800 uppercase">Pending Merge</div>
              <div className="font-mono text-xl font-bold text-amber-800 tabular-nums mt-0.5">
                {matchLookup.pendingOfficialCount.toLocaleString()}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase">
                <span>Coverage</span>
                <span className="font-mono text-emerald-800 tabular-nums">
                  {matchLookup.coveragePct}%
                </span>
              </div>
              <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden mt-2">
                <div
                  className="h-full bg-emerald-700 transition-all duration-300"
                  style={{ width: `${Math.min(100, matchLookup.coveragePct)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2.5">
                Regional Official List Coverage
              </h4>
              <div className="space-y-2.5">
                {matchLookup.regionStats.map((reg) => (
                  <div key={reg.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium truncate pr-2">{reg.label}</span>
                      <span className="font-mono text-[11px] text-slate-600 tabular-nums shrink-0">
                        {reg.matched} / {reg.total} ({reg.pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-700"
                        style={{ width: `${Math.min(100, reg.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-700 mb-2.5">
                Top Delegate Categories (Matched / Official)
              </h4>
              <div className="space-y-2.5">
                {[...matchLookup.categoryStats]
                  .sort((a, b) => b.total - a.total)
                  .slice(0, 7)
                  .map((cat) => (
                    <div key={cat.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 font-medium truncate pr-2">{cat.label}</span>
                        <span className="font-mono text-[11px] text-slate-600 tabular-nums shrink-0">
                          {cat.matched} / {cat.total} ({cat.pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${Math.min(100, cat.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
