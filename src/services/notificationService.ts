import { AppState, Platform } from 'react-native';
import {
  ref,
  push,
  set,
  update,
  onValue,
  off,
  get,
} from 'firebase/database';
import notifee, { AndroidImportance } from '@notifee/react-native';
import { getDbInstance } from './firebase';
import {
  NotificationItem,
  NotificationType,
} from '../labs/Lab6_ChatGroup/types';

// LÆ°u convId Ä‘ang má»Ÿ Ä‘á»ƒ khÃ´ng táº¡o/báº¯n thÃ´ng bÃ¡o thá»«a khi user Ä‘ang á»Ÿ trong cuá»™c trÃ² chuyá»‡n Ä‘Ã³
let activeConversationId: string | null = null;

export const setActiveConversationId = (convId: string | null): void => {
  activeConversationId = convId;
};

export const getActiveConversationId = (): string | null => {
  return activeConversationId;
};

/**
 * Táº¡o kÃªnh thÃ´ng bÃ¡o Android & xin quyá»n thÃ´ng bÃ¡o cho @notifee/react-native
 */
let channelReady = false;
export const ensureNotificationChannel = async (): Promise<string> => {
  try {
    await notifee.requestPermission();
  } catch {
    // ignore on unsupported platforms
  }
  const channelId = 'chat_messages';
  if (Platform.OS === 'android' && !channelReady) {
    await notifee.createChannel({
      id: channelId,
      name: 'Tin nháº¯n & ThÃ´ng bÃ¡o',
      importance: AndroidImportance.HIGH,
      sound: 'default',
    });
    channelReady = true;
  }
  return channelId;
};

/**
 * Hiá»‡n thÃ´ng bÃ¡o cá»¥c bá»™ báº±ng @notifee/react-native khi app cháº¡y ná»n
 */
export const showLocalNotification = async (
  title: string,
  body: string,
  convId?: string
): Promise<void> => {
  try {
    const channelId = await ensureNotificationChannel();
    await notifee.displayNotification({
      title,
      body,
      data: convId ? { convId } : undefined,
      android: {
        channelId,
        pressAction: { id: 'default' },
        importance: AndroidImportance.HIGH,
      },
    });
  } catch {
    // Ignore local notification error on emulator without Play Services
  }
};

/**
 * Ghi 1 thÃ´ng bÃ¡o vÃ o notifications/{targetUid}/{id}
 */
export const pushNotification = async (
  targetUid: string,
  payload: {
    type: NotificationType;
    convId: string;
    fromUid: string;
    fromName?: string;
    text: string;
  }
): Promise<void> => {
  if (!targetUid || targetUid === payload.fromUid) return;
  const db = getDbInstance();
  const notifRef = push(ref(db, `notifications/${targetUid}`));
  await set(notifRef, {
    type: payload.type,
    convId: payload.convId,
    fromUid: payload.fromUid,
    fromName: payload.fromName || '',
    text: payload.text,
    createdAt: Date.now(),
    read: false,
  });
};

/**
 * Táº¡o Ä‘Æ°á»ng dáº«n & dá»¯ liá»‡u thÃ´ng bÃ¡o Ä‘á»ƒ gá»™p vÃ o multi-path update
 */
export const buildNotificationEntry = (
  targetUid: string,
  payload: {
    type: NotificationType;
    convId: string;
    fromUid: string;
    fromName?: string;
    text: string;
    createdAt: number;
  }
): { path: string; value: Omit<NotificationItem, 'id'> } => {
  const db = getDbInstance();
  const key = push(ref(db, `notifications/${targetUid}`)).key || `${payload.createdAt}`;
  return {
    path: `notifications/${targetUid}/${key}`,
    value: {
      type: payload.type,
      convId: payload.convId,
      fromUid: payload.fromUid,
      fromName: payload.fromName || '',
      text: payload.text,
      createdAt: payload.createdAt,
      read: false,
    },
  };
};

/**
 * Láº¯ng nghe danh sÃ¡ch thÃ´ng bÃ¡o tháº­t cá»§a user theo thá»i gian thá»±c
 * Tá»± Ä‘á»™ng kÃ­ch hoáº¡t thÃ´ng bÃ¡o cá»¥c bá»™ @notifee khi cÃ³ thÃ´ng bÃ¡o má»›i lÃºc app cháº¡y ná»n
 */
export const listenNotifications = (
  uid: string,
  onUpdate: (items: NotificationItem[], unreadCount: number) => void
): (() => void) => {
  const db = getDbInstance();
  const notifRef = ref(db, `notifications/${uid}`);
  let isInitialLoad = true;
  const seenIds = new Set<string>();

  const unsubscribe = onValue(notifRef, (snapshot) => {
    const raw = snapshot.val();
    if (!raw) {
      isInitialLoad = false;
      onUpdate([], 0);
      return;
    }

    const list: NotificationItem[] = Object.keys(raw).map((id) => ({
      id,
      type: raw[id].type || 'message',
      convId: raw[id].convId || '',
      fromUid: raw[id].fromUid || '',
      fromName: raw[id].fromName || '',
      text: raw[id].text || '',
      createdAt: Number(raw[id].createdAt || 0),
      read: Boolean(raw[id].read),
    }));

    list.sort((a, b) => b.createdAt - a.createdAt);

    if (isInitialLoad) {
      list.forEach((item) => seenIds.add(item.id));
      isInitialLoad = false;
    } else {
      for (const item of list) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          const isBackground = AppState.currentState !== 'active';
          const isOtherConv = item.convId !== activeConversationId;
          if (!item.read && (isBackground || isOtherConv)) {
            if (isBackground) {
              const title =
                item.type === 'group_add'
                  ? 'NhÃ³m má»›i'
                  : item.type === 'reaction'
                    ? 'Cáº£m xÃºc má»›i'
                    : item.fromName || 'Tin nháº¯n má»›i';
              showLocalNotification(title, item.text, item.convId);
            }
          }
        }
      }
    }

    const unreadCount = list.filter((i) => !i.read).length;
    onUpdate(list, unreadCount);
  });

  return () => {
    off(notifRef);
    unsubscribe();
  };
};

/**
 * ÄÃ¡nh dáº¥u 1 thÃ´ng bÃ¡o Ä‘Ã£ Ä‘á»c
 */
export const markNotificationRead = async (
  uid: string,
  notifId: string
): Promise<void> => {
  const db = getDbInstance();
  await update(ref(db, `notifications/${uid}/${notifId}`), { read: true });
};

/**
 * ÄÃ¡nh dáº¥u táº¥t cáº£ thÃ´ng bÃ¡o chÆ°a Ä‘á»c thÃ nh Ä‘Ã£ Ä‘á»c (multi-path update)
 */
export const markAllNotificationsRead = async (uid: string): Promise<void> => {
  const db = getDbInstance();
  const snap = await get(ref(db, `notifications/${uid}`));
  if (!snap.exists()) return;

  const raw = snap.val();
  const updates: Record<string, any> = {};
  Object.keys(raw).forEach((id) => {
    if (!raw[id]?.read) {
      updates[`notifications/${uid}/${id}/read`] = true;
    }
  });

  if (Object.keys(updates).length > 0) {
    await update(ref(db), updates);
  }
};
