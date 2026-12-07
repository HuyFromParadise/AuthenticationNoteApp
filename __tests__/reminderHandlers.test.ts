const {
  CHANNEL_ID,
  sendFcmToUser,
  processDueReminders,
  processNewNote,
} = require('../functions/reminderHandlers');

describe('reminderHandlers', () => {
  test('leaves reminderSent false and skips batch commit when user has no fcmToken', async () => {
    const batchUpdate = jest.fn();
    const batchCommit = jest.fn();
    const docRef = { id: 'note-1', parent: { parent: { id: 'user-1' } } };
    const db = {
      collection: jest.fn(() => ({
        doc: jest.fn(() => ({
          get: jest.fn().mockResolvedValue({ exists: false, data: () => null }),
          set: jest.fn(),
        })),
      })),
      collectionGroup: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        get: jest.fn().mockResolvedValue({
          empty: false,
          size: 1,
          docs: [
            {
              id: 'note-1',
              ref: docRef,
              data: () => ({ title: 'Buy milk', userId: 'user-1' }),
            },
          ],
        }),
      })),
      batch: jest.fn(() => ({ update: batchUpdate, commit: batchCommit })),
    };
    const messaging = { send: jest.fn() };

    const res = await processDueReminders({ db, messaging, now: 1000 });

    expect(res).toEqual({ checked: 1, sent: 0 });
    expect(messaging.send).not.toHaveBeenCalled();
    expect(batchUpdate).not.toHaveBeenCalled();
    expect(batchCommit).not.toHaveBeenCalled();
  });

  test('continues batch delivery after invalid-registration-token and marks only delivered reminderSent true', async () => {
    const batchUpdate = jest.fn();
    const batchCommit = jest.fn().mockResolvedValue(undefined);
    const staleUserSet = jest.fn().mockResolvedValue(undefined);
    const docRef1 = { id: 'note-stale', parent: { parent: { id: 'user-stale' } } };
    const docRef2 = { id: 'note-ok', parent: { parent: { id: 'user-ok' } } };

    const db = {
      collection: jest.fn(() => ({
        doc: jest.fn((uid: string) => ({
          get: jest.fn().mockResolvedValue({
            exists: true,
            data: () => ({
              fcmToken: uid === 'user-stale' ? 'bad-tok' : 'good-tok',
            }),
          }),
          set: staleUserSet,
        })),
      })),
      collectionGroup: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        get: jest.fn().mockResolvedValue({
          empty: false,
          size: 2,
          docs: [
            {
              id: 'note-stale',
              ref: docRef1,
              data: () => ({ title: 'Stale note', userId: 'user-stale' }),
            },
            {
              id: 'note-ok',
              ref: docRef2,
              data: () => ({ title: 'Valid note', userId: 'user-ok' }),
            },
          ],
        }),
      })),
      batch: jest.fn(() => ({ update: batchUpdate, commit: batchCommit })),
    };

    const invalidErr = Object.assign(new Error('Invalid token'), {
      code: 'messaging/invalid-registration-token',
    });
    const messaging = {
      send: jest
        .fn()
        .mockRejectedValueOnce(invalidErr)
        .mockResolvedValueOnce('msg-ok'),
    };

    const res = await processDueReminders({ db, messaging, now: 2000 });

    expect(res).toEqual({ checked: 2, sent: 1 });
    expect(staleUserSet).toHaveBeenCalledWith({ fcmToken: null }, { merge: true });
    expect(messaging.send).toHaveBeenLastCalledWith(
      expect.objectContaining({
        token: 'good-tok',
        android: expect.objectContaining({
          priority: 'high',
          notification: expect.objectContaining({ channelId: CHANNEL_ID }),
        }),
      }),
    );
    expect(batchUpdate).toHaveBeenCalledTimes(1);
    expect(batchUpdate).toHaveBeenCalledWith(docRef2, { reminderSent: true });
    expect(batchCommit).toHaveBeenCalledTimes(1);
  });

  test('clears unregistered fcmToken and returns false without throwing', async () => {
    const userSet = jest.fn().mockResolvedValue(undefined);
    const db = {
      collection: jest.fn(() => ({
        doc: jest.fn(() => ({
          get: jest.fn().mockResolvedValue({
            exists: true,
            data: () => ({ fcmToken: 'stale-tok' }),
          }),
          set: userSet,
        })),
      })),
    };
    const err = Object.assign(new Error('Unregistered'), {
      code: 'messaging/registration-token-not-registered',
    });
    const messaging = { send: jest.fn().mockRejectedValue(err) };

    const sent = await sendFcmToUser(
      { db, messaging },
      'user-3',
      { title: 'Reminder', body: 'Call mom' },
      { type: 'reminder', noteId: 'n3' },
    );

    expect(sent).toBe(false);
    expect(userSet).toHaveBeenCalledWith({ fcmToken: null }, { merge: true });
  });

  test('processNewNote sends new_note FCM payload', async () => {
    const db = {
      collection: jest.fn(() => ({
        doc: jest.fn(() => ({
          get: jest.fn().mockResolvedValue({
            exists: true,
            data: () => ({ fcmToken: 'tok-9' }),
          }),
        })),
      })),
    };
    const messaging = { send: jest.fn().mockResolvedValue('msg-9') };

    const sent = await processNewNote(
      { db, messaging },
      { userId: 'u9', noteId: 'n9', note: { title: 'Hello' } },
    );

    expect(sent).toBe(true);
    expect(messaging.send).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { type: 'new_note', noteId: 'n9', title: 'Hello' },
      }),
    );
  });
});

