export function toArrayText(value: string[] | string | null | undefined): string {
  if (Array.isArray(value)) {
    return value.filter(Boolean).join(', ');
  }
  return String(value || '').trim();
}

export function parseCsvInput(value: string | null | undefined): string[] {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export type ProfileSummaryInput = {
  bio?: string | null;
  travelPreferences?: string[] | string | null;
  interests?: string[] | string | null;
  travelStyle?: string | null;
  budgetStyle?: string | null;
  personalTravelNotes?: string | null;
};

export function buildProfileSummary({
  bio,
  travelPreferences,
  interests,
  travelStyle,
  budgetStyle,
  personalTravelNotes,
}: ProfileSummaryInput): string {
  const parts: string[] = [];
  const legacyBio = String(bio || '').trim();
  if (legacyBio) parts.push(legacyBio);

  const preferences = parseCsvInput(toArrayText(travelPreferences));
  const profileInterests = parseCsvInput(toArrayText(interests));

  if (preferences.length) parts.push(`Travel preferences: ${preferences.join(', ')}.`);
  if (profileInterests.length) parts.push(`Interests: ${profileInterests.join(', ')}.`);
  if (String(travelStyle || '').trim()) parts.push(`Travel style: ${String(travelStyle).trim()}.`);
  if (String(budgetStyle || '').trim()) parts.push(`Budget style: ${String(budgetStyle).trim()}.`);
  if (String(personalTravelNotes || '').trim()) {
    parts.push(`Personal notes: ${String(personalTravelNotes).trim()}.`);
  }

  return parts.join(' ').trim();
}

export function profileStatsText(profile: {
  travelPreferences?: string[] | string | null;
  interests?: string[] | string | null;
  travelStyle?: string | null;
  budgetStyle?: string | null;
}): string {
  const preferenceCount = parseCsvInput(toArrayText(profile.travelPreferences)).length;
  const interestCount = parseCsvInput(toArrayText(profile.interests)).length;

  return [
    preferenceCount ? `${preferenceCount} preference${preferenceCount > 1 ? 's' : ''}` : null,
    interestCount ? `${interestCount} interest${interestCount > 1 ? 's' : ''}` : null,
    profile.travelStyle ? profile.travelStyle : null,
    profile.budgetStyle ? profile.budgetStyle : null,
  ]
    .filter(Boolean)
    .join(' • ');
}