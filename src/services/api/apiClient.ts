import { auth } from '../../config/firebase';
import { env } from '../../config/env';

type TripState = Record<string, unknown>;

type ChatRequestInput =
  | string
  | {
      message?: string;
      messages?: Array<{ role?: string; content?: string }>;
      trip_state?: TripState;
    };

function buildAppContext() {
  const now = new Date();

  return {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Manila',
    todayISO: now.toISOString().slice(0, 10),
    nowISO: now.toISOString(),
  };
}

function buildPayload(input: ChatRequestInput, tripState: TripState = {}) {
  const appContext = buildAppContext();

  if (typeof input === 'string') {
    return {
      message: input,
      trip_state: {
        ...(tripState || {}),
        app_context: appContext,
      },
    };
  }

  const incomingTripState =
    input?.trip_state && typeof input.trip_state === 'object'
      ? input.trip_state
      : {};

  return {
    ...input,
    trip_state: {
      ...incomingTripState,
      ...(tripState || {}),
      app_context: appContext,
    },
  };
}

async function readBodySafe(response: Response) {
  const text = await response.text().catch(() => '');

  try {
    return {
      json: JSON.parse(text),
      text,
    };
  } catch {
    return {
      json: null,
      text,
    };
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;

  if (!user) {
    return {};
  }

  try {
    const idToken = await user.getIdToken();

    if (!idToken) {
      return {};
    }

    return {
      Authorization: `Bearer ${idToken}`,
    };
  } catch {
    return {};
  }
}

async function postJson<T>(endpoint: string, payload: unknown): Promise<T> {
  const authHeaders = await getAuthHeaders();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...authHeaders,
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);
  let response: Response;

  try {
    response = await fetch(`${env.apiBaseUrl}${endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (error) {
    if ((error as { name?: string } | null)?.name === 'AbortError') {
      throw new Error('The request took too long. Please check your connection and try again.');
    }

    throw new Error(
      'Backend unreachable. Check your connection and EXPO_PUBLIC_API_BASE_URL, then try again.',
    );
  } finally {
    clearTimeout(timeout);
  }

  const { json, text } = await readBodySafe(response);

  if (!response.ok) {
    const errorJson = json as { error?: string; message?: string } | null;
    const message =
      errorJson?.error ||
      errorJson?.message ||
      text ||
      `Request failed (${response.status})`;

    if (response.status === 401 || response.status === 403) {
      throw new Error('Your session expired or access was denied. Please sign in again, then retry.');
    }

    if (response.status >= 500) {
      throw new Error('TravelMate could not reach the server cleanly. Please try again in a moment.');
    }

    throw new Error(message);
  }

  return (json || {}) as T;
}

export async function sendChat(
  input: ChatRequestInput,
  tripState: TripState = {},
): Promise<{ reply: string }> {
  const payload = buildPayload(input, tripState);
  const json = await postJson<{ reply?: string }>('/v1/chat', payload);

  if (typeof json.reply !== 'string') {
    throw new Error('Backend response missing `reply`.');
  }

  return { reply: json.reply };
}