import { getAuth, onAuthStateChanged, User } from '@react-native-firebase/auth';
import { getMessaging, onTokenRefresh } from '@react-native-firebase/messaging';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import {
  doc,
  getFirestore,
  serverTimestamp,
  setDoc,
} from '@react-native-firebase/firestore';
import { removeFcmToken, saveFcmToken } from '../services/notificationService';

export type UserProfile = {
  uid: string;
  name: string;
  email: string;
};

type AuthContextType = {
  user: User | null;
  profile: UserProfile | null;
  initializing: boolean;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  initializing: true,
  logout: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(getAuth(), currentUser => {
      setUser(currentUser);
      if (currentUser) {
        const userProfile: UserProfile = {
          uid: currentUser.uid,
          name: currentUser.displayName ?? currentUser.email ?? 'User',
          email: currentUser.email ?? 'Email not shared',
        };
        setProfile(userProfile);
        setInitializing(false);

        (async () => {
          try {
            if (Platform.OS === 'android' && Platform.Version >= 33) {
              await PermissionsAndroid.request(
                PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
              );
            }
            await saveFcmToken(currentUser.uid, {
              email: userProfile.email,
              displayName: userProfile.name,
            });
          } catch (error) {
            console.warn('Notification permission/token error:', error);
          }
        })();
      } else {
        setProfile(null);
        setInitializing(false);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return;
    const messaging = getMessaging();
    const unsubscribeToken = onTokenRefresh(messaging, async token => {
      try {
        await setDoc(
          doc(getFirestore(), 'users', user.uid),
          { fcmToken: token, updatedAt: serverTimestamp() },
          { merge: true },
        );
      } catch (error) {
        console.warn('Failed to refresh FCM token:', error);
      }
    });
    return unsubscribeToken;
  }, [user]);

  const logout = async () => {
    if (user) {
      await Promise.race([
        removeFcmToken(user.uid),
        new Promise<void>(resolve => setTimeout(resolve, 1500)),
      ]);
    }
    try {
      await GoogleSignin.signOut();
    } catch (error) {
      console.warn('Google sign out skipped:', error);
    }
    await getAuth().signOut();
  };

  return (
    <AuthContext.Provider value={{ user, profile, initializing, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
