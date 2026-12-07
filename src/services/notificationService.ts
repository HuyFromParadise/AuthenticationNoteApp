
import {
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';

const { NotificationModule } = NativeModules;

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
  if (!NotificationModule) {
    console.warn('NotificationModule is not registered');
    return;
  }

  NotificationModule.displayNotification(title, body);
};
