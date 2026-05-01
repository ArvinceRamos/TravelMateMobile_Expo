import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { theme } from '../../../config/theme';
import { useItineraryStore } from '../../../store/itinerary.store';
import { useMapStore } from '../../../store/map.store';
import type { LatLng, PlaceSuggestion, ResolvedPlace, RouteResult } from '../../../services/api/maps';
import { buildRoute, getMapsApiKeyStatus, resolvePlace, searchPlaces } from '../../../services/api/maps';
import { approxDistanceKm, deriveAnchorLabel } from '../logic/routeParsing';
import { parseItineraryStops } from '../logic/itineraryStops';
import PlaceSearchInput from '../components/PlaceSearchInput';
import TransportModeTabs from '../components/TransportModeTabs';

const DEFAULT_REGION = {
  latitude: 12.8797,
  longitude: 121.774,
  latitudeDelta: 8,
  longitudeDelta: 8,
};

type PreviewStopRecord = Record<string, unknown>;
type PreviewAnchorRecord = Record<string, unknown>;
type PanelMode = 'itineraries' | 'itineraries-collapsed' | 'directions' | 'directions-collapsed' | null;

type ResolvedStop = {
  id: string;
  day: number | null;
  order?: number | null;
  label: string;
  baseQuery: string;
  isStructured: boolean;
  placeId?: string | null;
  location: LatLng;
};

type StopCandidate = {
  id: string;
  day: number | null;
  order?: number | null;
  label: string;
  baseQuery: string;
  isStructured: boolean;
  placeId?: string | null;
  area?: string;
  city?: string;
  country?: string;
  location?: LatLng | null;
};

