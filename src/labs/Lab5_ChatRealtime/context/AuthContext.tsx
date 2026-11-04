import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  formatAuthError,
  getCurrentFirebaseUser,
  getSavedFirebaseConfig,
  initFirebase,
  isDemoConfig,
  listenConversations,
  loginUser,
  logoutUser,
  registerUser,
  setupUserPresence,
  subscribeAuthState,
} from '../../../services';
import { Conversation, UserProfile } from '../types';

interface AuthContextType {
  currentUser: User | null;
  userProfile: UserProfile | null;
  isLoading: boolean;
  totalUnreadCount: number;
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
  const [isFirebaseConfigured, setIsFirebaseConfigured] = useState<boolean>(true);

  // Khởi tạo Firebase và lắng nghe trạng thái đăng nhập
  const init = async () => {
    try {
      setIsLoading(true);
      const config = await getSavedFirebaseConfig();
      setIsFirebaseConfigured(!isDemoConfig(config));
      await initFirebase(config);

      const unsubscribe = subscribeAuthState((user: User | null) => {
        setCurrentUser(user);
        if (user) {
          const profile: UserProfile = {
            uid: user.uid,
            displayName: user.displayName || user.email?.split('@')[0] || 'Người dùng',
            email: user.email || '',
            online: true,
          };
          setUserProfile(profile);
          setupUserPresence(user.uid);
        } else {
          setUserProfile(null);
          setTotalUnreadCount(0);
        }
        setIsLoading(false);
      });

      return unsubscribe;
    } catch (e) {
      console.warn('Lỗi khởi tạo Firebase trong AuthProvider:', e);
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

  // Lắng nghe tổng số tin chưa đọc để hiển thị badge ở tab Home
  useEffect(() => {
    if (!currentUser) {
      setTotalUnreadCount(0);
      return;
    }

    const unsubscribeConv = listenConversations(
      currentUser.uid,
      (conversations: Conversation[]) => {
        const total = conversations.reduce((sum, item) => sum + (item.unreadCount || 0), 0);
        setTotalUnreadCount(total);
      }
    );

    return () => {
      unsubscribeConv();
    };
  }, [currentUser]);

  const handleLogin = async (email: string, pass: string): Promise<void> => {
    try {
      const user = await loginUser(email, pass);
      setCurrentUser(user);
      setUserProfile({
        uid: user.uid,
        displayName: user.displayName || user.email?.split('@')[0] || 'Người dùng',
        email: user.email || '',
        online: true,
      });
      setupUserPresence(user.uid);
    } catch (err: any) {
      const message = formatAuthError(err);
      throw new Error(message);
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
        setupUserPresence(user.uid);
      }
    } catch (err: any) {
      const message = formatAuthError(err);
      throw new Error(message);
    }
  };

  const handleLogout = async (): Promise<void> => {
    try {
      await logoutUser(currentUser?.uid);
      setCurrentUser(null);
      setUserProfile(null);
    } catch (e) {
      console.warn('Lỗi đăng xuất:', e);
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
