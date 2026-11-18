import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ensureNotificationChannel,
  formatAuthError,
  getCurrentFirebaseUser,
  getSavedFirebaseConfig,
  initFirebase,
  isDemoConfig,
  listenNotifications,
  listenUserChats,
  listenUserProfile,
  loginUser,
  logoutUser,
  registerUser,
  setupUserPresence,
  subscribeAuthState,
} from '../services';
import { UserChatItem, UserProfile } from '../types';

interface AuthContextType {
  currentUser: User | null;
  userProfile: UserProfile | null;
  isLoading: boolean;
  totalUnreadCount: number;
  unreadNotifCount: number;
  isFirebaseConfigured: boolean;
  login: (email: string, pass: string) => Promise<void>;
  register: (name: string, email: string, pass: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshConfig: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [totalUnreadCount, setTotalUnreadCount] = useState<number>(0);
  const [unreadNotifCount, setUnreadNotifCount] = useState<number>(0);
  const [isFirebaseConfigured, setIsFirebaseConfigured] = useState<boolean>(true);

  const init = async () => {
    try {
      setIsLoading(true);
      const config = await getSavedFirebaseConfig();
      setIsFirebaseConfigured(!isDemoConfig(config));
      await initFirebase(config);
      ensureNotificationChannel().catch(() => {});

      const unsubscribe = subscribeAuthState((user: User | null) => {
        setCurrentUser(user);
        if (user) {
          setUserProfile((prev) =>
            prev && prev.uid === user.uid
              ? prev
              : {
                  uid: user.uid,
                  displayName:
                    user.displayName || user.email?.split('@')[0] || 'NgÆ°á»i dÃ¹ng',
                  email: user.email || '',
                  avatar: user.photoURL || '',
                  online: true,
                }
          );
        } else {
          setUserProfile(null);
          setTotalUnreadCount(0);
          setUnreadNotifCount(0);
        }
        setIsLoading(false);
      });

      return unsubscribe;
    } catch (e) {
      console.warn('Lá»—i khá»Ÿi táº¡o Firebase trong AuthProvider:', e);
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let cleanupAuth: (() => void) | undefined;
    init().then((cleanup) => {
      cleanupAuth = cleanup;
    });

    return () => {
      if (cleanupAuth) cleanupAuth();
    };
  }, []);

  // Láº¯ng nghe Presence, Profile live, tá»•ng tin chÆ°a Ä‘á»c vÃ  sá»‘ thÃ´ng bÃ¡o chÆ°a Ä‘á»c
  useEffect(() => {
    if (!currentUser) {
      setTotalUnreadCount(0);
      setUnreadNotifCount(0);
      return;
    }

    const cleanupPresence = setupUserPresence(currentUser.uid);

    const cleanupProfile = listenUserProfile(currentUser.uid, (profile) => {
      if (profile) {
        setUserProfile(profile);
      }
    });

    const cleanupChats = listenUserChats(
      currentUser.uid,
      (chats: UserChatItem[]) => {
        const total = chats.reduce((sum, item) => sum + (item.unread || 0), 0);
        setTotalUnreadCount(total);
      }
    );

    const cleanupNotifs = listenNotifications(
      currentUser.uid,
      (_items, unreadCount) => {
        setUnreadNotifCount(unreadCount);
      }
    );

    return () => {
      cleanupPresence();
      cleanupProfile();
      cleanupChats();
      cleanupNotifs();
    };
  }, [currentUser]);

  const handleLogin = async (email: string, pass: string): Promise<void> => {
    try {
      const user = await loginUser(email, pass);
      setCurrentUser(user);
    } catch (err: any) {
      throw new Error(formatAuthError(err));
    }
  };

  const handleRegister = async (
    name: string,
    email: string,
    pass: string
  ): Promise<void> => {
    try {
      const profile = await registerUser(name, email, pass);
      setUserProfile(profile);
      const user = getCurrentFirebaseUser();
      if (user) {
        setCurrentUser(user);
      }
    } catch (err: any) {
      throw new Error(formatAuthError(err));
    }
  };

  const handleLogout = async (): Promise<void> => {
    try {
      await logoutUser(currentUser?.uid);
      setCurrentUser(null);
      setUserProfile(null);
      setTotalUnreadCount(0);
      setUnreadNotifCount(0);
    } catch (e) {
      console.warn('Lá»—i Ä‘Äƒng xuáº¥t:', e);
    }
  };

  const refreshConfig = async (): Promise<void> => {
    await init();
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        isLoading,
        totalUnreadCount,
        unreadNotifCount,
        isFirebaseConfigured,
        login: handleLogin,
        register: handleRegister,
        logout: handleLogout,
        refreshConfig,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
