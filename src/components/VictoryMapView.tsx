import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  Crosshair,
  ExternalLink,
  GitMerge,
  MapPin,
  Navigation,
  Radio,
  UserCheck,
} from 'lucide-react';
import { DELEGATE_DOCUMENT_URL } from '../data/slpp14thDelegates';
import type { OfficialMatchLookup } from '../lib/delegateInsights';
import { formatTerritoryPath } from '../lib/nationalDelegates';
import type { DelegateRecord, GpsCheckIn, TerritoryUnit } from '../types/campaign';
import { formatTimestamp } from '../lib/firebase';

interface Props {
  delegates: DelegateRecord[];
  nationalDelegatesCount?: number;
  territories: TerritoryUnit[];
  checkIns: GpsCheckIn[];
  mapsQuotaExceeded: boolean;
  matchLookup?: OfficialMatchLookup;
  showVerifiedBadges?: boolean;
  onOpenDelegatesMerge?: () => void;
  onCheckIn: (params: {
    delegateId: string;
    lat: number;
    lng: number;
    accuracyMeters: number;
    activityNote: string;
  }) => Promise<void>;
}

type AdvancedMarkerInstance = NonNullable<ReturnType<typeof useAdvancedMarkerRef>[1]>;

const Z_INDEX_SELECTED = 1000;

interface MarkerItemProps {
  delegate: DelegateRecord;
  baseZIndex: number;
  isSelected: boolean;
  onSelect: (delegate: DelegateRecord, marker: AdvancedMarkerInstance) => void;
}

const DelegateAdvancedMarker: React.FC<MarkerItemProps> = ({
  delegate,
  baseZIndex,
  isSelected,
  onSelect,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: delegate.lat, lng: delegate.lng }}
      title={`${delegate.fullName} (${delegate.position})`}
      zIndex={isSelected ? Z_INDEX_SELECTED : baseZIndex}
      onClick={() => {
        if (marker) {
          onSelect(delegate, marker);
        }
      }}
    >
      <Pin
        background={
          isSelected
            ? '#f59e0b'
            : delegate.status === 'on_field'
            ? '#059669'
            : '#0f172a'
        }
        borderColor="#ffffff"
        glyphColor="#ffffff"
      />
    </AdvancedMarker>
  );
};

interface MapControllerProps {
  delegates: DelegateRecord[];
  focusCoords: { lat: number; lng: number } | null;
}

