const CHANNEL_ID = 'foreground_notifications';

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

const toDataPayload = data =>
  Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)]));

async function sendFcmToUser({ db, messaging }, userId, notification, data) {
  if (!userId) {
    console.log('Missing userId for FCM notification, skipping');
    return false;
  }

  const userDocRef = db.collection('users').doc(userId);
  const userSnap = await userDocRef.get();
  const userData = userSnap.exists ? userSnap.data() : null;
  const token = userData ? userData.fcmToken : null;

  if (!token) {
    console.log(`No FCM token for user ${userId}, skipping`);
    return false;
  }

  try {
    await messaging.send({
      token,
      notification,
      data: toDataPayload(data),
      android: {
        priority: 'high',
        notification: {
          channelId: CHANNEL_ID,
          sound: 'default',
        },
      },
      apns: {
        headers: { 'apns-priority': '10' },
        payload: { aps: { sound: 'default' } },
      },
    });
    return true;
  } catch (error) {
    if (error && INVALID_TOKEN_CODES.has(error.code)) {
      console.warn(`Clearing invalid FCM token for user ${userId} (${error.code})`);
      await userDocRef.set({ fcmToken: null }, { merge: true });
      return false;
    }
    throw error;
  }
}

async function processDueReminders({ db, messaging, now = Date.now() }) {
  const dueSnap = await db
    .collectionGroup('userNotes')
    .where('reminderSent', '==', false)
    .where('reminderTime', '<=', now)
    .limit(300)
    .get();

  if (dueSnap.empty) {
    console.log('No due reminders');
    return { checked: 0, sent: 0 };
  }

  console.log(`Found ${dueSnap.size} due reminder(s)`);
  const batch = db.batch();
  let sentCount = 0;

  for (const docSnap of dueSnap.docs) {
    const note = docSnap.data() || {};
    const parentUser =
      docSnap.ref && docSnap.ref.parent && docSnap.ref.parent.parent
        ? docSnap.ref.parent.parent.id
        : null;
    const userId = note.userId || parentUser;
    const title = note.title || 'Untitled note';

    try {
      const delivered = await sendFcmToUser(
        { db, messaging },
        userId,
        { title: 'Reminder', body: title },
        { type: 'reminder', noteId: docSnap.id, title },
      );
      if (delivered) {
        batch.update(docSnap.ref, { reminderSent: true });
        sentCount += 1;
        console.log(`Reminder sent for note ${docSnap.id} to ${userId}`);
      }
    } catch (error) {
      console.error(`Failed to send reminder for note ${docSnap.id}:`, error);
    }
  }

  if (sentCount > 0) {
    await batch.commit();
  }

  return { checked: dueSnap.size, sent: sentCount };
}

async function processNewNote({ db, messaging }, { userId, noteId, note }) {
  const title = (note && note.title) || 'Untitled note';
  try {
    const delivered = await sendFcmToUser(
      { db, messaging },
      userId,
      { title: 'New note added', body: title },
      { type: 'new_note', noteId, title },
    );
    if (delivered) {
      console.log(`New-note notification sent to ${userId}`);
    }
    return delivered;
  } catch (error) {
    console.error(`Failed to notify new note ${noteId}:`, error);
    return false;
  }
}

module.exports = {
  CHANNEL_ID,
  sendFcmToUser,
  processDueReminders,
  processNewNote,
};

