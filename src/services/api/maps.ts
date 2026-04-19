import AsyncStorage from '@react-native-async-storage/async-storage';
import { env } from '../../config/env';

export type LatLng = {
  lat: number;
  lng: number;
};

export type TransportMode = 'drive' | 'walk' | 'bike' | 'transit';

export type PlaceSuggestion = {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  location?: LatLng | null;
};

export type ResolvedPlace = PlaceSuggestion & {
  location: LatLng;
};

export type RouteResult = {
  polyline: LatLng[];
  distanceText: string;
  durationText: string;
  arrivalText: string;
  startAddress: string;
  endAddress: string;
  mode: TransportMode;
  isEstimate?: boolean;
  notice?: string;
};

const GOOGLE_MAPS_API_KEY = String(env.googleMapsApiKey || '').trim();
const PLACES_TEXT_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const PLACE_DETAILS_URL = 'https://places.googleapis.com/v1/places';
const ROUTES_COMPUTE_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const DEFAULT_CENTER = { lat: 12.8797, lng: 121.774 } as const;
const REQUEST_TIMEOUT_MS = 12000;
const PLACE_CACHE_KEY = 'travelmate-mobile-place-cache-v1';
const PLACE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PLACE_CACHE_MAX_ITEMS = 250;

const TEXT_SEARCH_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.rating',
  'places.currentOpeningHours.openNow',
].join(',');

const PLACE_DETAILS_FIELD_MASK = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'rating',
  'currentOpeningHours.openNow',
].join(',');

const ROUTES_FIELD_MASK = [
  'routes.distanceMeters',
  'routes.duration',
  'routes.staticDuration',
  'routes.polyline.encodedPolyline',
].join(',');

type CachedPlaceRow = {
  ts: number;
  place: ResolvedPlace;
};

type PlaceCache = Record<string, CachedPlaceRow>;

let cacheLoaded = false;
let placeCache: PlaceCache = {};

function assertMapsKey() {
  if (!GOOGLE_MAPS_API_KEY) {
    throw new Error(
      'Missing EXPO_PUBLIC_GOOGLE_MAPS_API_KEY. Copy the same Google Maps key used by the web app into your Expo .env, then restart Expo.',
    );
  }
}

