import React from 'react';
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
} from 'recharts';
import { FileSpreadsheet, FileText, Users, MapPin, Wallet, Activity } from 'lucide-react';
import type {
  CampaignSettings,
  DelegateRecord,
  DonationRecord,
  GpsCheckIn,
  TerritoryFilter,
  TerritoryUnit,
} from '../types/campaign';
import { formatTimestamp, toIsoString } from '../lib/firebase';

interface Props {
  delegates: DelegateRecord[];
  donations: DonationRecord[];
  territories: TerritoryUnit[];
  checkIns: GpsCheckIn[];
  settings: CampaignSettings;
  filter: TerritoryFilter;
  onExportPdf: () => void;
  onExportExcel: () => void;
}

export const AnalyticsDashboard: React.FC<Props> = ({
  delegates,
  donations,
  territories,
  checkIns,
  settings,
  filter,
  onExportPdf,
  onExportExcel,
}) => {
  const regions = territories.filter((t) => t.level === 'region');
  const zones = territories.filter(
    (t) =>
      t.level === 'zone' &&
      (!filter.regionId || t.regionId === filter.regionId) &&
      (!filter.districtId || t.districtId === filter.districtId) &&
      (!filter.constituentId || t.constituentId === filter.constituentId) &&
      (!filter.sectionId || t.sectionId === filter.sectionId) &&
      (!filter.zoneId || t.id === filter.zoneId)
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

  // Regional Chart Data
  const regionChartData = regions.map((reg) => {
    const regDelegates = delegates.filter((d) => d.regionId === reg.id).length;
    const regZones = territories.filter((t) => t.level === 'zone' && t.regionId === reg.id);
    const regDon = verifiedDonations
      .filter((d) => d.regionId === reg.id)
      .reduce((s, d) => s + d.amount, 0);
    return {
      name: reg.name.replace(' Region', ''),
      delegates: regDelegates,
      zones: regZones.length,
      donationsK: Math.round(regDon / 100) / 10,
    };
  });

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

  // Demographics Breakdown
  const maleCount = delegates.filter((d) => d.sex === 'Male').length;
  const femaleCount = delegates.filter((d) => d.sex === 'Female').length;
  const otherCount = delegates.filter((d) => d.sex === 'Other').length;
  const totalDel = Math.max(1, delegates.length);

  // Level counts
  const levelCounts = {
    Regions: territories.filter((t) => t.level === 'region').length,
    Districts: territories.filter((t) => t.level === 'district').length,
    Constituents: territories.filter((t) => t.level === 'constituent').length,
    Sections: territories.filter((t) => t.level === 'section').length,
    Zones: territories.filter((t) => t.level === 'zone').length,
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
            <span>Grassroots Delegates</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {delegates.length}
          </div>
          <p className="text-xs text-slate-500 mt-1.5">
            {delegates.filter((d) => d.status === 'on_field').length} on field ·{' '}
            {delegates.filter((d) => d.status === 'active').length} standby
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

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5">
          <div className="mb-4">
            <h3 className="font-display font-bold text-base text-slate-900">
              Regional Mobilization & Zone Footprint
            </h3>
            <p className="text-xs text-slate-500">
              Registered delegates vs configured operational zones per region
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
                  <Bar dataKey="delegates" name="Delegates" fill="#059669" radius={[4, 4, 0, 0]} />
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
              {checkIns.slice(0, 4).map((c) => (
                <div key={c.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{c.delegateName}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-600">{c.territoryPath}</span>
                  </div>
                  <div className="font-mono text-slate-500 tabular-nums">
                    {c.lat.toFixed(4)}, {c.lng.toFixed(4)} · {formatTimestamp(c.createdAt)}
                  </div>
                </div>
              ))}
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
    </div>
  );
};
