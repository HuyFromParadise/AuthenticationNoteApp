import {
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import {
  AuthorizationStatus,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  requestPermission,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import {
  doc,
  getFirestore,
  serverTimestamp,
  setDoc,
} from '@react-native-firebase/firestore';
import {
  extractReminderPayload,
  ReminderPayload,
} from './reminderUtils';

export const requestNotificationPermission = async () => {
  if (Platform.OS !== 'android') {
    return false;
  }

  if (Platform.Version >= 33) {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );

    return result === PermissionsAndroid.RESULTS.GRANTED;
  }

  return true;
};

export const displayNotification = (
  title: string,
  body: string,
) => {
  const { NotificationModule } = NativeModules;
  if (!NotificationModule) {
    console.warn('NotificationModule is not registered');
    return;
  }

  NotificationModule.displayNotification(title, body);
};

export const saveFcmToken = async (uid: string, extra?: Record<string, unknown>) => {
  const messaging = getMessaging();
  const authStatus = await requestPermission(messaging);
  const enabled =
    authStatus === AuthorizationStatus.AUTHORIZED ||
    authStatus === AuthorizationStatus.PROVISIONAL;
  if (!enabled) {
    console.warn('FCM permission not granted');
    return null;
  }
  const token = await getToken(messaging);
  await setDoc(
    doc(getFirestore(), 'users', uid),
    {
      fcmToken: token,
      updatedAt: serverTimestamp(),
      ...extra,
    },
    { merge: true },
  );
  return token;
};

export const removeFcmToken = async (uid: string) => {
  try {
    await setDoc(
      doc(getFirestore(), 'users', uid),
      { fcmToken: null, updatedAt: serverTimestamp() },
      { merge: true },
    );
  } catch (error) {
    console.warn('Failed to remove FCM token:', error);
  }
};

const handledReminderMessageIds = new Set<string>();

export const setupNotificationListeners = (
  onReminderAction?: (reminder: ReminderPayload) => void,
) => {
  const messaging = getMessaging();
  let active = true;

  const dispatchReminderIfNeeded = (remoteMessage: unknown) => {
    if (!active || !onReminderAction) {
      return;
    }
    const payload = extractReminderPayload(
      remoteMessage as Parameters<typeof extractReminderPayload>[0],
    );
    if (!payload) {
      return;
    }
    if (payload.messageId) {
      if (handledReminderMessageIds.has(payload.messageId)) {
        return;
      }
      handledReminderMessageIds.add(payload.messageId);
    }
    onReminderAction(payload);
  };

  const unsubscribeMessage = onMessage(messaging, async remoteMessage => {
    const title = remoteMessage.notification?.title ?? 'Notification';
    const body = remoteMessage.notification?.body ?? '';
    displayNotification(title, body);
    dispatchReminderIfNeeded(remoteMessage);
  });

  const unsubscribeOpened = onNotificationOpenedApp(messaging, remoteMessage => {
    dispatchReminderIfNeeded(remoteMessage);
  });

  getInitialNotification(messaging)
    .then(remoteMessage => {
      if (remoteMessage) {
        dispatchReminderIfNeeded(remoteMessage);
      }
    })
    .catch(error => {
      console.warn('Failed to read initial notification:', error);
    });

  return () => {
    active = false;
    unsubscribeMessage();
    unsubscribeOpened();
  };
};

export const registerBackgroundHandler = () => {
  const messaging = getMessaging();
  setBackgroundMessageHandler(messaging, async remoteMessage => {
    console.log('Background FCM message:', remoteMessage.notification);
  });
};
