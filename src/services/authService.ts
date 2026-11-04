import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { ref, set, serverTimestamp, update } from 'firebase/database';
import { getAuthInstance, getDbInstance } from './firebase';
import { UserProfile } from '../labs/Lab5_ChatRealtime/types';

export const formatAuthError = (error: any): string => {
  const code = error?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Địa chỉ email không hợp lệ.';
    case 'auth/user-disabled':
      return 'Tài khoản này đã bị tạm khóa.';
    case 'auth/user-not-found':
      return 'Tài khoản không tồn tại.';
    case 'auth/wrong-password':
      return 'Mật khẩu không chính xác.';
    case 'auth/invalid-credential':
      return 'Email hoặc mật khẩu không chính xác.';
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký cho tài khoản khác.';
    case 'auth/weak-password':
      return 'Mật khẩu quá ngắn (phải có ít nhất 6 ký tự).';
    case 'auth/network-request-failed':
      return 'Lỗi kết nối mạng. Vui lòng kiểm tra lại đường truyền internet.';
    case 'auth/too-many-requests':
      return 'Quá nhiều lần thử thất bại. Vui lòng thử lại sau ít phút.';
    default:
      return error?.message || 'Đã có lỗi xảy ra. Vui lòng thử lại!';
  }
};

export const registerUser = async (
  fullName: string,
  email: string,
  password: string
): Promise<UserProfile> => {
  const auth = getAuthInstance();
  const db = getDbInstance();

  const userCredential = await createUserWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );
  const user = userCredential.user;

  await updateProfile(user, {
    displayName: fullName.trim(),
  });

  const profile: UserProfile = {
    uid: user.uid,
    displayName: fullName.trim(),
    email: user.email || email.trim(),
    online: true,
    lastSeen: Date.now(),
  };

  const userRef = ref(db, `users/${user.uid}`);
  await set(userRef, {
    uid: profile.uid,
    displayName: profile.displayName,
    email: profile.email,
    online: true,
    lastSeen: serverTimestamp(),
  });

  return profile;
};

export const loginUser = async (
  email: string,
  password: string
): Promise<User> => {
  const auth = getAuthInstance();
  const db = getDbInstance();

  const userCredential = await signInWithEmailAndPassword(
    auth,
    email.trim(),
    password
  );
  const user = userCredential.user;

  try {
    const userStatusRef = ref(db, `users/${user.uid}`);
    await update(userStatusRef, {
      online: true,
      lastSeen: serverTimestamp(),
    });
  } catch (e) {
    console.warn('Không thể cập nhật trạng thái online khi đăng nhập:', e);
  }

  return user;
};

export const logoutUser = async (currentUid?: string): Promise<void> => {
  const auth = getAuthInstance();
  const db = getDbInstance();
  const uid = currentUid || auth.currentUser?.uid;

  if (uid) {
    try {
      const userStatusRef = ref(db, `users/${uid}`);
      await update(userStatusRef, {
        online: false,
        lastSeen: serverTimestamp(),
      });
    } catch (e) {
      console.warn('Không thể cập nhật offline khi đăng xuất:', e);
    }
  }

  await signOut(auth);
};

export const getCurrentFirebaseUser = (): User | null => {
  const auth = getAuthInstance();
  return auth.currentUser;
};

export const subscribeAuthState = (
  callback: (user: User | null) => void
): (() => void) => {
  const auth = getAuthInstance();
  return onAuthStateChanged(auth, callback);
};

