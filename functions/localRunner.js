const fs = require('fs');
const path = require('path');
const { processDueReminders, processNewNote } = require('./reminderHandlers');

const DEFAULT_POLL_MS = 10 * 1000;

function findServiceAccountPath(
  searchDirs = [path.resolve(__dirname, '..'), __dirname],
  fsModule = fs,
) {
  const envPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (envPath && fsModule.existsSync(envPath)) {
    return envPath;
  }

  for (const dir of searchDirs) {
    if (!fsModule.existsSync(dir)) {
      continue;
    }

    const directKey = path.join(dir, 'serviceAccountKey.json');
    if (fsModule.existsSync(directKey)) {
      return directKey;
    }

    const entries = fsModule.readdirSync(dir);
    const matched = entries.find(
      name =>
        name.endsWith('.json') &&
        (name.includes('firebase-adminsdk') || name === 'service-account.json'),
    );
    if (matched) {
      return path.join(dir, matched);
    }
  }

  return null;
}

function startLocalReminderWorker({
  db,
  messaging,
  intervalMs = DEFAULT_POLL_MS,
}) {
  let running = false;
  let stopped = false;

  const runCheck = async () => {
    if (running || stopped) {
      return;
    }
    running = true;
    try {
      await processDueReminders({ db, messaging, now: Date.now() });
    } catch (error) {
      console.error('[localRunner] Reminder check error:', error.message || error);
    } finally {
      running = false;
    }
  };

  runCheck();
  const timer = setInterval(runCheck, intervalMs);

  let isInitialSnapshot = true;
  const unsubscribeSnapshot = db.collectionGroup('userNotes').onSnapshot(
    snapshot => {
      if (isInitialSnapshot) {
        isInitialSnapshot = false;
        return;
      }

      for (const change of snapshot.docChanges()) {
        if (change.type !== 'added') {
          continue;
        }
        const docSnap = change.doc;
        const note = docSnap.data() || {};
        const parentUser =
          docSnap.ref && docSnap.ref.parent && docSnap.ref.parent.parent
            ? docSnap.ref.parent.parent.id
            : null;
        const userId = note.userId || parentUser;

        processNewNote(
          { db, messaging },
          { userId, noteId: docSnap.id, note },
        ).catch(err => {
          console.error('[localRunner] New-note FCM error:', err);
        });
      }
    },
    error => {
      console.error('[localRunner] New-note listener error:', error.message || error);
    },
  );

  return () => {
    stopped = true;
    clearInterval(timer);
    if (typeof unsubscribeSnapshot === 'function') {
      unsubscribeSnapshot();
    }
  };
}

async function waitForServiceAccountPath() {
  const repoRoot = path.resolve(__dirname, '..');
  const existing = findServiceAccountPath([repoRoot, __dirname]);
  if (existing) {
    return existing;
  }

  console.log('==============================================================');
  console.log('Spark-Plan Local FCM Cloud-Function Runner');
  console.log('Waiting for Firebase Admin Service Account JSON key...');
  console.log('');
  console.log('1. Open: https://console.firebase.google.com/project/fir-4e0ab/settings/serviceaccounts/adminsdk');
  console.log('2. Click "Generate new private key" -> "Generate key"');
  console.log(`3. Move/save the downloaded .json file into: ${repoRoot}`);
  console.log('   (Detected automatically within 2 seconds!)');
  console.log('==============================================================');

  return new Promise(resolve => {
    const watcher = setInterval(() => {
      const found = findServiceAccountPath([repoRoot, __dirname]);
      if (found) {
        clearInterval(watcher);
        resolve(found);
      }
    }, 2000);
  });
}

async function main() {
  const { cert, initializeApp } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  const { getMessaging } = require('firebase-admin/messaging');

  const keyPath = await waitForServiceAccountPath();
  console.log(`[localRunner] Using service account key: ${keyPath}`);

  const serviceAccount = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
  initializeApp({
    credential: cert(serviceAccount),
  });

  const db = getFirestore();
  const messaging = getMessaging();

  console.log('[localRunner] Connected to Firestore & FCM (checking due reminders every 10s)...');
  const stop = startLocalReminderWorker({
    db,
    messaging,
    intervalMs: DEFAULT_POLL_MS,
  });

  const shutdown = () => {
    console.log('\n[localRunner] Shutting down...');
    stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  main().catch(err => {
    console.error('[localRunner] Fatal error:', err);
    process.exit(1);
  });
}

module.exports = {
  findServiceAccountPath,
  startLocalReminderWorker,
};
