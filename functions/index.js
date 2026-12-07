const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { processDueReminders, processNewNote } = require('./reminderHandlers');

initializeApp();
const db = getFirestore();

exports.sendDueReminders = onSchedule(
  { schedule: 'every 1 minutes', timeZone: 'Asia/Ho_Chi_Minh' },
  async () => {
    await processDueReminders({
      db,
      messaging: getMessaging(),
      now: Date.now(),
    });
  },
);

exports.notifyNewNote = onDocumentCreated(
  'notes/{userId}/userNotes/{noteId}',
  async event => {
    const note = event.data ? event.data.data() : {};
    await processNewNote(
      { db, messaging: getMessaging() },
      {
        userId: event.params.userId,
        noteId: event.params.noteId,
        note,
      },
    );
  },
);

