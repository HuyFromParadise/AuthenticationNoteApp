import { NativeModules } from 'react-native';
import {
  computeNextReminderPayload,
  extractReminderPayload,
  filterUpcomingReminders,
} from '../src/services/reminderUtils';

NativeModules.NotificationModule = {
  displayNotification: jest.fn(),
};

let mockOnMessageCb: ((msg: any) => void) | null = null;
let mockOnOpenedCb: ((msg: any) => void) | null = null;
let mockInitialNotification: any = null;

jest.mock('@react-native-firebase/messaging', () => ({
  AuthorizationStatus: { AUTHORIZED: 1, PROVISIONAL: 2 },
  getMessaging: jest.fn(() => ({})),
  getToken: jest.fn(),
  requestPermission: jest.fn(),
  setBackgroundMessageHandler: jest.fn(),
  onMessage: jest.fn((_m, cb) => {
    mockOnMessageCb = cb;
    return jest.fn();
  }),
  onNotificationOpenedApp: jest.fn((_m, cb) => {
    mockOnOpenedCb = cb;
    return jest.fn();
  }),
  getInitialNotification: jest.fn(() => Promise.resolve(mockInitialNotification)),
}));

jest.mock('@react-native-firebase/firestore', () => ({
  doc: jest.fn(),
  getFirestore: jest.fn(),
  serverTimestamp: jest.fn(),
  setDoc: jest.fn(),
}));

describe('reminderUtils', () => {
  test('filterUpcomingReminders excludes sent reminders and sorts ascending', () => {
    const notes = [
      { id: '1', reminderTime: 3000, reminderSent: false },
      { id: '2', reminderTime: 1000, reminderSent: true },
      { id: '3', reminderTime: 2000, reminderSent: false },
      { id: '4', reminderTime: null, reminderSent: false },
    ];
    expect(filterUpcomingReminders(notes).map(n => n.id)).toEqual(['3', '1']);
  });

  test('computeNextReminderPayload validates invalid custom minutes', () => {
    expect(
      computeNextReminderPayload('custom', { customMinutesText: '', now: 1000 }).error,
    ).toBeDefined();
    expect(
      computeNextReminderPayload('custom', { customMinutesText: '0', now: 1000 }).error,
    ).toBeDefined();
    expect(
      computeNextReminderPayload('custom', { customMinutesText: '-3', now: 1000 }).error,
    ).toBeDefined();
    expect(
      computeNextReminderPayload('custom', { customMinutesText: 'abc', now: 1000 }).error,
    ).toBeDefined();
  });

  test('computeNextReminderPayload handles keep, none, preset, and valid custom', () => {
    expect(
      computeNextReminderPayload('keep', {
        existingReminderTime: 5000,
        existingReminderSent: false,
      }),
    ).toEqual({ reminderTime: 5000, reminderSent: false });

    expect(computeNextReminderPayload('none', {})).toEqual({
      reminderTime: null,
      reminderSent: false,
    });

    expect(
      computeNextReminderPayload('preset', { presetMinutes: 5, now: 1000 }),
    ).toEqual({
      reminderTime: 1000 + 5 * 60 * 1000,
      reminderSent: false,
    });

    expect(
      computeNextReminderPayload('custom', { customMinutesText: '2', now: 1000 }),
    ).toEqual({
      reminderTime: 1000 + 2 * 60 * 1000,
      reminderSent: false,
    });
  });

  test('extractReminderPayload ignores new_note and extracts valid reminder payload', () => {
    expect(
      extractReminderPayload({
        data: { type: 'new_note', noteId: 'n1', title: 'Hi' },
      }),
    ).toBeNull();
    expect(
      extractReminderPayload({
        data: { type: 'reminder', title: 'Missing id' },
      }),
    ).toBeNull();
    expect(
      extractReminderPayload({
        messageId: 'm1',
        data: { type: 'reminder', noteId: 'n2', title: 'Submit Lab 5' },
      }),
    ).toEqual({ noteId: 'n2', title: 'Submit Lab 5', messageId: 'm1' });
  });
});

describe('setupNotificationListeners', () => {
  test('invokes onReminderAction once per messageId across foreground/initial and skips new_note', async () => {
    const { setupNotificationListeners } = require('../src/services/notificationService');
    mockInitialNotification = {
      messageId: 'cold-1',
      data: { type: 'reminder', noteId: 'note-cold', title: 'Cold reminder' },
      notification: { title: 'Reminder', body: 'Cold reminder' },
    };

    const onReminder = jest.fn();
    const unsub = setupNotificationListeners(onReminder);

    await Promise.resolve();
    expect(onReminder).toHaveBeenCalledTimes(1);
    expect(onReminder).toHaveBeenCalledWith({
      noteId: 'note-cold',
      title: 'Cold reminder',
      messageId: 'cold-1',
    });

    mockOnOpenedCb?.(mockInitialNotification);
    expect(onReminder).toHaveBeenCalledTimes(1);

    mockOnMessageCb?.({
      messageId: 'new-1',
      data: { type: 'new_note', noteId: 'note-new', title: 'New' },
      notification: { title: 'New note added', body: 'New' },
    });
    expect(onReminder).toHaveBeenCalledTimes(1);

    mockOnMessageCb?.({
      messageId: 'fg-2',
      data: { type: 'reminder', noteId: 'note-fg', title: 'Foreground due' },
      notification: { title: 'Reminder', body: 'Foreground due' },
    });
    expect(onReminder).toHaveBeenCalledTimes(2);
    expect(onReminder).toHaveBeenLastCalledWith({
      noteId: 'note-fg',
      title: 'Foreground due',
      messageId: 'fg-2',
    });

    unsub();
  });
});
