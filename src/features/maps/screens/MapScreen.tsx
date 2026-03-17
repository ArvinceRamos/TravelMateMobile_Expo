import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import * as Location from 'expo-location';
import AppScreen from '../../../components/common/AppScreen';
import { theme } from '../../../config/theme';
import { useItineraryStore } from '../../../store/itinerary.store';
import { useMapStore } from '../../../store/map.store';
import type { LatLng, PlaceSuggestion, ResolvedPlace, RouteResult } from '../../../services/api/maps';
import { buildRoute, getMapsApiKeyStatus, resolvePlace } from '../../../services/api/maps';
import { approxDistanceKm, deriveAnchorLabel } from '../logic/routeParsing';
import { parseItineraryStops } from '../logic/itineraryStops';
import PlaceCard from '../components/PlaceCard';
import PlaceSearchInput from '../components/PlaceSearchInput';
import RouteCard from '../components/RouteCard';
import TransportModeTabs from '../components/TransportModeTabs';

const DEFAULT_REGION = {
  latitude: 12.8797,
  longitude: 121.774,
  latitudeDelta: 8,
  longitudeDelta: 8,
};

type PreviewStopRecord = Record<string, unknown>;

type ResolvedStop = {
  id: string;
  day: number | null;
  order?: number | null;
  label: string;
  baseQuery: string;
  isStructured: boolean;
  location: LatLng;
};

type StopCandidate = {
  id: string;
  day: number | null;
  order?: number | null;
  label: string;
  baseQuery: string;
  isStructured: boolean;
  area?: string;
  city?: string;
  country?: string;
  location?: LatLng | null;
};

function toRegion(points: LatLng[]) {
  if (!points.length) return DEFAULT_REGION;

  const lats = points.map((item) => item.lat);
  const lngs = points.map((item) => item.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max(0.03, (maxLat - minLat) * 1.6),
    longitudeDelta: Math.max(0.03, (maxLng - minLng) * 1.6),
  };
}

