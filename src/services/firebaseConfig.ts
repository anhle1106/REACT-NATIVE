import AsyncStorage from '@react-native-async-storage/async-storage';

export interface FirebaseConfigType {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

/**
 * CẤU HÌNH FIREBASE CHO BÀI THỰC HÀNH 5
 * Bạn có thể thay thế bằng thông số Firebase Project của bạn tại Firebase Console:
 * Project Settings -> General -> Your apps -> Web app -> SDK setup and configuration.
 *
 * Lưu ý bật:
 * 1. Authentication: Sign-in method -> Bật "Email/Password".
 * 2. Realtime Database: Create Database -> Chọn vị trí (ví dụ: us-central1 hoặc asia-southeast1).
 *    -> Tab Rules: Đổi luật theo file firebase-database-rules.json.
 */
export const DEFAULT_FIREBASE_CONFIG: FirebaseConfigType = {
  apiKey: "AIzaSyDummyKey_ReplaceWithYourFirebaseApiKey",
  authDomain: "lab5-chat-realtime.firebaseapp.com",
  databaseURL: "https://lab5-chat-realtime-default-rtdb.firebaseio.com",
  projectId: "lab5-chat-realtime",
  storageBucket: "lab5-chat-realtime.appspot.com",
  messagingSenderId: "123456789012",
  appId: "1:123456789012:web:abcdef1234567890",
};

const STORAGE_KEY_FIREBASE_CONFIG = '@lab5_firebase_custom_config';

export const getSavedFirebaseConfig = async (): Promise<FirebaseConfigType> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_FIREBASE_CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.apiKey && parsed.databaseURL && parsed.projectId) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Lỗi đọc cấu hình Firebase đã lưu:', e);
  }
  return DEFAULT_FIREBASE_CONFIG;
};

export const saveFirebaseConfig = async (config: FirebaseConfigType): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEY_FIREBASE_CONFIG, JSON.stringify(config));
};

export const isDemoConfig = (config: FirebaseConfigType): boolean => {
  return config.apiKey.includes('DummyKey') || config.projectId === 'lab5-chat-realtime';
};

