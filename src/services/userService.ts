import {
  ref,
  onValue,
  off,
  set,
  update,
  onDisconnect,
  serverTimestamp,
  get,
} from 'firebase/database';
import { getDbInstance } from './firebase';
import { UserProfile } from '../labs/Lab5_ChatRealtime/types';

/**
 * Thiết lập hệ thống Presence tự động:
 * Khi mất kết nối internet hoặc đóng app, Firebase sẽ tự động đổi online = false
 */
export const setupUserPresence = (uid: string): (() => void) => {
  const db = getDbInstance();
  const connectedRef = ref(db, '.info/connected');
  const userStatusRef = ref(db, `users/${uid}/online`);
  const lastSeenRef = ref(db, `users/${uid}/lastSeen`);

  const unsubscribe = onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
      onDisconnect(userStatusRef).set(false);
      onDisconnect(lastSeenRef).set(serverTimestamp());
      set(userStatusRef, true);
      set(lastSeenRef, serverTimestamp());
    }
  });

  return () => {
    off(connectedRef);
  };
};

/**
 * Cập nhật thủ công trạng thái online/offline
 */
export const setUserOnlineStatus = async (
  uid: string,
  online: boolean
): Promise<void> => {
  const db = getDbInstance();
  const userStatusRef = ref(db, `users/${uid}`);
  await update(userStatusRef, {
    online,
    lastSeen: serverTimestamp(),
  });
};

/**
 * Lắng nghe danh sách tất cả người dùng (loại trừ bản thân)
 * Cập nhật trạng thái online/offline theo thời gian thực
 * Trả về hàm hủy đăng ký (cleanup) cho useEffect
 */
export const listenAllUsers = (
  currentUid: string,
  onUsersUpdate: (users: UserProfile[]) => void
): (() => void) => {
  const db = getDbInstance();
  const usersRef = ref(db, 'users');

  const unsubscribe = onValue(usersRef, (snapshot) => {
    const data = snapshot.val();
    if (!data) {
      onUsersUpdate([]);
      return;
    }

    const userList: UserProfile[] = Object.keys(data)
      .filter((uid) => uid !== currentUid)
      .map((uid) => {
        const item = data[uid];
        return {
          uid,
          displayName: item.displayName || item.email?.split('@')[0] || 'Người dùng',
          email: item.email || '',
          avatar: item.avatar || '',
          online: Boolean(item.online),
          lastSeen: item.lastSeen ? Number(item.lastSeen) : undefined,
        };
      });

    // Sắp xếp: Ai online đứng trước, sau đó theo tên A-Z
    userList.sort((a, b) => {
      if (a.online === b.online) {
        return a.displayName.localeCompare(b.displayName);
      }
      return a.online ? -1 : 1;
    });

    onUsersUpdate(userList);
  });

  return () => {
    off(usersRef);
  };
};

/**
 * Lấy thông tin 1 người dùng theo UID
 */
export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  const db = getDbInstance();
  const userRef = ref(db, `users/${uid}`);
  const snap = await get(userRef);
  if (!snap.exists()) return null;
  const data = snap.val();
  return {
    uid,
    displayName: data.displayName || data.email?.split('@')[0] || 'Người dùng',
    email: data.email || '',
    avatar: data.avatar || '',
    online: Boolean(data.online),
    lastSeen: data.lastSeen ? Number(data.lastSeen) : undefined,
  };
};

/**
 * Lắng nghe thông tin real-time của 1 người dùng (để hiển thị trạng thái online trong header chat)
 */
export const listenUserProfile = (
  uid: string,
  onProfileUpdate: (profile: UserProfile | null) => void
): (() => void) => {
  const db = getDbInstance();
  const userRef = ref(db, `users/${uid}`);

  const unsubscribe = onValue(userRef, (snapshot) => {
    if (!snapshot.exists()) {
      onProfileUpdate(null);
      return;
    }
    const data = snapshot.val();
    onProfileUpdate({
      uid,
      displayName: data.displayName || data.email?.split('@')[0] || 'Người dùng',
      email: data.email || '',
      avatar: data.avatar || '',
      online: Boolean(data.online),
      lastSeen: data.lastSeen ? Number(data.lastSeen) : undefined,
    });
  });

  return () => {
    off(userRef);
  };
};