function clampNumber(value: unknown, min: number, max: number, fallback: number) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function normalizeCenter(center?: LatLng | null): LatLng | null {
  if (!center) return null;

  const lat = Number(center.lat);
  const lng = Number(center.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  return {
    lat: Math.min(90, Math.max(-90, lat)),
    lng: Math.min(180, Math.max(-180, lng)),
  };
}

function normalizeQuery(query = '') {
  return String(query || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, 180);
}

function isFreshTimestamp(ts: unknown) {
  return Number.isFinite(ts) && Date.now() - Number(ts) <= PLACE_CACHE_TTL_MS;
}

function buildCacheKey({
  query,
  center,
  radiusMeters,
  maxResultCount,
  restrictToCircle,
}: {
  query: string;
  center?: LatLng | null;
  radiusMeters?: number;
  maxResultCount?: number;
  restrictToCircle?: boolean;
}) {
  const q = normalizeQuery(query);
  const c = normalizeCenter(center);
  const radius = clampNumber(radiusMeters, 0, 50000, 50000);
  const max = clampNumber(maxResultCount, 1, 20, 8);

  return JSON.stringify({
    q,
    lat: c ? Number(c.lat.toFixed(4)) : null,
    lng: c ? Number(c.lng.toFixed(4)) : null,
    r: radius,
    m: max,
    rc: !!restrictToCircle,
  });
}

function pruneCache(cacheObj: PlaceCache): PlaceCache {
  const entries = Object.entries(cacheObj || {}).filter(([, value]) => {
    return value && typeof value === 'object' && isFreshTimestamp(value.ts) && value.place?.location;
  });

  entries.sort((a, b) => (Number(b[1]?.ts) || 0) - (Number(a[1]?.ts) || 0));

  return Object.fromEntries(entries.slice(0, PLACE_CACHE_MAX_ITEMS));
}

async function ensurePlaceCacheLoaded() {
  if (cacheLoaded) return;
  cacheLoaded = true;

  try {
    const raw = await AsyncStorage.getItem(PLACE_CACHE_KEY);
    if (!raw) {
      placeCache = {};
      return;
    }

    const parsed = JSON.parse(raw) as PlaceCache;
    placeCache = parsed && typeof parsed === 'object' ? pruneCache(parsed) : {};
  } catch {
    placeCache = {};
  }
}

async function writePlaceCache() {
  try {
    placeCache = pruneCache(placeCache);
    await AsyncStorage.setItem(PLACE_CACHE_KEY, JSON.stringify(placeCache));
  } catch {
    // ignore cache write failures
  }
}

async function getCachedPlace(args: {
  query: string;
  center?: LatLng | null;
  radiusMeters?: number;
  maxResultCount?: number;
  restrictToCircle?: boolean;
}) {
  await ensurePlaceCacheLoaded();

  const key = buildCacheKey(args);
  const row = placeCache[key];
  if (!row || !isFreshTimestamp(row.ts) || !row.place?.location) return null;
  return row.place;
}

async function cacheResolvedPlace(
  query: string,
  place: ResolvedPlace,
  input?: { center?: LatLng | null; radiusMeters?: number; maxResultCount?: number; restrictToCircle?: boolean },
) {
  if (!query || !place?.location) return;
  await ensurePlaceCacheLoaded();

  const key = buildCacheKey({
    query,
    center: input?.center,
    radiusMeters: input?.radiusMeters,
    maxResultCount: input?.maxResultCount,
    restrictToCircle: input?.restrictToCircle,
  });

  placeCache[key] = {
    ts: Date.now(),
    place,
  };

  await writePlaceCache();
}

function formatArrivalText(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';

  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(Date.now() + seconds * 1000));
}

function formatDistanceText(meters: number) {
  if (!Number.isFinite(meters) || meters <= 0) return '';
  if (meters < 1000) return `${Math.max(1, Math.round(meters))} m`;

  const km = meters / 1000;
  return km >= 10 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
}

function formatDurationText(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';

  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0 && minutes > 0) return `${hours} hr ${minutes} min`;
  if (hours > 0) return `${hours} hr`;
  return `${totalMinutes} min`;
}

function parseDurationSeconds(value: unknown) {
  const raw = String(value || '').trim();
  const match = raw.match(/^(\d+(?:\.\d+)?)s$/i);
  if (!match) return 0;
  return Math.round(Number(match[1]) || 0);
}

function decodePolyline(encoded = ''): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const deltaLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += deltaLat;

    shift = 0;
    result = 0;

    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const deltaLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += deltaLng;

    points.push({
      lat: lat / 1e5,
      lng: lng / 1e5,
    });
  }

  return points;
}