function dayFromStop(stop: PreviewStopRecord): number | null {
  const raw = stop.day ?? stop.dayNumber;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function labelFromStop(stop: PreviewStopRecord): string {
  const candidates = [stop.label, stop.name, stop.query, stop.placeName, stop.title];
  const match = candidates.find((value) => typeof value === 'string' && String(value).trim());
  return String(match || '').trim();
}

function stopLocationFromRecord(stop: PreviewStopRecord): LatLng | null {
  if (!stop.location || typeof stop.location !== 'object') return null;

  const lat = Number((stop.location as { lat?: unknown; latitude?: unknown }).lat ?? (stop.location as { latitude?: unknown }).latitude);
  const lng = Number((stop.location as { lng?: unknown; longitude?: unknown }).lng ?? (stop.location as { longitude?: unknown }).longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function anchorLabelFromPreview(
  preview: { anchor?: Record<string, unknown> | null; cleanReply?: string } | null,
  itinerary: {
    title?: string | null;
    text?: string | null;
    anchor?: Record<string, unknown> | null;
  } | null,
) {
  const previewAnchor = preview?.anchor;
  const itineraryAnchor = itinerary?.anchor;

  const candidates = [
    previewAnchor?.query,
    previewAnchor?.label,
    previewAnchor?.name,
    previewAnchor?.title,
    itineraryAnchor?.query,
    itineraryAnchor?.label,
    itineraryAnchor?.name,
    itineraryAnchor?.title,
    itinerary?.title,
  ];

  const direct = candidates.find((value) => typeof value === 'string' && String(value).trim());
  if (direct) return String(direct).trim();

  if (itinerary) {
    const derived = deriveAnchorLabel(itinerary);
    if (derived) return derived;
  }

  if (preview?.cleanReply) {
    const derived = deriveAnchorLabel({ title: '', text: preview.cleanReply });
    if (derived) return derived;
  }

  return '';
}

function buildStopQueries(stop: StopCandidate & {
  area?: string;
  city?: string;
  country?: string;
}, anchorLabel: string): string[] {
  const label = String(stop.label || '').trim();
  const area = String(stop.area || '').trim();
  const city = String(stop.city || '').trim();
  const country = String(stop.country || '').trim();
  const base = String(stop.baseQuery || label || '').trim();

  if (!label && !base) return [];

  const values = [
    [label, area, city, country].filter(Boolean).join(', '),
    [label, city, country].filter(Boolean).join(', '),
    base,
    anchorLabel ? `${label}, ${anchorLabel}` : '',
    label,
  ].filter(Boolean);

  return [...new Set(values.map((value) => String(value).trim()).filter((value) => value.length >= 3))];
}

function buildResolvedStopKey(stop: {
  id?: string | null;
  day?: number | null;
  order?: number | null;
  baseQuery?: string | null;
  location: LatLng;
}) {
  return [
    stop.id || 'resolved',
    stop.day ?? 'no-day',
    stop.order ?? 'no-order',
    stop.baseQuery || 'no-query',
    stop.location.lat.toFixed(5),
    stop.location.lng.toFixed(5),
  ].join(':');
}

export default function MapScreen() {
  const travelMode = useMapStore((state) => state.travelMode);
  const originQuery = useMapStore((state) => state.originQuery);
  const destinationQuery = useMapStore((state) => state.destinationQuery);
  const originPlace = useMapStore((state) => state.originPlace);
  const destinationPlace = useMapStore((state) => state.destinationPlace);
  const preview = useMapStore((state) => state.preview);
  const activeItineraryId = useMapStore((state) => state.activeItineraryId);
  const setTravelMode = useMapStore((state) => state.setTravelMode);
  const setRouteDraft = useMapStore((state) => state.setRouteDraft);
  const setOriginPlace = useMapStore((state) => state.setOriginPlace);
  const setDestinationPlace = useMapStore((state) => state.setDestinationPlace);
  const clearRouteDraft = useMapStore((state) => state.clearRouteDraft);
  const clearPreview = useMapStore((state) => state.clearPreview);
  const setActiveItinerary = useMapStore((state) => state.setActiveItinerary);

  const itinerary = useItineraryStore((state) => state.getItineraryById(activeItineraryId));
  const mapRef = useRef<MapView | null>(null);
  const routeRequestIdRef = useRef(0);
  const stopRequestIdRef = useRef(0);
  const [currentLocation, setCurrentLocation] = useState<ResolvedPlace | null>(null);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);
  const [resolvedStops, setResolvedStops] = useState<ResolvedStop[]>([]);
  const [stopsLoading, setStopsLoading] = useState(false);
  const [stopsError, setStopsError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | 'all'>('all');
  const [anchorCenter, setAnchorCenter] = useState<LatLng | null>(null);

  const mapsKeyStatus = getMapsApiKeyStatus();

  const itineraryLabel = useMemo(() => {
    if (itinerary) return itinerary.title;
    if (preview?.anchor) return anchorLabelFromPreview(preview, itinerary);
    return '';
  }, [itinerary, preview]);

  const anchorLabel = useMemo(() => anchorLabelFromPreview(preview, itinerary), [itinerary, preview]);

const previewStops = useMemo<StopCandidate[]>(() => {
  const previewData = preview as
    | {
        mapStops?: PreviewStopRecord[];
        stops?: PreviewStopRecord[];
      }
    | null
    | undefined;

  const itineraryData = itinerary as
    | {
        mapStops?: PreviewStopRecord[] | null;
      }
    | null
    | undefined;

  const fromStructured: PreviewStopRecord[] = Array.isArray(previewData?.mapStops)
    ? previewData.mapStops
    : Array.isArray(itineraryData?.mapStops)
      ? itineraryData.mapStops
      : Array.isArray(previewData?.stops)
        ? previewData.stops
        : [];

  if (fromStructured.length > 0) {
    return fromStructured
      .map((stop: PreviewStopRecord, index: number): StopCandidate => {
        const row = (stop || {}) as PreviewStopRecord;
        const label = labelFromStop(row);
        const location = stopLocationFromRecord(row);

        const area = String(row.area || '').trim();
        const city = String(row.city || '').trim();
        const country = String(row.country || '').trim();
        const rawOrder = Number(row.order);
        const order = Number.isFinite(rawOrder) && rawOrder > 0 ? rawOrder : null;

        const strongQuery = [label, area, city, country].filter(Boolean).join(', ');
        const mediumQuery = [label, city, country].filter(Boolean).join(', ');

        const baseQuery = String(
          row.query ||
            strongQuery ||
            mediumQuery ||
            label,
        ).trim();

        const isStructured = Boolean(
          row.isStructured ||
            row.isExact ||
            location ||
            (label && city && country),
        );

        return {
          id: String(row.id || `${dayFromStop(row) || 'no-day'}-${order || index}-${baseQuery || label || index}`),
          day: dayFromStop(row),
          order,
          label,
          baseQuery,
          isStructured,
          area,
          city,
          country,
          location,
        };
      })
      .filter((item: StopCandidate) => Boolean(item.label));
  }

  if (!itinerary?.text) return [];

  const parsed = parseItineraryStops(itinerary.text);
  return parsed.days.flatMap((day) =>
    day.candidates.map((candidate, index) => ({
      id: `${day.day}-${index}-${candidate}`,
      day: day.day,
      order: index + 1,
      label: candidate,
      baseQuery: candidate,
      isStructured: false,
      location: null,
    })),
  );
}, [itinerary, preview]);

  const availableDays = useMemo(() => {
    const values = new Set<number>();
    previewStops.forEach((item) => {
      if (item.day) values.add(item.day);
    });
    return [...values].sort((a, b) => a - b);
  }, [previewStops]);

  const visibleStops = useMemo(() => {
    return resolvedStops.filter((item) => (selectedDay === 'all' ? true : item.day === selectedDay));
  }, [resolvedStops, selectedDay]);

  const routePoints = useMemo(() => {
    if (routeResult?.polyline?.length) return routeResult.polyline;
    if (visibleStops.length > 0) return visibleStops.map((item) => item.location);
    return [originPlace?.location, destinationPlace?.location].filter(Boolean) as LatLng[];
  }, [destinationPlace?.location, originPlace?.location, routeResult?.polyline, visibleStops]);

  useEffect(() => {
    if (selectedDay === 'all') return;
    if (!availableDays.includes(selectedDay)) {
      setSelectedDay('all');
    }
  }, [availableDays, selectedDay]);

  const focusMap = useCallback((points: LatLng[]) => {
    if (!mapRef.current || !points.length) return;
    mapRef.current.animateToRegion(toRegion(points), 300);
  }, []);

  useEffect(() => {
    let cancelled = false;

    if (!anchorLabel) {
      setAnchorCenter(null);
      return;
    }

    resolvePlace({
      query: anchorLabel,
      bias: currentLocation?.location || originPlace?.location || null,
      restrictToCircle: false,
      radiusMeters: 50000,
    })
      .then((place) => {
        if (cancelled) return;
        setAnchorCenter(place.location);
      })
      .catch(() => {
        if (!cancelled) setAnchorCenter(null);
      });

    return () => {
      cancelled = true;
    };
  }, [anchorLabel, currentLocation?.location, originPlace?.location]);

  const handleUseCurrentLocation = useCallback(async () => {
    setLoadingLocation(true);
    setRouteError(null);

    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        throw new Error('Location permission was denied. You can still type your origin manually.');
      }

      const result = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coords = {
        lat: result.coords.latitude,
        lng: result.coords.longitude,
      };

      const place = {
        id: `${coords.lat},${coords.lng}`,
        title: 'Current location',
        subtitle: `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`,
        description: 'Current location',
        location: coords,
      } satisfies ResolvedPlace;

      setCurrentLocation(place);
      setOriginPlace(place);
      focusMap([coords]);
    } catch (error) {
      setRouteError(error instanceof Error ? error.message : 'Could not load your current location.');
    } finally {
      setLoadingLocation(false);
    }
  }, [focusMap, setOriginPlace]);

  const handleResolveSelection = useCallback(
    async (
      target: 'origin' | 'destination',
      item: PlaceSuggestion,
    ) => {
      setRouteError(null);

      try {
        const resolved = item.location
          ? ({ ...item, location: item.location } as ResolvedPlace)
          : await resolvePlace({ placeId: item.id, query: item.description, bias: currentLocation?.location || anchorCenter || null });

        if (target === 'origin') {
          setOriginPlace(resolved);
        } else {
          setDestinationPlace(resolved);
        }
        focusMap([resolved.location]);
      } catch (error) {
        setRouteError(error instanceof Error ? error.message : 'Could not resolve that place.');
      }
    },
    [anchorCenter, currentLocation?.location, focusMap, setDestinationPlace, setOriginPlace],
  );

  const clearManualRoute = useCallback(() => {
    routeRequestIdRef.current += 1;
    setRouteLoading(false);
    setRouteError(null);
    setRouteResult(null);
    clearRouteDraft();
  }, [clearRouteDraft]);

  const clearAllMapState = useCallback(() => {
    clearManualRoute();
    setResolvedStops([]);
    setStopsError(null);
    setStopsLoading(false);
    setSelectedDay('all');
    setAnchorCenter(null);
    clearPreview();
    setActiveItinerary(null);
  }, [clearManualRoute, clearPreview, setActiveItinerary]);

  useEffect(() => {
    if (!originPlace?.location || !destinationPlace?.location) {
      setRouteLoading(false);
      setRouteResult(null);
      return;
    }

    const requestId = ++routeRequestIdRef.current;
    setRouteLoading(true);
    setRouteError(null);

    buildRoute({
      origin: originPlace.location,
      destination: destinationPlace.location,
      mode: travelMode,
      originLabel: originPlace.description || originPlace.title,
      destinationLabel: destinationPlace.description || destinationPlace.title,
    })
      .then((result) => {
        if (requestId !== routeRequestIdRef.current) return;
        setRouteResult(result);
        focusMap(result.polyline);
      })
      .catch((error) => {
        if (requestId !== routeRequestIdRef.current) return;
        setRouteResult(null);
        setRouteError(error instanceof Error ? error.message : 'Unable to build route.');
      })
      .finally(() => {
        if (requestId === routeRequestIdRef.current) {
          setRouteLoading(false);
        }
      });
  }, [destinationPlace?.location, destinationPlace?.description, destinationPlace?.title, focusMap, originPlace?.location, originPlace?.description, originPlace?.title, travelMode]);

  useEffect(() => {
    const sourceStops = previewStops;

    if (!sourceStops.length) {
      setResolvedStops([]);
      setStopsLoading(false);
      setStopsError(null);
      return;
    }

    const requestId = ++stopRequestIdRef.current;
    setStopsLoading(true);
    setStopsError(null);

    (async () => {
      const results: ResolvedStop[] = [];
      const seen = new Set<string>();
      const center = anchorCenter || currentLocation?.location || originPlace?.location || null;
      let failedCount = 0;

      for (const stop of sourceStops) {
        if (stop.location && Number.isFinite(stop.location.lat) && Number.isFinite(stop.location.lng)) {
          const hydrated = {
            id: stop.id,
            day: stop.day,
            order: stop.order,
            label: stop.label,
            baseQuery: stop.baseQuery,
            isStructured: stop.isStructured,
            location: stop.location,
          } satisfies ResolvedStop;

          const hydratedKey = buildResolvedStopKey(hydrated);
          if (!seen.has(hydratedKey)) {
            results.push(hydrated);
            seen.add(hydratedKey);
          }
          continue;
        }

        const queries = buildStopQueries(stop, anchorLabel);
        let matched: ResolvedPlace | null = null;

        for (const query of queries) {
          try {
            const resolved = await resolvePlace({
              query,
              bias: center,
              restrictToCircle: true,
              radiusMeters: 50000,
            });

            if (center && approxDistanceKm(resolved.location, center) > 150) {
              continue;
            }

            matched = resolved;
            break;
          } catch {
            // keep trying fallback queries
          }
        }

        if (!matched) {
          failedCount += 1;
          continue;
        }

        const nextStop = {
          id: stop.id,
          day: stop.day,
          order: stop.order,
          label: stop.label,
          baseQuery: stop.baseQuery,
          isStructured: stop.isStructured,
          location: matched.location,
        } satisfies ResolvedStop;

        const nextKey = buildResolvedStopKey(nextStop);
        if (!seen.has(nextKey)) {
          results.push(nextStop);
          seen.add(nextKey);
        }
      }

      if (requestId !== stopRequestIdRef.current) return;
      setResolvedStops(results);
      setStopsLoading(false);

      if (!results.length) {
        setStopsError('Could not map itinerary stops yet. Open the itinerary and try a more specific route query.');
      } else if (failedCount > 0) {
        setStopsError(`Mapped ${results.length} stop${results.length > 1 ? 's' : ''}. Skipped ${failedCount} stop${failedCount > 1 ? 's' : ''} that were too vague to place safely.`);
      } else {
        setStopsError(null);
      }

      if (results.length) {
        focusMap(results.map((item) => item.location));
      }
    })().catch((error) => {
      if (requestId !== stopRequestIdRef.current) return;
      setResolvedStops([]);
      setStopsError(error instanceof Error ? error.message : 'Could not build itinerary map preview.');
      setStopsLoading(false);
    });
  }, [anchorCenter, anchorLabel, currentLocation?.location, focusMap, originPlace?.location, previewStops]);

  return (
    <AppScreen>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>Phase 8</Text>
          <Text style={styles.title}>Maps and route guidance</Text>
          <Text style={styles.subtitle}>
            Native map rendering, real place search, route preview, and itinerary handoff all live in one stable mobile flow.
          </Text>
          {!mapsKeyStatus.available ? (
            <Text style={styles.warningText}>
              Missing EXPO_PUBLIC_GOOGLE_MAPS_API_KEY. Add the same Google Maps key used by the web app, then restart Expo.
            </Text>
          ) : null}
        </View>

        <View style={styles.mapCard}>
          <MapView ref={mapRef} style={styles.map} initialRegion={DEFAULT_REGION}>
            {originPlace?.location ? (
              <Marker coordinate={{ latitude: originPlace.location.lat, longitude: originPlace.location.lng }} title="Origin" pinColor="#3DD598" />
            ) : null}
            {destinationPlace?.location ? (
              <Marker coordinate={{ latitude: destinationPlace.location.lat, longitude: destinationPlace.location.lng }} title="Destination" pinColor="#FF6B6B" />
            ) : null}
            {visibleStops.map((stop, index) => (
              <Marker
                key={`${stop.id}-${stop.day ?? 'no-day'}-${stop.order ?? 'no-order'}-${index}`}
                coordinate={{ latitude: stop.location.lat, longitude: stop.location.lng }}
                title={stop.label}
                description={stop.day ? `Day ${stop.day}` : 'Itinerary stop'}
              />
            ))}
            {routeResult?.polyline?.length ? (
              <Polyline coordinates={routeResult.polyline.map((point) => ({ latitude: point.lat, longitude: point.lng }))} strokeWidth={4} strokeColor="#4DA3FF" />
            ) : visibleStops.length > 1 ? (
              <Polyline coordinates={visibleStops.map((point) => ({ latitude: point.location.lat, longitude: point.location.lng }))} strokeWidth={3} strokeColor="#F6C453" />
            ) : null}
          </MapView>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.sectionTitle}>Build a route</Text>
              <Text style={styles.metaText}>Set an origin, pick a destination, then switch transport modes without ghost routes.</Text>
            </View>
            <Pressable onPress={handleUseCurrentLocation} style={({ pressed }) => [styles.primaryButton, pressed ? styles.pressed : null]}>
              {loadingLocation ? <ActivityIndicator color={theme.colors.text} size="small" /> : <Text style={styles.primaryButtonText}>Use my location</Text>}
            </Pressable>
          </View>

          <TransportModeTabs value={travelMode} onChange={setTravelMode} />

          <PlaceSearchInput
            label="Origin"
            placeholder="Search origin"
            value={originQuery}
            bias={currentLocation?.location || anchorCenter || null}
            onChangeText={(value) => {
              setRouteDraft({ originQuery: value });
              setOriginPlace(null);
              setRouteError(null);
              setRouteResult(null);
            }}
            onSelect={(item) => handleResolveSelection('origin', item)}
          />

          <PlaceSearchInput
            label="Destination"
            placeholder="Search destination"
            value={destinationQuery}
            bias={originPlace?.location || currentLocation?.location || anchorCenter || null}
            onChangeText={(value) => {
              setRouteDraft({ destinationQuery: value });
              setDestinationPlace(null);
              setRouteError(null);
              setRouteResult(null);
            }}
            onSelect={(item) => handleResolveSelection('destination', item)}
          />

          <View style={styles.placeGrid}>
            <PlaceCard
              title="Origin"
              value={originPlace?.description || originQuery}
              helper={originPlace?.location ? 'Pinned on the current map.' : 'Search a place or use your current location.'}
            />
            <PlaceCard
              title="Destination"
              value={destinationPlace?.description || destinationQuery}
              helper={destinationPlace?.location ? 'Pinned on the current map.' : 'Search a destination to preview a route.'}
            />
          </View>
        </View>

        <RouteCard route={routeResult} error={routeError} loading={routeLoading} onClear={clearManualRoute} />

        <View style={styles.sectionCard}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Itinerary handoff</Text>
              <Text style={styles.metaText}>
                {itineraryLabel
                  ? `Showing map context for ${itineraryLabel}.`
                  : preview?.cleanReply
                    ? 'Using map stop data from the latest chat reply.'
                    : 'No itinerary or map preview is active right now.'}
              </Text>
              {anchorLabel ? <Text style={styles.metaSubtle}>Anchor: {anchorLabel}</Text> : null}
            </View>
            <Pressable onPress={clearAllMapState} style={({ pressed }) => [styles.secondaryButton, pressed ? styles.pressed : null]}>
              <Text style={styles.secondaryButtonText}>Reset map</Text>
            </Pressable>
          </View>

          {availableDays.length > 0 ? (
            <View style={styles.dayRow}>
              <Pressable onPress={() => setSelectedDay('all')} style={({ pressed }) => [styles.dayChip, selectedDay === 'all' ? styles.dayChipActive : null, pressed ? styles.pressed : null]}>
                <Text style={styles.dayChipText}>All days</Text>
              </Pressable>
              {availableDays.map((day) => (
                <Pressable
                  key={day}
                  onPress={() => setSelectedDay(day)}
                  style={({ pressed }) => [styles.dayChip, selectedDay === day ? styles.dayChipActive : null, pressed ? styles.pressed : null]}
                >
                  <Text style={styles.dayChipText}>Day {day}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {stopsLoading ? <Text style={styles.metaText}>Resolving itinerary stops on the map…</Text> : null}
          {stopsError ? <Text style={styles.warningText}>{stopsError}</Text> : null}
          {!stopsLoading && visibleStops.length === 0 ? (
            <Text style={styles.metaText}>No itinerary stops are active yet. Save an itinerary or open Maps from a chat reply with map payload.</Text>
          ) : null}

          {visibleStops.map((stop, index) => (
            <PlaceCard
              key={`${stop.id}-${stop.day ?? 'no-day'}-${stop.order ?? 'no-order'}-${index}`}
              title={stop.day ? `Day ${stop.day}` : 'Stop'}
              value={stop.label}
              helper={`${stop.location.lat.toFixed(4)}, ${stop.location.lng.toFixed(4)}`}
            />
          ))}
        </View>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: theme.spacing.lg,
    gap: theme.spacing.lg,
  },
  heroCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  mapCard: {
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  map: {
    width: '100%',
    height: 320,
  },
  eyebrow: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  title: {
    color: theme.colors.text,
    fontSize: theme.fontSize.xxl,
    fontWeight: '800',
  },
  subtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
  },
  sectionCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '700',
  },
  metaText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 18,
    marginTop: 4,
  },
  metaSubtle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    marginTop: 6,
  },
  warningText: {
    color: theme.colors.warning,
    fontSize: theme.fontSize.sm,
    lineHeight: 18,
  },
  placeGrid: {
    gap: theme.spacing.md,
  },
  primaryButton: {
    minHeight: 40,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  primaryButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  secondaryButton: {
    minHeight: 38,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  secondaryButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  dayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  dayChip: {
    minHeight: 34,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  dayChipActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.surfaceSoft,
  },
  dayChipText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.82,
  },
});