type ActiveMapSource = {
  kind: 'itinerary' | 'preview' | 'none';
  label: string;
  text: string;
  anchor: PreviewAnchorRecord | null;
  stops: StopCandidate[];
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

function orderFromStop(stop: PreviewStopRecord, fallbackIndex: number): number | null {
  const raw = Number(stop.order ?? stop.stopOrder ?? stop.sequence ?? fallbackIndex + 1);
  return Number.isFinite(raw) && raw > 0 ? raw : null;
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function labelFromStop(stop: PreviewStopRecord): string {
  const candidates = [stop.label, stop.name, stop.placeName, stop.title, stop.query];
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

function anchorLocationFromRecord(anchor: PreviewAnchorRecord | null | undefined): LatLng | null {
  if (!anchor || typeof anchor !== 'object') return null;

  const location = anchor.location;
  if (!location || typeof location !== 'object') return null;

  const lat = Number((location as { lat?: unknown; latitude?: unknown }).lat ?? (location as { latitude?: unknown }).latitude);
  const lng = Number((location as { lng?: unknown; longitude?: unknown }).lng ?? (location as { longitude?: unknown }).longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function buildAnchorLabel(
  sourceAnchor: PreviewAnchorRecord | null,
  sourceLabel: string,
  sourceText: string,
) {
  const candidates = [
    sourceAnchor?.query,
    sourceAnchor?.label,
    sourceAnchor?.name,
    sourceAnchor?.title,
    sourceLabel,
  ];

  const direct = candidates.find((value) => typeof value === 'string' && String(value).trim());

  if (direct) {
    let base = String(direct).trim();

    const anchorCity = stringValue(sourceAnchor?.city);
    const anchorCountry = stringValue(sourceAnchor?.country);

    if (base.includes(',')) return base;

    if (anchorCity || anchorCountry) {
      const parts = [base, anchorCity, anchorCountry].filter(Boolean);
      return parts.join(', ');
    }

    const lower = `${base}\n${sourceLabel}\n${sourceText}`.toLowerCase();
    const countryHints: Array<[RegExp, string]> = [
      [/\bmanila\b|\bintramuros\b|\bmakati\b|\bbgc\b|\btaguig\b|\bquezon city\b|\bpasay\b|\bmalate\b|\bermita\b|\bbinondo\b|\brizal park\b/, ', Manila, Philippines'],
      [/\bcebu\b|\bmactan\b|\blapu-?lapu\b|\bmandaue\b/, ', Cebu, Philippines'],
      [/\bboracay\b|\bkalibo\b|\bcaticlan\b/, ', Aklan, Philippines'],
      [/\bpalawan\b|\bel nido\b|\bcoron\b|\bpuerto princesa\b/, ', Palawan, Philippines'],
      [/\bbaguio\b|\bbenguet\b/, ', Benguet, Philippines'],
      [/\bsiargao\b|\bsurigao\b/, ', Surigao, Philippines'],
      [/\bdavao\b/, ', Davao, Philippines'],
      [/\bphilippin|\bphp\b/, ', Philippines'],
      [/\btokyo\b|\bshibuya\b|\bshinjuku\b|\bharajuku\b|\bakihabara\b|\bginza\b/, ', Tokyo, Japan'],
      [/\bosaka\b|\bdontonbori\b|\bnamba\b/, ', Osaka, Japan'],
      [/\bkyoto\b|\bfushimi\b|\barashiyama\b/, ', Kyoto, Japan'],
      [/\bbangkok\b|\bsukhumvit\b|\bsilom\b|\bkhao san\b/, ', Bangkok, Thailand'],
      [/\bsingapore\b|\bsentosa\b|\borchard\b|\bmarina bay\b/, ', Singapore'],
      [/\bbali\b|\bubud\b|\bseminyak\b|\bkuta\b/, ', Bali, Indonesia'],
      [/\bhong kong\b|\bkowloon\b|\btsim sha tsui\b/, ', Hong Kong'],
      [/\bseoul\b|\bmyeongdong\b|\bgangnam\b|\bhongdae\b/, ', Seoul, South Korea'],
    ];

    for (const [pattern, suffix] of countryHints) {
      if (pattern.test(lower)) {
        return `${base}${suffix}`;
      }
    }

    return base;
  }

  if (sourceText) {
    const derived = deriveAnchorLabel({ title: sourceLabel || '', text: sourceText });
    if (derived) return derived;
  }

  return '';
}

function normalizeStructuredStops(
  rows: PreviewStopRecord[],
  sourceAnchor: PreviewAnchorRecord | null,
): StopCandidate[] {
  const anchorCity = stringValue(sourceAnchor?.city);
  const anchorCountry = stringValue(sourceAnchor?.country);
  const anchorQuery = stringValue(sourceAnchor?.query);

  return rows
    .map((stop: PreviewStopRecord, index: number): StopCandidate | null => {
      const row = (stop || {}) as PreviewStopRecord;
      const label = labelFromStop(row);
      const location = stopLocationFromRecord(row);
      const area = stringValue(row.area);
      const city = stringValue(row.city) || anchorCity;
      const country = stringValue(row.country) || anchorCountry;
      const placeId = stringValue(row.placeId) || null;
      const day = dayFromStop(row);
      const order = orderFromStop(row, index);

      const cleanLabel = stripActivitySuffix(label);
      const fallbackParts = [label, area, city, country].filter(Boolean);
      const cleanFallbackParts = [cleanLabel, area, city, country].filter(Boolean);
      const rawQuery = stringValue(row.query);
      const query = (rawQuery ? stripActivityFromQuery(rawQuery) : '') || rawQuery || cleanFallbackParts.join(', ') || fallbackParts.join(', ') || anchorQuery;
      const isStructured = Boolean(
        row.isStructured ||
          row.isExact ||
          location ||
          placeId ||
          query ||
          (label && city && country),
      );

      if (!label) return null;

      return {
        id: String(row.id || `${day || 'no-day'}-${order || index + 1}-${placeId || query || label}`),
        day,
        order,
        label,
        baseQuery: query,
        isStructured,
        placeId,
        area,
        city,
        country,
        location,
      };
    })
    .filter(Boolean) as StopCandidate[];
}

function stripActivitySuffix(name: string): string {
  const raw = String(name || '').trim();
  const suffixes = /\s+(walking tour|food crawl|food trip|food tour|day tour|city tour|guided tour|bike tour|pub crawl|bar crawl|bar hop|market tour|night tour|tour|crawl)$/i;
  const stripped = raw.replace(suffixes, '').trim();
  return stripped.length >= 3 ? stripped : raw;
}

function stripActivityFromQuery(query: string): string {
  const parts = query.split(',').map((p) => p.trim());
  if (!parts.length) return query;
  parts[0] = stripActivitySuffix(parts[0]);
  const result = parts.filter(Boolean).join(', ');
  return result.length >= 3 ? result : query;
}

function buildStopQueries(stop: StopCandidate, anchorLabel: string): string[] {
  const label = String(stop.label || '').trim();
  const area = String(stop.area || '').trim();
  const city = String(stop.city || '').trim();
  const country = String(stop.country || '').trim();
  const base = String(stop.baseQuery || '').trim();
  const strippedLabel = stripActivitySuffix(label);
  const strippedBase = stripActivityFromQuery(base);
  const isActivity = strippedLabel !== label || strippedBase !== base;

  let values: string[];

  if (isActivity) {
    values = [
      strippedBase,
      [strippedLabel, area, city, country].filter(Boolean).join(', '),
      [strippedLabel, city, country].filter(Boolean).join(', '),
      anchorLabel ? `${strippedLabel}, ${anchorLabel}` : '',
      strippedLabel,
      base,
      [label, area, city, country].filter(Boolean).join(', '),
      [label, city, country].filter(Boolean).join(', '),
      anchorLabel ? `${label}, ${anchorLabel}` : '',
      label,
    ].filter(Boolean);
  } else {
    values = [
      base,
      [label, area, city, country].filter(Boolean).join(', '),
      [label, city, country].filter(Boolean).join(', '),
      anchorLabel ? `${label}, ${anchorLabel}` : '',
      label,
    ].filter(Boolean);
  }

  return [...new Set(values.map((value) => String(value).trim()).filter((value) => value.length >= 3))];
}

function buildResolvedStopKey(stop: {
  id?: string | null;
  day?: number | null;
  order?: number | null;
  placeId?: string | null;
  baseQuery?: string | null;
  location: LatLng;
}) {
  return [
    stop.id || 'resolved',
    stop.day ?? 'no-day',
    stop.order ?? 'no-order',
    stop.placeId || 'no-place-id',
    stop.baseQuery || 'no-query',
    stop.location.lat.toFixed(5),
    stop.location.lng.toFixed(5),
  ].join(':');
}

function sortStops<T extends { day?: number | null; order?: number | null }>(rows: T[]) {
  return [...rows].sort((a, b) => {
    const dayA = typeof a.day === 'number' ? a.day : Number.MAX_SAFE_INTEGER;
    const dayB = typeof b.day === 'number' ? b.day : Number.MAX_SAFE_INTEGER;
    if (dayA !== dayB) return dayA - dayB;

    const orderA = typeof a.order === 'number' ? a.order : Number.MAX_SAFE_INTEGER;
    const orderB = typeof b.order === 'number' ? b.order : Number.MAX_SAFE_INTEGER;
    return orderA - orderB;
  });
}

function formatTripDateLine(start?: string | null, end?: string | null) {
  const left = String(start || '').trim();
  const right = String(end || '').trim();

  if (left && right) return `${left} → ${right}`;
  if (left) return left;
  if (right) return right;
  return 'No trip dates yet';
}

const SCREEN_HEIGHT = Dimensions.get('window').height;

export default function MapScreen() {
  const insets = useSafeAreaInsets();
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
  const itineraryOrder = useItineraryStore((state) => state.itineraryOrder);
  const itinerariesById = useItineraryStore((state) => state.itinerariesById);
  const selectItinerary = useItineraryStore((state) => state.selectItinerary);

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
  const [mapReady, setMapReady] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [showTileLoadWarning, setShowTileLoadWarning] = useState(false);
  const [activePanel, setActivePanel] = useState<PanelMode>('itineraries');
  const [itinerarySearch, setItinerarySearch] = useState('');
  const [placeSuggestions, setPlaceSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [searchedPlace, setSearchedPlace] = useState<PlaceSuggestion | null>(null);
  const placeSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placeSearchRequestRef = useRef(0);

  useEffect(() => {
    // Don't run place autocomplete in directions mode — that panel has its own PlaceSearchInput.
    if (activePanel === 'directions' || activePanel === 'directions-collapsed') {
      setPlaceSuggestions([]);
      setSearchingPlaces(false);
      return;
    }

    const query = itinerarySearch.trim();

    if (placeSearchTimerRef.current) {
      clearTimeout(placeSearchTimerRef.current);
      placeSearchTimerRef.current = null;
    }

    if (query.length < 2) {
      setPlaceSuggestions([]);
      setSearchingPlaces(false);
      return;
    }

    placeSearchTimerRef.current = setTimeout(async () => {
      const reqId = ++placeSearchRequestRef.current;
      setSearchingPlaces(true);
      try {
        const results = await searchPlaces(query);
        if (reqId !== placeSearchRequestRef.current) return;
        setPlaceSuggestions(results);
      } catch {
        if (reqId !== placeSearchRequestRef.current) return;
        setPlaceSuggestions([]);
      } finally {
        if (reqId === placeSearchRequestRef.current) {
          setSearchingPlaces(false);
        }
      }
    }, 280);

    return () => {
      if (placeSearchTimerRef.current) {
        clearTimeout(placeSearchTimerRef.current);
        placeSearchTimerRef.current = null;
      }
    };
  }, [activePanel, itinerarySearch]);
  const [showItineraryRoute, setShowItineraryRoute] = useState(true);

  const mapsKeyStatus = getMapsApiKeyStatus();

  const activeMapSource = useMemo<ActiveMapSource>(() => {
    const itineraryStopsRaw = Array.isArray(itinerary?.mapStops) ? (itinerary.mapStops as PreviewStopRecord[]) : [];
    if (itinerary && itineraryStopsRaw.length > 0) {
      return {
        kind: 'itinerary',
        label: itinerary.title || '',
        text: itinerary.text || '',
        anchor: itinerary.anchor && typeof itinerary.anchor === 'object' ? (itinerary.anchor as PreviewAnchorRecord) : null,
        stops: sortStops(normalizeStructuredStops(itineraryStopsRaw, itinerary.anchor as PreviewAnchorRecord | null)),
      };
    }

    const previewStopsRaw =
      preview && Array.isArray(preview.stops) ? (preview.stops as PreviewStopRecord[]) : [];

    if (preview && previewStopsRaw.length > 0) {
      const previewAnchor =
        preview.anchor && typeof preview.anchor === 'object'
          ? (preview.anchor as PreviewAnchorRecord)
          : null;

      return {
        kind: 'preview',
        label: '',
        text: preview.cleanReply || '',
        anchor: previewAnchor,
        stops: sortStops(normalizeStructuredStops(previewStopsRaw, previewAnchor)),
      };
    }

    if (itinerary?.text) {
      const parsed = parseItineraryStops(itinerary.text);
      return {
        kind: 'itinerary',
        label: itinerary.title || '',
        text: itinerary.text,
        anchor: itinerary.anchor && typeof itinerary.anchor === 'object' ? (itinerary.anchor as PreviewAnchorRecord) : null,
        stops: parsed.days.flatMap((day) =>
          day.candidates.map((candidate, index) => ({
            id: `${day.day}-${index}-${candidate}`,
            day: day.day,
            order: index + 1,
            label: candidate,
            baseQuery: candidate,
            isStructured: false,
            placeId: null,
            location: null,
          })),
        ),
      };
    }

    return {
      kind: 'none',
      label: '',
      text: preview?.cleanReply || '',
      anchor: preview?.anchor && typeof preview.anchor === 'object' ? (preview.anchor as PreviewAnchorRecord) : null,
      stops: [],
    };
  }, [itinerary, preview]);

  const itineraryLabel = useMemo(() => activeMapSource.label, [activeMapSource.label]);

  const anchorLabel = useMemo(
    () => buildAnchorLabel(activeMapSource.anchor, activeMapSource.label, activeMapSource.text),
    [activeMapSource.anchor, activeMapSource.label, activeMapSource.text],
  );

  const previewStops = useMemo<StopCandidate[]>(() => activeMapSource.stops, [activeMapSource.stops]);

  const savedItineraries = useMemo(
    () => itineraryOrder.map((id) => itinerariesById[id]).filter(Boolean),
    [itinerariesById, itineraryOrder],
  );

  const filteredItineraries = useMemo(() => {
    const query = itinerarySearch.trim().toLowerCase();
    if (!query) return savedItineraries;

    return savedItineraries.filter((item) => {
      const title = String(item?.title || '').toLowerCase();
      const start = String(item?.tripStart || '').toLowerCase();
      const end = String(item?.tripEnd || '').toLowerCase();
      return title.includes(query) || start.includes(query) || end.includes(query);
    });
  }, [itinerarySearch, savedItineraries]);

  useEffect(() => {
    if (!mapReady || mapLoaded || !mapsKeyStatus.available) {
      setShowTileLoadWarning(false);
      return;
    }

    const timer = setTimeout(() => {
      setShowTileLoadWarning(true);
    }, 4000);

    return () => clearTimeout(timer);
  }, [mapLoaded, mapReady, mapsKeyStatus.available]);

  const availableDays = useMemo(() => {
    const values = new Set<number>();
    previewStops.forEach((item) => {
      if (item.day) values.add(item.day);
    });
    return [...values].sort((a, b) => a - b);
  }, [previewStops]);

  const visibleStops = useMemo(() => {
    const filtered = resolvedStops.filter((item) => (selectedDay === 'all' ? true : item.day === selectedDay));
    return sortStops(filtered);
  }, [resolvedStops, selectedDay]);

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

    const exactAnchorLocation = anchorLocationFromRecord(activeMapSource.anchor);
    if (exactAnchorLocation) {
      setAnchorCenter(exactAnchorLocation);
      return () => {
        cancelled = true;
      };
    }

    if (!anchorLabel) {
      setAnchorCenter(null);
      return () => {
        cancelled = true;
      };
    }

    resolvePlace({
      query: anchorLabel,
      bias: null,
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
  }, [activeMapSource.anchor, anchorLabel]);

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
    selectItinerary(null);
    setItinerarySearch('');
  }, [clearManualRoute, clearPreview, selectItinerary, setActiveItinerary]);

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
        setActivePanel('directions-collapsed');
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
      let idx = 0;

      const resolveOne = async (stop: StopCandidate): Promise<void> => {
        if (stop.location && Number.isFinite(stop.location.lat) && Number.isFinite(stop.location.lng)) {
          const hydrated = {
            id: stop.id,
            day: stop.day,
            order: stop.order,
            label: stop.label,
            baseQuery: stop.baseQuery,
            isStructured: stop.isStructured,
            placeId: stop.placeId || null,
            location: stop.location,
          } satisfies ResolvedStop;

          const hydratedKey = buildResolvedStopKey(hydrated);
          if (!seen.has(hydratedKey)) {
            results.push(hydrated);
            seen.add(hydratedKey);
          }
          return;
        }

        const baseQuery = String(stop.baseQuery || stop.label || '').trim();
        if (!baseQuery || baseQuery.length < 4) {
          failedCount += 1;
          return;
        }

        const badQueryPatterns = [/^breakfast$/i, /^lunch$/i, /^dinner$/i, /^rest$/i, /^free time$/i, /^shopping$/i, /^travel$/i, /^commute$/i];
        if (badQueryPatterns.some((rx) => rx.test(baseQuery))) {
          failedCount += 1;
          return;
        }

        const queries = stop.isStructured
          ? buildStopQueries(stop, anchorLabel)
          : [anchorLabel ? `${baseQuery}, ${anchorLabel}` : baseQuery];

        let matched: ResolvedPlace | null = null;
        let matchedQuery = queries[0] || baseQuery;

        for (const q of queries) {
          if (matched) break;

          try {
            matched = await resolvePlace({
              query: q,
              bias: center,
              restrictToCircle: true,
              radiusMeters: 50000,
            });
          } catch {
            matched = null;
          }

          if (matched && center && approxDistanceKm(matched.location, center) > 80) {
            matched = null;
          }

          if (!matched) {
            try {
              matched = await resolvePlace({
                query: q,
                bias: center,
                restrictToCircle: false,
                radiusMeters: 50000,
              });
            } catch {
              matched = null;
            }

            if (matched && center && approxDistanceKm(matched.location, center) > 80) {
              matched = null;
            }
          }

          if (matched) {
            matchedQuery = q;
          }
        }

        if (!matched) {
          failedCount += 1;
          return;
        }

        const nextStop = {
          id: stop.id,
          day: stop.day,
          order: stop.order,
          label: stop.label,
          baseQuery: matchedQuery,
          isStructured: stop.isStructured,
          placeId: stop.placeId || null,
          location: matched.location,
        } satisfies ResolvedStop;

        const nextKey = buildResolvedStopKey(nextStop);
        if (!seen.has(nextKey)) {
          results.push(nextStop);
          seen.add(nextKey);
        }
      };

      const workers = Array.from({ length: 3 }, async () => {
        while (idx < sourceStops.length) {
          const myIndex = idx;
          idx += 1;
          await resolveOne(sourceStops[myIndex]);
        }
      });

      await Promise.allSettled(workers);

      if (requestId !== stopRequestIdRef.current) return;

      const sortedResults = sortStops(results);
      setResolvedStops(sortedResults);
      setStopsLoading(false);

      if (!sortedResults.length) {
        setStopsError('Could not map itinerary stops yet. Try editing stops to include clearer place names.');
      } else if (failedCount > 0) {
        setStopsError(`Mapped ${sortedResults.length} stop${sortedResults.length > 1 ? 's' : ''}. Skipped ${failedCount} that were too vague.`);
      } else {
        setStopsError(null);
      }

      if (sortedResults.length) {
        focusMap(sortedResults.map((item) => item.location));
      }
    })().catch((error) => {
      if (requestId !== stopRequestIdRef.current) return;
      setResolvedStops([]);
      setStopsError(error instanceof Error ? error.message : 'Could not build itinerary map preview.');
      setStopsLoading(false);
    });
  }, [anchorCenter, anchorLabel, currentLocation?.location, focusMap, originPlace?.location, previewStops]);

  const showItineraryPolyline = showItineraryRoute && visibleStops.length > 1;

  const isDirectionsMode = activePanel === 'directions' || activePanel === 'directions-collapsed';
  const topSearchValue = isDirectionsMode ? destinationQuery : itinerarySearch;
  const topSearchPlaceholder = 'Search a city, landmark, or place...';

  const topSearchHelper = useMemo(() => {
    if (activePanel === 'directions' || activePanel === 'directions-collapsed') {
      if (routeLoading) return 'Building route…';
      if (routeResult) return `${routeResult.durationText}${routeResult.distanceText ? ` • ${routeResult.distanceText}` : ''}`;
      return 'Search a destination or choose one below.';
    }

    if (activeMapSource.kind === 'preview') return 'Map preview is using the latest chat reply.';
    if (itineraryLabel) return `Showing ${itineraryLabel}.`;
    return 'Select a saved itinerary to show it on the map.';
  }, [activeMapSource.kind, activePanel, itineraryLabel, routeLoading, routeResult]);

  const handleTopSearchPress = useCallback(async () => {
    if (activePanel === 'directions' || activePanel === 'directions-collapsed') {
      if (routeResult?.polyline?.length) {
        focusMap(routeResult.polyline);
        return;
      }

      if (destinationPlace?.location) {
        focusMap([destinationPlace.location]);
      }
      return;
    }

    const query = itinerarySearch.trim();

    if (!query) {
      Alert.alert('Search', 'Type a city, landmark, or place name first.');
      return;
    }

    // Use the suggestion list if it already has results — saves a network round trip.
    if (placeSuggestions.length > 0) {
      const top = placeSuggestions.find((item) => !!item.location);
      if (!top || !top.location) {
        Alert.alert('No results', 'No usable location found for that search.');
        return;
      }
      setSearchedPlace(top);
      setPlaceSuggestions([]);
      focusMap([top.location]);
      return;
    }

    try {
      setSearchingPlaces(true);
      const results = await searchPlaces(query);
      const firstWithLocation = results.find((item) => !!item.location);
      if (!firstWithLocation || !firstWithLocation.location) {
        Alert.alert('No results', `Couldn't find a place matching "${query}".`);
        return;
      }
      setSearchedPlace(firstWithLocation);
      setPlaceSuggestions([]);
      focusMap([firstWithLocation.location]);
    } catch (err) {
      Alert.alert('Search failed', err instanceof Error ? err.message : 'Place search failed.');
    } finally {
      setSearchingPlaces(false);
    }
  }, [activePanel, destinationPlace?.location, focusMap, itinerarySearch, placeSuggestions, routeResult]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={styles.map}
        initialRegion={DEFAULT_REGION}
        mapType="standard"
        loadingEnabled
        onMapReady={() => setMapReady(true)}
        onMapLoaded={() => {
          setMapLoaded(true);
          setShowTileLoadWarning(false);
        }}
      >
        {originPlace?.location ? (
          <Marker coordinate={{ latitude: originPlace.location.lat, longitude: originPlace.location.lng }} title="Origin" pinColor="#27C383" />
        ) : null}
        {destinationPlace?.location ? (
          <Marker coordinate={{ latitude: destinationPlace.location.lat, longitude: destinationPlace.location.lng }} title="Destination" pinColor="#F97316" />
        ) : null}
        {searchedPlace?.location ? (
          <Marker
            coordinate={{ latitude: searchedPlace.location.lat, longitude: searchedPlace.location.lng }}
            title={searchedPlace.title}
            description={searchedPlace.subtitle || undefined}
            pinColor="#4DA3FF"
          />
        ) : null}
        {visibleStops.map((stop, index) => (
          <Marker
            key={`${stop.id}-${stop.day ?? 'no-day'}-${stop.order ?? 'no-order'}-${index}`}
            coordinate={{ latitude: stop.location.lat, longitude: stop.location.lng }}
            title={`${index + 1}. ${stop.label}`}
            description={stop.day ? `Day ${stop.day}` : 'Itinerary stop'}
          >
            <View style={styles.numberedPin}>
              <Text style={styles.numberedPinText}>{index + 1}</Text>
            </View>
          </Marker>
        ))}
        {showItineraryPolyline ? (
          <Polyline coordinates={visibleStops.map((point) => ({ latitude: point.location.lat, longitude: point.location.lng }))} strokeWidth={3} strokeColor="#F6C453" />
        ) : routeResult?.polyline?.length ? (
          <Polyline coordinates={routeResult.polyline.map((point) => ({ latitude: point.lat, longitude: point.lng }))} strokeWidth={4} strokeColor="#4DA3FF" />
        ) : null}
      </MapView>

      <View pointerEvents="box-none" style={[styles.overlay, { top: insets.top + 8 }]}>
        <View style={styles.topBar}>
          <TextInput
            value={topSearchValue}
            onChangeText={(value) => {
              if (activePanel === 'directions' || activePanel === 'directions-collapsed') {
                setRouteDraft({ destinationQuery: value });
                setDestinationPlace(null);
                setRouteError(null);
                setRouteResult(null);
              } else {
                setItinerarySearch(value);
                if (!value.trim()) {
                  setSearchedPlace(null);
                  setPlaceSuggestions([]);
                }
              }
            }}
            placeholder={topSearchPlaceholder}
            placeholderTextColor="#9CA3AF"
            style={styles.topSearchInput}
            returnKeyType="search"
            onSubmitEditing={handleTopSearchPress}
          />
          <Pressable
            onPress={() => {
              if (activePanel === 'itineraries') setActivePanel('itineraries-collapsed');
              else if (activePanel === 'itineraries-collapsed') setActivePanel(null);
              else setActivePanel('itineraries');
            }}
            style={({ pressed }) => [styles.segmentButton, (activePanel === 'itineraries' || activePanel === 'itineraries-collapsed') ? styles.segmentButtonActive : null, pressed ? styles.pressed : null]}
          >
            <Text style={styles.segmentButtonText}>🗂️</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              if (activePanel === 'directions') setActivePanel('directions-collapsed');
              else if (activePanel === 'directions-collapsed') setActivePanel(null);
              else setActivePanel('directions');
            }}
            style={({ pressed }) => [styles.segmentButton, (activePanel === 'directions' || activePanel === 'directions-collapsed') ? styles.segmentButtonActive : null, pressed ? styles.pressed : null]}
          >
            <Text style={styles.segmentButtonText}>🧭</Text>
          </Pressable>
          <Pressable onPress={handleTopSearchPress} style={({ pressed }) => [styles.searchButtonInline, pressed ? styles.pressed : null]}>
            {searchingPlaces ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.segmentButtonText}>🔍</Text>}
          </Pressable>
        </View>

        {placeSuggestions.length > 0 && activePanel !== 'directions' && activePanel !== 'directions-collapsed' ? (
          <View style={styles.suggestionsBox}>
            {placeSuggestions.map((suggestion) => (
              <Pressable
                key={suggestion.id}
                onPress={() => {
                  if (!suggestion.location) return;
                  setSearchedPlace(suggestion);
                  setItinerarySearch(suggestion.title);
                  setPlaceSuggestions([]);
                  focusMap([suggestion.location]);
                }}
                style={({ pressed }) => [styles.suggestionRow, pressed ? styles.pressed : null]}
              >
                <Text style={styles.suggestionTitle} numberOfLines={1}>{suggestion.title}</Text>
                {suggestion.subtitle ? <Text style={styles.suggestionSubtitle} numberOfLines={1}>{suggestion.subtitle}</Text> : null}
              </Pressable>
            ))}
          </View>
        ) : null}

        {activePanel === 'itineraries' ? (
          <ScrollView style={styles.panelScroller} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            <View style={styles.panelCard}>
              <View style={styles.panelHeader}>
                <Text style={styles.panelTitle}>Itineraries on Map</Text>
                <View style={styles.panelHeaderActions}>
                  <Pressable onPress={clearAllMapState} style={({ pressed }) => [styles.chipButton, pressed ? styles.pressed : null]}>
                    <Text style={styles.chipButtonText}>Clear</Text>
                  </Pressable>
                  <Pressable onPress={() => setActivePanel(null)} style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}>
                    <Text style={styles.iconButtonText}>×</Text>
                  </Pressable>
                </View>
              </View>

              <Text style={styles.panelSectionLabel}>Select itinerary</Text>
              <View style={styles.panelList}>
                {filteredItineraries.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>No saved itineraries match this search yet.</Text>
                  </View>
                ) : (
                  filteredItineraries.map((item) => {
                    const active = item.id === activeItineraryId;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => {
                          setActiveItinerary(item.id);
                          selectItinerary(item.id);
                          setSelectedDay('all');
                          setActivePanel('itineraries-collapsed');
                        }}
                        style={({ pressed }) => [styles.itineraryRow, active ? styles.itineraryRowActive : null, pressed ? styles.pressed : null]}
                      >
                        <Text style={styles.itineraryRowTitle}>{item.title}</Text>
                        <Text style={styles.itineraryRowSub}>{formatTripDateLine(item.tripStart, item.tripEnd)}</Text>
                      </Pressable>
                    );
                  })
                )}
              </View>

              {!!topSearchHelper && <Text style={styles.panelHint}>{topSearchHelper}</Text>}

              {availableDays.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>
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
                </ScrollView>
              ) : null}

              <View style={styles.routeToggleRow}>
                <Pressable onPress={() => setShowItineraryRoute((v) => !v)} style={({ pressed }) => [styles.routeCheckbox, pressed ? styles.pressed : null]}>
                  <View style={[styles.checkboxBox, showItineraryRoute ? styles.checkboxBoxChecked : null]}>
                    {showItineraryRoute ? <Text style={styles.checkboxMark}>✓</Text> : null}
                  </View>
                  <Text style={styles.routeToggleLabel}>Route</Text>
                </Pressable>
                {!stopsLoading && visibleStops.length > 0 ? (
                  <Text style={styles.inlineMeta}>{visibleStops.length} stop{visibleStops.length !== 1 ? 's' : ''} shown</Text>
                ) : null}
              </View>

              {stopsLoading ? <Text style={styles.inlineMeta}>Resolving itinerary stops…</Text> : null}
              {stopsError ? <Text style={styles.inlineWarning}>{stopsError}</Text> : null}
            </View>
          </ScrollView>
        ) : null}

        {activePanel === 'itineraries-collapsed' ? (
          <View style={styles.panelCard}>
            {!!topSearchHelper && <Text style={styles.panelHint}>{topSearchHelper}</Text>}

            {availableDays.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>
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
              </ScrollView>
            ) : null}

            <View style={styles.routeToggleRow}>
              <Pressable onPress={() => setShowItineraryRoute((v) => !v)} style={({ pressed }) => [styles.routeCheckbox, pressed ? styles.pressed : null]}>
                <View style={[styles.checkboxBox, showItineraryRoute ? styles.checkboxBoxChecked : null]}>
                  {showItineraryRoute ? <Text style={styles.checkboxMark}>✓</Text> : null}
                </View>
                <Text style={styles.routeToggleLabel}>Route</Text>
              </Pressable>
              <Pressable onPress={() => setActivePanel('itineraries')} style={({ pressed }) => [styles.chipButton, pressed ? styles.pressed : null]}>
                <Text style={styles.chipButtonText}>Show list</Text>
              </Pressable>
              {!stopsLoading && visibleStops.length > 0 ? (
                <Text style={styles.inlineMeta}>{visibleStops.length} stop{visibleStops.length !== 1 ? 's' : ''} shown</Text>
              ) : null}
            </View>

            {stopsLoading ? <Text style={styles.inlineMeta}>Resolving itinerary stops…</Text> : null}
            {stopsError ? <Text style={styles.inlineWarning}>{stopsError}</Text> : null}
          </View>
        ) : null}

        {activePanel === 'directions-collapsed' && routeResult ? (
          <View style={styles.panelCard}>
            <View style={styles.routeMetaGrid}>
              <View style={styles.metaPill}>
                <Text style={styles.metaPillLabel}>ETA</Text>
                <Text style={styles.metaPillValue}>{routeResult.durationText || '—'}</Text>
              </View>
              <View style={styles.metaPill}>
                <Text style={styles.metaPillLabel}>Distance</Text>
                <Text style={styles.metaPillValue}>{routeResult.distanceText || '—'}</Text>
              </View>
            </View>
            <View style={styles.panelHeaderActionsRow}>
              <Pressable onPress={() => setActivePanel('directions')} style={({ pressed }) => [styles.chipButton, pressed ? styles.pressed : null]}>
                <Text style={styles.chipButtonText}>Edit route</Text>
              </Pressable>
              <Pressable onPress={() => { clearManualRoute(); setActivePanel(null); }} style={({ pressed }) => [styles.chipButton, pressed ? styles.pressed : null]}>
                <Text style={styles.chipButtonText}>Clear</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {activePanel === 'directions' ? (
          <ScrollView style={styles.panelScroller} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            <View style={styles.panelCard}>
              <View style={styles.panelHeader}>
                <Text style={styles.panelTitle}>Directions</Text>
                <View style={styles.panelHeaderActions}>
                  <Pressable onPress={clearManualRoute} style={({ pressed }) => [styles.chipButton, pressed ? styles.pressed : null]}>
                    <Text style={styles.chipButtonText}>Clear</Text>
                  </Pressable>
                  <Pressable onPress={() => setActivePanel(null)} style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}>
                    <Text style={styles.iconButtonText}>×</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.transportWrap}>
                <TransportModeTabs value={travelMode} onChange={setTravelMode} />
              </View>

              <View style={styles.fieldHeader}>
                <Text style={styles.fieldLabel}>Origin</Text>
                <Pressable onPress={handleUseCurrentLocation} style={({ pressed }) => [styles.linkButton, pressed ? styles.pressed : null]}>
                  {loadingLocation ? <ActivityIndicator color="#111827" size="small" /> : <Text style={styles.linkButtonText}>Use current location</Text>}
                </Pressable>
              </View>

              <PlaceSearchInput
                label="Origin"
                placeholder="Choose starting point..."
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

              <View style={styles.fieldHeader}>
                <Text style={styles.fieldLabel}>Destination</Text>
              </View>

              <PlaceSearchInput
                label="Destination"
                placeholder="Choose destination..."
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

              <Pressable
                onPress={() => {
                  if (routeResult?.polyline?.length) {
                    focusMap(routeResult.polyline);
                  }
                }}
                disabled={!routeResult?.polyline?.length}
                style={({ pressed }) => [styles.searchButton, !routeResult?.polyline?.length ? styles.searchButtonDisabled : null, pressed ? styles.pressed : null]}
              >
                <Text style={styles.searchButtonText}>{routeLoading ? 'Building…' : 'Get directions'}</Text>
              </Pressable>

              {routeResult ? (
                <View style={styles.routeMetaGrid}>
                  <View style={styles.metaPill}>
                    <Text style={styles.metaPillLabel}>ETA</Text>
                    <Text style={styles.metaPillValue}>{routeResult.durationText || '—'}</Text>
                  </View>
                  <View style={styles.metaPill}>
                    <Text style={styles.metaPillLabel}>Arrival</Text>
                    <Text style={styles.metaPillValue}>{routeResult.arrivalText || '—'}</Text>
                  </View>
                </View>
              ) : null}

              {routeError ? <Text style={styles.inlineWarning}>{routeError}</Text> : null}
              {routeResult?.notice ? <Text style={styles.inlineMeta}>{routeResult.notice}</Text> : null}
            </View>
          </ScrollView>
        ) : null}
      </View>

      {!mapsKeyStatus.available ? (
        <View style={styles.bannerWrap}>
          <Text style={styles.bannerWarning}>Missing EXPO_PUBLIC_GOOGLE_MAPS_API_KEY.</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#DCE3E8',
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  overlay: {
    position: 'absolute',
    left: 10,
    right: 10,
    gap: 8,
    pointerEvents: 'box-none',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(243, 246, 248, 0.95)',
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    ...theme.shadow.soft,
  },
  topSearchInput: {
    flex: 1,
    minHeight: 38,
    borderRadius: 12,
    paddingHorizontal: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7DDE5',
    color: '#111827',
    fontSize: 14,
    fontWeight: '600',
  },
  segmentButton: {
    width: 38,
    height: 38,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#EEF2F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonActive: {
    borderColor: '#6EDBC3',
    backgroundColor: 'rgba(110, 219, 195, 0.26)',
  },
  segmentButtonText: {
    fontSize: 17,
  },
  suggestionsBox: {
    marginTop: 8,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E3E7EC',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  suggestionRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F2F5',
  },
  suggestionTitle: {
    color: '#1A1A1A',
    fontSize: 15,
    fontWeight: '700',
  },
  suggestionSubtitle: {
    color: '#6B7280',
    fontSize: 13,
    marginTop: 2,
  },
  searchButtonInline: {
    width: 38,
    height: 38,
    borderRadius: 999,
    backgroundColor: '#10E58A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchButton: {
    minHeight: 42,
    borderRadius: 999,
    backgroundColor: '#10E58A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  searchButtonDisabled: {
    opacity: 0.55,
  },
  searchButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  panelScroller: {
    maxHeight: SCREEN_HEIGHT * 0.45,
  },
  panelCard: {
    backgroundColor: 'rgba(243, 246, 248, 0.95)',
    borderRadius: 18,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    ...theme.shadow.soft,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  panelTitle: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '900',
  },
  panelHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  panelHeaderActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chipButton: {
    minHeight: 30,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  chipButtonText: {
    color: '#1F2937',
    fontSize: 12,
    fontWeight: '800',
  },
  iconButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonText: {
    color: '#374151',
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '500',
  },
  panelSectionLabel: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  panelList: {
    gap: 8,
    paddingBottom: 2,
  },
  itineraryRow: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 2,
  },
  itineraryRowActive: {
    borderColor: '#6EDBC3',
    backgroundColor: '#F2FFFA',
  },
  itineraryRowTitle: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
  },
  itineraryRowSub: {
    color: '#4B5563',
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    padding: 14,
  },
  emptyText: {
    color: '#6B7280',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  panelHint: {
    color: '#6B7280',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
  },
  dayRow: {
    gap: 8,
    paddingRight: 6,
  },
  dayChip: {
    minHeight: 34,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  dayChipActive: {
    borderColor: '#6EDBC3',
    backgroundColor: 'rgba(110, 219, 195, 0.2)',
  },
  dayChipText: {
    color: '#1F2937',
    fontSize: 12,
    fontWeight: '800',
  },
  transportWrap: {
    overflow: 'hidden',
    borderRadius: 20,
  },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  fieldLabel: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  linkButton: {
    minHeight: 28,
    justifyContent: 'center',
  },
  linkButtonText: {
    color: '#374151',
    fontSize: 13,
    fontWeight: '800',
  },
  routeMetaGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  metaPill: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  metaPillLabel: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  metaPillValue: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '800',
  },
  inlineMeta: {
    color: '#4B5563',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
  },
  inlineWarning: {
    color: '#B45309',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
  },
  bannerWrap: {
    position: 'absolute',
    bottom: 20,
    left: 14,
    right: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.75)',
    padding: 10,
  },
  bannerWarning: {
    color: '#F6C453',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  numberedPin: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
  numberedPinText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
  },
  routeToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  routeCheckbox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxChecked: {
    borderColor: '#10E58A',
    backgroundColor: '#10E58A',
  },
  checkboxMark: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  routeToggleLabel: {
    color: '#1F2937',
    fontSize: 14,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.84,
  },
});