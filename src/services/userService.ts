import {
  ref,
  onValue,
  off,
  set,
  update,
  remove,
  onDisconnect,
  serverTimestamp,
  get,
} from 'firebase/database';
import { updateProfile } from 'firebase/auth';
import { getAuthInstance, getDbInstance } from './firebase';
import { UserProfile } from '../labs/Lab5_ChatRealtime/types';

/**
 * Thiết lập hệ thống Presence tự động với onDisconnect():
 * Khi mất kết nối internet hoặc tắt app đột ngột, Firebase tự động đổi online = false, ghi lastSeen và xóa activeConv
 */
export const setupUserPresence = (uid: string): (() => void) => {
  const db = getDbInstance();
  const connectedRef = ref(db, '.info/connected');
  const userStatusRef = ref(db, `users/${uid}/online`);
  const lastSeenRef = ref(db, `users/${uid}/lastSeen`);
  const activeConvRef = ref(db, `users/${uid}/activeConv`);

  const unsubscribe = onValue(connectedRef, (snap) => {
    if (snap.val() === true) {
      onDisconnect(userStatusRef).set(false);
      onDisconnect(lastSeenRef).set(serverTimestamp());
      onDisconnect(activeConvRef).remove();
      set(userStatusRef, true);
      set(lastSeenRef, serverTimestamp());
    }
  });

  return () => {
    off(connectedRef);
    unsubscribe();
  };
};

/**
 * Ghi nhận cuộc trò chuyện mà user đang mở (dùng onDisconnect().remove() để không bị kẹt)
 */
export const setUserActiveConversation = async (
  uid: string,
  convId: string | null
): Promise<void> => {
  const db = getDbInstance();
  const activeConvRef = ref(db, `users/${uid}/activeConv`);
  if (convId) {
    await onDisconnect(activeConvRef).remove();
    await set(activeConvRef, convId);
  } else {
    await remove(activeConvRef);
  }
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
 * Phần C: Cập nhật hồ sơ cá nhân (tên hiển thị & ảnh đại diện)
 * Cập nhật đồng thời Firebase Auth & Realtime Database users/{uid}
 * → Tự động cập nhật ngay ở Danh bạ, Home và Chat
 */
export const updateUserProfileData = async (
  uid: string,
  data: { displayName?: string; avatar?: string }
): Promise<void> => {
  const db = getDbInstance();
  const updates: Record<string, any> = {};
  if (data.displayName !== undefined) {
    const trimmed = data.displayName.trim();
    if (!trimmed) throw new Error('Tên hiển thị không được để trống.');
    updates.displayName = trimmed;
  }
  if (data.avatar !== undefined) {
    updates.avatar = data.avatar;
  }

  if (Object.keys(updates).length > 0) {
    await update(ref(db, `users/${uid}`), updates);
  }

  try {
    const auth = getAuthInstance();
    if (auth.currentUser && auth.currentUser.uid === uid) {
      await updateProfile(auth.currentUser, {
        ...(updates.displayName ? { displayName: updates.displayName } : {}),
        ...(updates.avatar !== undefined ? { photoURL: updates.avatar } : {}),
      });
    }
  } catch {
    // Non-fatal if Auth profile sync fails offline
  }
};

/**
 * Lắng nghe danh sách tất cả người dùng (loại trừ bản thân)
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
    unsubscribe();
  };
};

/**
 * Lắng nghe map tất cả users (bao gồm cả bản thân) theo UID -> UserProfile
 * Dùng trong Chat nhóm & GroupInfo để hiện tên/avatar/online từng thành viên
 */
export const listenUsersMap = (
  onMapUpdate: (usersMap: Record<string, UserProfile>) => void
): (() => void) => {
  const db = getDbInstance();
  const usersRef = ref(db, 'users');

  const unsubscribe = onValue(usersRef, (snapshot) => {
    const data = snapshot.val();
    if (!data) {
      onMapUpdate({});
      return;
    }
    const map: Record<string, UserProfile> = {};
    Object.keys(data).forEach((uid) => {
      const item = data[uid];
      map[uid] = {
        uid,
        displayName: item.displayName || item.email?.split('@')[0] || 'Người dùng',
        email: item.email || '',
        avatar: item.avatar || '',
        online: Boolean(item.online),
        lastSeen: item.lastSeen ? Number(item.lastSeen) : undefined,
      };
    });
    onMapUpdate(map);
  });

  return () => {
    off(usersRef);
    unsubscribe();
  };
};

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
    unsubscribe();
  };
};