describe('localRunner', () => {
  test('findServiceAccountPath locates serviceAccountKey.json or firebase-adminsdk json', () => {
    const { findServiceAccountPath } = require('../functions/localRunner');
    const fakeFs = {
      existsSync: (p: string) => p.endsWith('functions'),
      readdirSync: (dir: string) =>
        dir.endsWith('functions')
          ? ['package.json', 'fir-4e0ab-firebase-adminsdk-abcde.json']
          : [],
    };
    const found = findServiceAccountPath(['/repo', '/repo/functions'], fakeFs);
    expect(found).toContain('fir-4e0ab-firebase-adminsdk-abcde.json');
  });

  test('startLocalReminderWorker skips initial snapshot notes and notifies only newly added notes', async () => {
    const { startLocalReminderWorker } = require('../functions/localRunner');
    let snapshotCb: any = null;
    const unsubSnapshot = jest.fn();

    const db = {
      collection: jest.fn(() => ({
        doc: jest.fn(() => ({
          get: jest.fn().mockResolvedValue({
            exists: true,
            data: () => ({ fcmToken: 'tok-live' }),
          }),
        })),
      })),
      collectionGroup: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        get: jest.fn().mockResolvedValue({ empty: true, size: 0, docs: [] }),
        onSnapshot: jest.fn((cb: any) => {
          snapshotCb = cb;
          return unsubSnapshot;
        }),
      })),
      batch: jest.fn(),
    };
    const messaging = { send: jest.fn().mockResolvedValue('msg-live') };

    const stop = startLocalReminderWorker({
      db,
      messaging,
      intervalMs: 60000,
    });

    snapshotCb?.({
      docChanges: () => [
        {
          type: 'added',
          doc: {
            id: 'old-note',
            ref: { parent: { parent: { id: 'u1' } } },
            data: () => ({ title: 'Old Note', userId: 'u1' }),
          },
        },
      ],
    });
    await Promise.resolve();
    expect(messaging.send).not.toHaveBeenCalled();

    snapshotCb?.({
      docChanges: () => [
        {
          type: 'added',
          doc: {
            id: 'fresh-note',
            ref: { parent: { parent: { id: 'u1' } } },
            data: () => ({ title: 'Fresh Note', userId: 'u1' }),
          },
        },
      ],
    });
    await new Promise<void>(resolve => setImmediate(resolve));

    expect(messaging.send).toHaveBeenCalledTimes(1);
    expect(messaging.send).toHaveBeenCalledWith(
      expect.objectContaining({
        token: 'tok-live',
        data: { type: 'new_note', noteId: 'fresh-note', title: 'Fresh Note' },
      }),
    );

    stop();
    expect(unsubSnapshot).toHaveBeenCalledTimes(1);
  });
});