function parseLatLng(value: unknown): LatLng | null {
  const lat = Number((value as { lat?: unknown; latitude?: unknown })?.lat ?? (value as { latitude?: unknown })?.latitude);
  const lng = Number((value as { lng?: unknown; longitude?: unknown })?.lng ?? (value as { longitude?: unknown })?.longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function mapPlaceFromGoogle(place: any): ResolvedPlace | null {
  const location = parseLatLng(place?.location);
  if (!location) return null;

  const title = String(place?.displayName?.text || place?.formattedAddress || 'Selected place').trim();
  const subtitle = String(place?.formattedAddress || '').trim();

  return {
    id: String(place?.id || title),
    title,
    subtitle,
    description: subtitle || title,
    location,
  };
}

function circleToViewportRect(center: LatLng, radiusMeters: number) {
  const radius = clampNumber(radiusMeters, 0, 50000, 50000);
  const dLat = radius / 111000;
  const latRad = (center.lat * Math.PI) / 180;
  const cosLat = Math.max(0.2, Math.cos(latRad));
  const dLng = radius / (111000 * cosLat);

  return {
    low: {
      latitude: Math.max(-90, center.lat - dLat),
      longitude: Math.max(-180, center.lng - dLng),
    },
    high: {
      latitude: Math.min(90, center.lat + dLat),
      longitude: Math.min(180, center.lng + dLng),
    },
  };
}

function mapTravelMode(mode: TransportMode): 'DRIVE' | 'WALK' | 'BICYCLE' | 'TRANSIT' {
  switch (mode) {
    case 'walk':
      return 'WALK';
    case 'bike':
      return 'BICYCLE';
    case 'transit':
      return 'TRANSIT';
    case 'drive':
    default:
      return 'DRIVE';
  }
}

function looksLikeLatLngQuery(query = '') {
  return /^\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*$/.test(String(query || ''));
}

function normalizeCoordinateQuery(query = '') {
  const [latRaw, lngRaw] = String(query || '').split(',');
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return {
    id: `${lat},${lng}`,
    title: 'Pinned location',
    subtitle: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
    description: `${lat.toFixed(6)}, ${lng.toFixed(6)}`,
    location: { lat, lng },
  } as ResolvedPlace;
}

function timeoutSignal(ms = REQUEST_TIMEOUT_MS) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  return null;
}

function mergeSignals(...signals: Array<AbortSignal | null | undefined>) {
  const validSignals = signals.filter(Boolean) as AbortSignal[];
  if (!validSignals.length) return undefined;
  if (validSignals.length === 1) return validSignals[0];

  const controller = new AbortController();

  const abort = () => {
    if (!controller.signal.aborted) controller.abort();
  };

  validSignals.forEach((signal) => {
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
  });

  return controller.signal;
}

async function readGoogleJson(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const json = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      json?.error?.message ||
      json?.error_message ||
      `Google Maps request failed (${response.status}).`;
    throw new Error(message);
  }

  return json;
}

async function placesTextSearch(input: {
  query: string;
  bias?: LatLng | null;
  radiusMeters?: number;
  maxResultCount?: number;
  restrictToCircle?: boolean;
  signal?: AbortSignal;
}) {
  assertMapsKey();

  const q = String(input.query || '').trim();
  if (!q) return [] as ResolvedPlace[];

  const center = normalizeCenter(input.bias);
  const radiusMeters = clampNumber(input.radiusMeters, 0, 50000, 35000);
  const maxResultCount = clampNumber(input.maxResultCount, 1, 20, 6);
  const restrictToCircle = !!input.restrictToCircle;

  const circle = center
    ? {
        center: {
          latitude: center.lat,
          longitude: center.lng,
        },
        radius: radiusMeters,
      }
    : null;

  const body = {
    textQuery: q,
    maxResultCount,
    ...(center
      ? restrictToCircle
        ? { locationRestriction: { rectangle: circleToViewportRect(center, radiusMeters) } }
        : { locationBias: { circle } }
      : {}),
  };

  const json = await readGoogleJson(PLACES_TEXT_SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
      'X-Goog-FieldMask': TEXT_SEARCH_FIELD_MASK,
    },
    body: JSON.stringify(body),
    signal: mergeSignals(input.signal, timeoutSignal()),
  });

  const places = Array.isArray(json?.places) ? json.places : [];
  return places.map(mapPlaceFromGoogle).filter(Boolean) as ResolvedPlace[];
}

export function getMapsApiKeyStatus() {
  return {
    available: Boolean(GOOGLE_MAPS_API_KEY),
    apiBaseUrl: env.apiBaseUrl,
  };
}

export async function searchPlaces(query: string, input?: { bias?: LatLng | null; signal?: AbortSignal }) {
  const results = await placesTextSearch({
    query,
    bias: input?.bias || null,
    radiusMeters: 30000,
    maxResultCount: 6,
    restrictToCircle: false,
    signal: input?.signal,
  });

  return results.map((item) => ({
    id: item.id,
    title: item.title,
    subtitle: item.subtitle,
    description: item.description,
    location: item.location,
  })) as PlaceSuggestion[];
}

