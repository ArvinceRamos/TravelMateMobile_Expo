export type TravelProfileDraft = {
  displayName: string;
  email: string;
  homeBase: string;
  bio: string;
  travelPreferences: string;
  interests: string;
  travelStyle: string;
  budgetStyle: string;
  personalTravelNotes: string;
  photoURL: string;
  photoPath: string;
  aiProfileContext: string;
};

export function toArrayText(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .filter(Boolean)
      .map((item) => String(item).trim())
      .filter(Boolean)
      .join(', ');
  }

  return String(value || '').trim();
}

export function parseCsvInput(value: string): string[] {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function buildProfileSummary(input: Pick<
  TravelProfileDraft,
  'bio' | 'travelPreferences' | 'interests' | 'travelStyle' | 'budgetStyle' | 'personalTravelNotes'
>): string {
  const parts: string[] = [];
  const bio = String(input.bio || '').trim();
  const preferences = parseCsvInput(input.travelPreferences);
  const interests = parseCsvInput(input.interests);
  const travelStyle = String(input.travelStyle || '').trim();
  const budgetStyle = String(input.budgetStyle || '').trim();
  const personalTravelNotes = String(input.personalTravelNotes || '').trim();

  if (bio) parts.push(bio);
  if (preferences.length) parts.push(`Travel preferences: ${preferences.join(', ')}.`);
  if (interests.length) parts.push(`Interests: ${interests.join(', ')}.`);
  if (travelStyle) parts.push(`Travel style: ${travelStyle}.`);
  if (budgetStyle) parts.push(`Budget style: ${budgetStyle}.`);
  if (personalTravelNotes) parts.push(`Personal notes: ${personalTravelNotes}.`);

  return parts.join(' ').trim();
}

export function buildProfileStatsText(input: Pick<
  TravelProfileDraft,
  'travelPreferences' | 'interests' | 'travelStyle' | 'budgetStyle'
>): string {
  const preferenceCount = parseCsvInput(input.travelPreferences).length;
  const interestCount = parseCsvInput(input.interests).length;

  return [
    preferenceCount ? `${preferenceCount} preference${preferenceCount > 1 ? 's' : ''}` : null,
    interestCount ? `${interestCount} interest${interestCount > 1 ? 's' : ''}` : null,
    String(input.travelStyle || '').trim() || null,
    String(input.budgetStyle || '').trim() || null,
  ]
    .filter(Boolean)
    .join(' • ');
}

export function createEmptyTravelProfileDraft(): TravelProfileDraft {
  return {
    displayName: '',
    email: '',
    homeBase: '',
    bio: '',
    travelPreferences: '',
    interests: '',
    travelStyle: '',
    budgetStyle: '',
    personalTravelNotes: '',
    photoURL: '',
    photoPath: '',
    aiProfileContext: '',
  };
}