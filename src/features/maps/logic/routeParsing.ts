export type LatLngLike = {
  lat: number;
  lng: number;
};

export function approxDistanceKm(a?: Partial<LatLngLike> | null, b?: Partial<LatLngLike> | null): number {
  if (!a || !b) return Number.POSITIVE_INFINITY;

  const dx = Number(a.lat) - Number(b.lat);
  const dy = Number(a.lng) - Number(b.lng);
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return Number.POSITIVE_INFINITY;

  return Math.sqrt(dx * dx + dy * dy) * 111;
}

export function getLegPinsFromInputs({
  originCoords,
  destinationCoords,
}: {
  originCoords?: Partial<LatLngLike> | null;
  destinationCoords?: Partial<LatLngLike> | null;
}): { start: LatLngLike | null; end: LatLngLike | null } | null {
  const start =
    originCoords && Number.isFinite(originCoords.lat) && Number.isFinite(originCoords.lng)
      ? { lat: Number(originCoords.lat), lng: Number(originCoords.lng) }
      : null;

  const end =
    destinationCoords && Number.isFinite(destinationCoords.lat) && Number.isFinite(destinationCoords.lng)
      ? { lat: Number(destinationCoords.lat), lng: Number(destinationCoords.lng) }
      : null;

  return start || end ? { start, end } : null;
}

export function deriveAnchorLabel(itinerary?: { title?: string | null; text?: string | null } | null): string {
  const title = String(itinerary?.title || '').trim();
  const text = String(itinerary?.text || '').trim();

  let base = title.includes('•') ? title.split('•')[0].trim() : title;

  if (!base || base.length < 3 || /^(trip|itinerary|saved itinerary)$/i.test(base)) {
    const match = text.match(/\bBase:\s*([^•\n\r]+)/i);
    if (match?.[1]) base = String(match[1]).trim();
  }

  if (!base) {
    const firstLine = text.split(/\r?\n/)[0] || '';
    if (firstLine.includes('•')) base = firstLine.split('•')[0].trim();
  }

  base = String(base || '').trim();
  if (!base) return '';

  const lower = `${title}\n${text}`.toLowerCase();
  const philippinesHint =
    /\bphp\b/.test(lower) ||
    /\bphilippin/.test(lower) ||
    /\bmanila\b|\bcebu\b|\bdavao\b|\bbaguio\b|\bboracay\b|\bsiargao\b|\bintramuros\b|\brizal park\b|\broxas\b/.test(lower);

  if (base.includes(',')) return base;
  if (philippinesHint) return `${base}, Philippines`;
  return base;
}