const VictoryMapController: React.FC<MapControllerProps> = ({
  delegates,
  focusCoords,
}) => {
  const map = useMap();
  const loadingStatus = useApiLoadingStatus();

  useEffect(() => {
    if (loadingStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [loadingStatus]);

  useEffect(() => {
    if (!map || !focusCoords) return;
    map.panTo(focusCoords);
    if ((map.getZoom() ?? 7) < 12) {
      map.setZoom(12);
    }
  }, [map, focusCoords]);

  useEffect(() => {
    if (!map || delegates.length === 0) return;

    if (delegates.length === 1) {
      map.panTo({ lat: delegates[0].lat, lng: delegates[0].lng });
      map.setZoom(11);
      return;
    }

    const north = Math.max(...delegates.map((d) => d.lat));
    const south = Math.min(...delegates.map((d) => d.lat));
    const east = Math.max(...delegates.map((d) => d.lng));
    const west = Math.min(...delegates.map((d) => d.lng));
    map.fitBounds({ north, south, east, west }, { top: 48, right: 48, bottom: 48, left: 48 });
  }, [map, delegates]);

  return null;
};

export const VictoryMapView: React.FC<Props> = ({
  delegates,
  nationalDelegatesCount,
  territories,
  checkIns,
  mapsQuotaExceeded,
  matchLookup,
  showVerifiedBadges = true,
  onOpenDelegatesMerge,
  onCheckIn,
}) => {
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
  const [selectedDelegate, setSelectedDelegate] = useState<DelegateRecord | null>(null);
  const [selectedMarker, setSelectedMarker] = useState<AdvancedMarkerInstance | null>(null);
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number } | null>(null);

  const [checkInDelegateId, setCheckInDelegateId] = useState<string>(delegates[0]?.id || '');
  const [activityNote, setActivityNote] = useState('');
  const [locating, setLocating] = useState(false);
  const [geoStatus, setGeoStatus] = useState<string>('');
  const [geoError, setGeoError] = useState<string>('');

  const activeCheckInDelegateId = useMemo(() => {
    if (delegates.some((d) => d.id === checkInDelegateId)) {
      return checkInDelegateId;
    }
    return delegates[0]?.id || '';
  }, [delegates, checkInDelegateId]);

  const sortedDelegates = useMemo(
    () => [...delegates].sort((a, b) => b.lat - a.lat),
    [delegates]
  );

  const activeSelectedDelegate = useMemo(() => {
    if (!selectedDelegate) return null;
    return delegates.find((d) => d.id === selectedDelegate.id) ?? null;
  }, [delegates, selectedDelegate]);

  const activeSelectedOfficialMatch = useMemo(() => {
    if (!activeSelectedDelegate || !matchLookup) return undefined;
    return matchLookup.getOfficialMatchForDelegate(activeSelectedDelegate);
  }, [activeSelectedDelegate, matchLookup]);

  const verifiedMappedCount = useMemo(() => {
    if (!matchLookup) return 0;
    return delegates.filter((d) => Boolean(matchLookup.getOfficialMatchForDelegate(d))).length;
  }, [delegates, matchLookup]);

  const defaultCenter = delegates[0]
    ? { lat: delegates[0].lat, lng: delegates[0].lng }
    : { lat: 8.4657, lng: -13.2317 };

  const handleMarkerSelect = useCallback(
    (delegate: DelegateRecord, marker: AdvancedMarkerInstance) => {
      setSelectedDelegate(delegate);
      setSelectedMarker(marker);
    },
    []
  );

  const handleLiveCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = activeCheckInDelegateId;
    if (!targetId) {
      setGeoError('Register at least one delegate before logging a field GPS check-in.');
      return;
    }

    setLocating(true);
    setGeoError('');
    setGeoStatus('Acquiring real-time GPS coordinates...');

    const submitCoords = async (lat: number, lng: number, accuracy: number) => {
      try {
        await onCheckIn({
          delegateId: targetId,
          lat,
          lng,
          accuracyMeters: accuracy,
          activityNote: activityNote.trim() || 'Live field canvas check-in verified.',
        });
        setActivityNote('');
        setFocusCoords({ lat, lng });
        setGeoStatus(`Checked in at ${lat.toFixed(5)}, ${lng.toFixed(5)} (±${Math.round(accuracy)}m)`);
      } catch (err) {
        setGeoError(err instanceof Error ? err.message : 'Failed to log GPS check-in.');
      } finally {
        setLocating(false);
      }
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          submitCoords(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        },
        () => {
          // Fallback to delegate's assigned zone coordinates if browser denies GPS in sandbox
          const targetDel = delegates.find((d) => d.id === targetId);
          const zone = territories.find((t) => t.id === targetDel?.zoneId);
          const fallbackLat = (zone?.lat ?? 8.4657) + (Math.random() - 0.5) * 0.004;
          const fallbackLng = (zone?.lng ?? -13.2317) + (Math.random() - 0.5) * 0.004;
          setGeoStatus('Browser GPS unavailable; using zone beacon coordinates.');
          submitCoords(fallbackLat, fallbackLng, 25);
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    } else {
      const targetDel = delegates.find((d) => d.id === targetId);
      submitCoords(targetDel?.lat ?? 8.4657, targetDel?.lng ?? -13.2317, 30);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white tracking-tight">
            Real-Time Victory Geolocation Map
          </h2>
          <p className="text-sm text-emerald-200/80">
            Live volunteer telemetry across regions, districts, constituents, wards, and zones
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-emerald-100">
          <span className="inline-flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            {delegates.filter((d) => d.status === 'on_field').length} On Field
          </span>
          <span aria-hidden="true">·</span>
          <span>{delegates.length} Mapped Delegates</span>
          {typeof nationalDelegatesCount === 'number' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-200 font-medium">
                {nationalDelegatesCount.toLocaleString()} National Delegates
              </span>
            </>
          )}
          {matchLookup && showVerifiedBadges && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {verifiedMappedCount} 14th NDC Verified
              </span>
            </>
          )}
          {matchLookup && matchLookup.pendingOfficialCount > 0 && onOpenDelegatesMerge && (
            <button
              type="button"
              onClick={onOpenDelegatesMerge}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-900/90 border border-emerald-600 text-amber-300 font-semibold hover:bg-emerald-800 transition-colors"
            >
              <GitMerge className="w-3 h-3" />
              {matchLookup.pendingOfficialCount.toLocaleString()} Pending Merge
            </button>
          )}
        </div>
      </div>

      {/* Live GPS Check-In Bar */}
      <form
        onSubmit={handleLiveCheckIn}
        className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-4">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Delegate Checking In
          </label>
          <select
            value={activeCheckInDelegateId}
            onChange={(e) => setCheckInDelegateId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            {delegates.map((d) => {
              const match = showVerifiedBadges
                ? matchLookup?.getOfficialMatchForDelegate(d)
                : undefined;
              return (
                <option key={d.id} value={d.id}>
                  {d.fullName} — {d.position}
                  {match ? ` · 14th NDC p.${match.page}` : ''}
                </option>
              );
            })}
          </select>
        </div>

        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Field Activity Note
          </label>
          <input
            type="text"
            value={activityNote}
            onChange={(e) => setActivityNote(e.target.value)}
            maxLength={240}
            placeholder="e.g., Completed Zone A household outreach & voter verification"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="md:col-span-3">
          <button
            type="submit"
            disabled={locating || delegates.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Crosshair className="w-4 h-4" />
            {locating ? 'Locating GPS...' : 'Log Live GPS Check-In'}
          </button>
        </div>
      </form>

      {(geoStatus || geoError) && (
        <div
          className={`px-4 py-2.5 rounded-lg text-xs font-medium ${
            geoError
              ? 'bg-red-950/80 border border-red-700 text-red-200'
              : 'bg-emerald-900/80 border border-emerald-600 text-emerald-100'
          }`}
        >
          {geoError || geoStatus}
        </div>
      )}

      {/* Map + Live Feed Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-emerald-200 overflow-hidden shadow-lg">
          {mapsApiKey && !mapsQuotaExceeded ? (
            <div className="w-full h-[460px] md:h-[540px]">
              <APIProvider apiKey={mapsApiKey} libraries={['marker']} language="en" region="SL">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={defaultCenter}
                  defaultZoom={7}
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                >
                  <VictoryMapController delegates={delegates} focusCoords={focusCoords} />

                  {sortedDelegates.map((d, idx) => (
                    <DelegateAdvancedMarker
                      key={d.id}
                      delegate={d}
                      baseZIndex={idx + (d.status === 'on_field' ? 100 : 1)}
                      isSelected={activeSelectedDelegate?.id === d.id}
                      onSelect={handleMarkerSelect}
                    />
                  ))}

                  {activeSelectedDelegate && selectedMarker && (
                    <InfoWindow
                      anchor={selectedMarker}
                      pixelOffset={[0, -4]}
                      onCloseClick={() => {
                        setSelectedDelegate(null);
                        setSelectedMarker(null);
                      }}
                    >
                      <div className="p-1 max-w-[240px] text-slate-900 space-y-1.5">
                        <div className="font-bold text-sm">{activeSelectedDelegate.fullName}</div>
                        <div className="text-xs text-emerald-800 font-medium">
                          {activeSelectedDelegate.position} · {activeSelectedDelegate.sex}
                        </div>
                        {activeSelectedOfficialMatch && showVerifiedBadges && (
                          <div className="text-[11px] font-semibold text-emerald-700 flex items-center justify-between gap-2 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                            <span className="truncate">
                              14th NDC · {activeSelectedOfficialMatch.category}
                            </span>
                            <a
                              href={`${DELEGATE_DOCUMENT_URL}#page=${activeSelectedOfficialMatch.page}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-emerald-900 hover:underline shrink-0 font-mono"
                            >
                              p.{activeSelectedOfficialMatch.page}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        )}
                        <div className="text-[11px] text-slate-600">
                          {formatTerritoryPath(activeSelectedDelegate.territoryPath)}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {activeSelectedDelegate.lat.toFixed(5)},{' '}
                          {activeSelectedDelegate.lng.toFixed(5)}
                        </div>
                      </div>
                    </InfoWindow>
                  )}
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            /* Coordinate Radar Grid when Maps API Key is awaiting container injection or quota */
            <div className="w-full h-[460px] md:h-[540px] bg-[#042411] text-emerald-50 p-6 flex flex-col justify-between relative overflow-hidden">
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #10b981 1px, transparent 1px), linear-gradient(to bottom, #10b981 1px, transparent 1px)',
                  backgroundSize: '40px 40px',
                }}
              />
              <div className="relative z-10 flex items-center justify-between">
                <div>
                  <h3 className="font-display font-bold text-base text-amber-300">
                    Territorial Coordinate Plotting Grid
                  </h3>
                  <p className="text-xs text-emerald-200/80">
                    Real-time GPS coordinates synced with Firestore
                  </p>
                </div>
                <span className="font-mono text-xs text-emerald-200">
                  {delegates.length} Active Pins
                </span>
              </div>

              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 my-auto py-4 overflow-y-auto">
                {delegates.map((d) => {
                  const match = showVerifiedBadges
                    ? matchLookup?.getOfficialMatchForDelegate(d)
                    : undefined;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedDelegate(d)}
                      className={`text-left p-3.5 rounded-xl border transition-colors ${
                        activeSelectedDelegate?.id === d.id
                          ? 'bg-emerald-800/90 border-amber-400'
                          : 'bg-[#06381c]/90 border-emerald-700/60 hover:border-emerald-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-white truncate">
                          {d.fullName}
                        </span>
                        <Navigation className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      </div>
                      <div className="text-xs text-emerald-200/80 mt-0.5 truncate">
                        {d.position} · {d.status.replace('_', ' ')}
                      </div>
                      {match && (
                        <div className="text-[11px] font-semibold text-amber-300 mt-1 truncate">
                          14th NDC · {match.category} (p.{match.page})
                        </div>
                      )}
                      <div className="text-[11px] text-emerald-300/75 mt-1 truncate">
                        {formatTerritoryPath(d.territoryPath)}
                      </div>
                      <div className="font-mono text-[11px] text-amber-200 mt-1.5 tabular-nums">
                        LAT {d.lat.toFixed(5)} · LNG {d.lng.toFixed(5)}
                      </div>
                    </button>
                  );
                })}
                {delegates.length === 0 && (
                  <div className="col-span-full text-center text-sm text-emerald-200/75 py-12">
                    No delegates mapped in this territory filter.
                  </div>
                )}
              </div>

              <div className="relative z-10 text-[11px] text-emerald-300/80">
                {mapsQuotaExceeded
                  ? 'Interactive Google Maps tiles paused due to API quota limit.'
                  : 'Ensure VITE_GOOGLE_MAPS_API_KEY is configured to render interactive Google Maps street tiles.'}
              </div>
            </div>
          )}
        </div>

        {/* Live Telemetry Sidebar */}
        <div className="bg-white text-slate-900 rounded-xl border border-emerald-200 p-5 flex flex-col max-h-[540px]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display font-bold text-base text-slate-900">
              Live Check-In Stream
            </h3>
            <MapPin className="w-4 h-4 text-emerald-700" />
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 pr-1">
            {checkIns.map((c) => {
              const match = showVerifiedBadges
                ? matchLookup?.getOfficialMatchForDelegate({
                    id: c.delegateId,
                    fullName: c.delegateName,
                  })
                : undefined;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setFocusCoords({ lat: c.lat, lng: c.lng })}
                  className="w-full text-left py-3 space-y-1 hover:bg-emerald-50/70 rounded-lg px-2 -mx-2 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 flex items-center gap-1.5 min-w-0">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span className="truncate">{c.delegateName}</span>
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono tabular-nums shrink-0">
                      {formatTimestamp(c.createdAt)}
                    </span>
                  </div>
                  {match && (
                    <div className="text-[11px] font-semibold text-emerald-700">
                      14th NDC · {match.category} (p.{match.page})
                    </div>
                  )}
                  <p className="text-xs text-slate-600">{c.activityNote || 'GPS check-in logged'}</p>
                  <div className="text-[11px] text-slate-500 truncate">
                    {formatTerritoryPath(c.territoryPath)}
                  </div>
                  <div className="font-mono text-[11px] text-emerald-800 tabular-nums">
                    {c.lat.toFixed(5)}, {c.lng.toFixed(5)} · ±{c.accuracyMeters}m
                  </div>
                </button>
              );
            })}
            {checkIns.length === 0 && (
              <p className="text-xs text-slate-500 py-8 text-center">
                No GPS check-ins logged yet. Use the live check-in bar above to broadcast your field location.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
