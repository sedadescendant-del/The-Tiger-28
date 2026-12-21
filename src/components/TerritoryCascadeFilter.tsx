import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { TerritoryFilter, TerritoryUnit } from '../types/campaign';

interface Props {
  territories: TerritoryUnit[];
  filter: TerritoryFilter;
  onChange: (next: TerritoryFilter) => void;
  compact?: boolean;
}

export const EMPTY_TERRITORY_FILTER: TerritoryFilter = {
  regionId: '',
  districtId: '',
  constituentId: '',
  sectionId: '',
  zoneId: '',
};

export const TerritoryCascadeFilter: React.FC<Props> = ({
  territories,
  filter,
  onChange,
  compact = false,
}) => {
  const regions = territories.filter((t) => t.level === 'region');
  const districts = territories.filter(
    (t) => t.level === 'district' && (!filter.regionId || t.regionId === filter.regionId)
  );
  const constituents = territories.filter(
    (t) =>
      t.level === 'constituent' &&
      (!filter.regionId || t.regionId === filter.regionId) &&
      (!filter.districtId || t.districtId === filter.districtId)
  );
  const sections = territories.filter(
    (t) =>
      t.level === 'section' &&
      (!filter.regionId || t.regionId === filter.regionId) &&
      (!filter.districtId || t.districtId === filter.districtId) &&
      (!filter.constituentId || t.constituentId === filter.constituentId)
  );
  const zones = territories.filter(
    (t) =>
      t.level === 'zone' &&
      (!filter.regionId || t.regionId === filter.regionId) &&
      (!filter.districtId || t.districtId === filter.districtId) &&
      (!filter.constituentId || t.constituentId === filter.constituentId) &&
      (!filter.sectionId || t.sectionId === filter.sectionId)
  );

  const hasFilter = Boolean(
    filter.regionId ||
      filter.districtId ||
      filter.constituentId ||
      filter.sectionId ||
      filter.zoneId
  );

  const selectClass =
    'w-full bg-white text-slate-900 border border-emerald-200 rounded-lg px-3 py-2 text-xs md:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600';

  return (
    <div className="bg-emerald-950/65 border border-emerald-700/45 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-sm font-semibold text-emerald-50">
            Territorial Command Hierarchy
          </h3>
          <p className="text-xs text-emerald-200/70">
            Region · District · Constituent · Section · Zone
          </p>
        </div>
        {hasFilter && (
          <button
            type="button"
            onClick={() => onChange(EMPTY_TERRITORY_FILTER)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-amber-200 bg-emerald-900/80 border border-emerald-700/60 hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Hierarchy
          </button>
        )}
      </div>

      <div
        className={`grid gap-2.5 ${
          compact
            ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'
            : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5'
        }`}
      >
        <div>
          <label className="block text-[11px] font-medium text-emerald-200/80 mb-1">
            1. Region
          </label>
          <select
            value={filter.regionId}
            onChange={(e) =>
              onChange({
                regionId: e.target.value,
                districtId: '',
                constituentId: '',
                sectionId: '',
                zoneId: '',
              })
            }
            className={selectClass}
          >
            <option value="">All Regions ({regions.length})</option>
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-emerald-200/80 mb-1">
            2. District
          </label>
          <select
            value={filter.districtId}
            onChange={(e) =>
              onChange({
                ...filter,
                districtId: e.target.value,
                constituentId: '',
                sectionId: '',
                zoneId: '',
              })
            }
            className={selectClass}
          >
            <option value="">All Districts ({districts.length})</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-emerald-200/80 mb-1">
            3. Constituent
          </label>
          <select
            value={filter.constituentId}
            onChange={(e) =>
              onChange({
                ...filter,
                constituentId: e.target.value,
                sectionId: '',
                zoneId: '',
              })
            }
            className={selectClass}
          >
            <option value="">All Constituents ({constituents.length})</option>
            {constituents.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-emerald-200/80 mb-1">
            4. Section
          </label>
          <select
            value={filter.sectionId}
            onChange={(e) =>
              onChange({
                ...filter,
                sectionId: e.target.value,
                zoneId: '',
              })
            }
            className={selectClass}
          >
            <option value="">All Sections ({sections.length})</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-emerald-200/80 mb-1">
            5. Zone
          </label>
          <select
            value={filter.zoneId}
            onChange={(e) =>
              onChange({
                ...filter,
                zoneId: e.target.value,
              })
            }
            className={selectClass}
          >
            <option value="">All Zones ({zones.length})</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