export async function resolvePlace(input: {
  query?: string;
  placeId?: string;
  bias?: LatLng | null;
  radiusMeters?: number;
  restrictToCircle?: boolean;
  signal?: AbortSignal;
}) {
  assertMapsKey();

  if (input.placeId) {
    const json = await readGoogleJson(`${PLACE_DETAILS_URL}/${encodeURIComponent(String(input.placeId).trim())}`, {
      method: 'GET',
      headers: {
        'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': PLACE_DETAILS_FIELD_MASK,
      },
      signal: mergeSignals(input.signal, timeoutSignal()),
    });

    const place = mapPlaceFromGoogle(json);
    if (!place) {
      throw new Error('Could not resolve that place yet.');
    }

    return place;
  }

  const q = String(input.query || '').trim();
  if (!q) {
    throw new Error('Missing place query.');
  }

  if (looksLikeLatLngQuery(q)) {
    const coordinatePlace = normalizeCoordinateQuery(q);
    if (coordinatePlace) return coordinatePlace;
  }

  const cacheArgs = {
    query: q,
    center: input.bias,
    radiusMeters: input.radiusMeters,
    maxResultCount: 5,
    restrictToCircle: input.restrictToCircle,
  };

  const cached = await getCachedPlace(cacheArgs);
  if (cached) return cached;

  const results = await placesTextSearch({
    query: q,
    bias: input.bias || null,
    radiusMeters: input.radiusMeters ?? 50000,
    maxResultCount: 5,
    restrictToCircle: input.restrictToCircle ?? true,
    signal: input.signal,
  });

  const place = results[0] || null;
  if (!place) {
    throw new Error('Could not find that location.');
  }

  await cacheResolvedPlace(q, place, {
    center: input.bias,
    radiusMeters: input.radiusMeters,
    maxResultCount: 5,
    restrictToCircle: input.restrictToCircle,
  });

  return place;
}

export async function buildRoute(input: {
  origin: LatLng;
  destination: LatLng;
  mode: TransportMode;
  originLabel?: string;
  destinationLabel?: string;
  signal?: AbortSignal;
}) {
  assertMapsKey();

  const json = await readGoogleJson(ROUTES_COMPUTE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GOOGLE_MAPS_API_KEY,
      'X-Goog-FieldMask': ROUTES_FIELD_MASK,
    },
    body: JSON.stringify({
      origin: {
        location: {
          latLng: {
            latitude: input.origin.lat,
            longitude: input.origin.lng,
          },
        },
      },
      destination: {
        location: {
          latLng: {
            latitude: input.destination.lat,
            longitude: input.destination.lng,
          },
        },
      },
      travelMode: mapTravelMode(input.mode),
      routingPreference: input.mode === 'drive' ? 'TRAFFIC_AWARE' : undefined,
      computeAlternativeRoutes: false,
      languageCode: 'en',
      units: 'METRIC',
    }),
    signal: mergeSignals(input.signal, timeoutSignal()),
  });

  const route = Array.isArray(json?.routes) ? json.routes[0] : null;
  const polyline = decodePolyline(String(route?.polyline?.encodedPolyline || ''));
  const durationSeconds = parseDurationSeconds(route?.duration || route?.staticDuration || 0);
  const distanceMeters = Number(route?.distanceMeters || 0);

  if (!route || !polyline.length) {
    throw new Error(`No ${input.mode} route found for this trip.`);
  }

  const durationText = formatDurationText(durationSeconds);
  const distanceText = formatDistanceText(distanceMeters);

  return {
    polyline,
    distanceText,
    durationText,
    arrivalText: formatArrivalText(durationSeconds),
    startAddress: String(input.originLabel || `${input.origin.lat.toFixed(5)}, ${input.origin.lng.toFixed(5)}`),
    endAddress: String(input.destinationLabel || `${input.destination.lat.toFixed(5)}, ${input.destination.lng.toFixed(5)}`),
    mode: input.mode,
    isEstimate: false,
    notice:
      input.mode === 'transit'
        ? 'Transit preview depends on live agency coverage and may be less complete than driving or walking.'
        : undefined,
  } as RouteResult;
}