import { getAuth, onAuthStateChanged, User } from '@react-native-firebase/auth'
import { AuthorizationStatus, getMessaging, requestPermission } from '@react-native-firebase/messaging';
import { createContext, useContext, useEffect, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';

export type UserProfile = {
    uid: string;
    name: string;
    email: string
}

type AuthContextType = {
    user: User | null
    profile: UserProfile | null
    initializing: boolean
    logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextType>({
    user: null,
    profile: null,
    initializing: true,
    logout: async () => {},
})

export function useAuth() {
    return useContext(AuthContext)
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [profile, setProfile] = useState<UserProfile | null>(null)
    const [initializing, setInitializing] = useState(true)

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(getAuth(), async currentUser => {
            setUser(currentUser)
            if (currentUser) {
                const userProfile: UserProfile = {
                    uid: currentUser.uid,
                    name: currentUser.displayName ?? currentUser.email ?? 'User',
                    email: currentUser.email ?? 'Email not shared',
                }
                setProfile(userProfile)
            } else {
                setProfile(null)
            }
            setInitializing(false)

            if (currentUser) {
                try {
                    if (Platform.OS === 'android' && Platform.Version >= 33) {
                        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
                    }
                    const messaging = getMessaging();
                    const authStatus = await requestPermission(messaging)
                    const enabled = authStatus === AuthorizationStatus.AUTHORIZED || authStatus === AuthorizationStatus.PROVISIONAL;
                    if (enabled) {
                        console.log('Notification permission granted')
                    }
                } catch (error) {
                    console.warn('Notification permission error:', error)
                }
            }
        })
        return unsubscribe
    }, [])

    const logout = async () => {
        await getAuth().signOut()
    }

    return (
        <AuthContext.Provider value={{ user, profile, initializing, logout }}>
            {children}
        </AuthContext.Provider>
    )
}
