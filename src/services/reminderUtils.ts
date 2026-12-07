export type ReminderMode = 'keep' | 'none' | 'preset' | 'custom';

export interface ReminderPayload {
  noteId: string;
  title: string;
  messageId?: string;
}

export function filterUpcomingReminders<
  T extends { reminderTime?: number | null; reminderSent?: boolean },
>(notes: T[]): T[] {
  return notes
    .filter(n => typeof n.reminderTime === 'number' && !n.reminderSent)
    .sort((a, b) => (a.reminderTime ?? 0) - (b.reminderTime ?? 0));
}

export function computeNextReminderPayload(
  mode: ReminderMode,
  opts: {
    existingReminderTime?: number | null;
    existingReminderSent?: boolean;
    presetMinutes?: number | null;
    customMinutesText?: string;
    now?: number;
  },
): { reminderTime: number | null; reminderSent: boolean; error?: string } {
  const now = opts.now ?? Date.now();

  if (mode === 'keep') {
    return {
      reminderTime: opts.existingReminderTime ?? null,
      reminderSent: opts.existingReminderSent ?? false,
    };
  }

  if (mode === 'none') {
    return {
      reminderTime: null,
      reminderSent: false,
    };
  }

  if (mode === 'preset') {
    if (typeof opts.presetMinutes !== 'number' || opts.presetMinutes <= 0) {
      return {
        reminderTime: null,
        reminderSent: false,
        error: 'Select a valid reminder duration.',
      };
    }
    return {
      reminderTime: now + opts.presetMinutes * 60 * 1000,
      reminderSent: false,
    };
  }

  const trimmed = (opts.customMinutesText ?? '').trim();
  const parsed = Number(trimmed);
  if (!trimmed || !Number.isFinite(parsed) || parsed <= 0) {
    return {
      reminderTime: null,
      reminderSent: false,
      error: 'Enter a valid number of minutes greater than 0.',
    };
  }

  return {
    reminderTime: now + Math.round(parsed * 60 * 1000),
    reminderSent: false,
  };
}

export function extractReminderPayload(
  remoteMessage:
    | {
        messageId?: string;
        data?: Record<string, unknown>;
        notification?: { title?: string; body?: string };
      }
    | null
    | undefined,
): ReminderPayload | null {
  if (!remoteMessage || !remoteMessage.data) {
    return null;
  }

  const type = remoteMessage.data.type;
  const noteId = remoteMessage.data.noteId;
  if (type !== 'reminder' || typeof noteId !== 'string' || !noteId.trim()) {
    return null;
  }

  const rawTitle = remoteMessage.data.title;
  const title =
    (typeof rawTitle === 'string' && rawTitle.trim()) ||
    remoteMessage.notification?.body ||
    remoteMessage.notification?.title ||
    'Untitled note';

  return {
    noteId,
    title,
    ...(remoteMessage.messageId ? { messageId: remoteMessage.messageId } : {}),
  };
}

