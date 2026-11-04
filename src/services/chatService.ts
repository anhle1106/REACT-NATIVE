import {
  ref,
  push,
  set,
  get,
  update,
  onValue,
  off,
} from 'firebase/database';
import { getDbInstance } from './firebase';
import {
  ChatMessage,
  Conversation,
  LocationData,
  MessageType,
  UserProfile,
} from '../labs/Lab5_ChatRealtime/types';

/**
 * Sinh ID cuộc trò chuyện 1-1 duy nhất từ UID 2 người (đảm bảo cả 2 cùng chung 1 phòng)
 */
export const getChatId = (uid1: string, uid2: string): string => {
  return [uid1, uid2].sort().join('_');
};

/**
 * Gửi tin nhắn văn bản
 */
export const sendMessage = async (
  sender: UserProfile,
  receiver: UserProfile,
  text: string
): Promise<void> => {
  const trimmed = text.trim();
  if (!trimmed) return;

  const chatId = getChatId(sender.uid, receiver.uid);
  const db = getDbInstance();
  const messagesRef = ref(db, `messages/${chatId}`);
  const newMsgRef = push(messagesRef);

  const now = Date.now();
  const messageData: ChatMessage = {
    id: newMsgRef.key || `${now}`,
    senderId: sender.uid,
    receiverId: receiver.uid,
    text: trimmed,
    type: 'text',
    timestamp: now,
    read: false,
  };

  await set(newMsgRef, messageData);
  await updateInboxAfterMessage(sender, receiver, chatId, trimmed, 'text', now);
};

/**
 * Gửi tin nhắn vị trí GPS
 */
export const sendLocationMessage = async (
  sender: UserProfile,
  receiver: UserProfile,
  location: LocationData
): Promise<void> => {
  const chatId = getChatId(sender.uid, receiver.uid);
  const db = getDbInstance();
  const messagesRef = ref(db, `messages/${chatId}`);
  const newMsgRef = push(messagesRef);

  const now = Date.now();
  const messageData: ChatMessage = {
    id: newMsgRef.key || `${now}`,
    senderId: sender.uid,
    receiverId: receiver.uid,
    type: 'location',
    location,
    text: '📍 Đã chia sẻ vị trí',
    timestamp: now,
    read: false,
  };

  await set(newMsgRef, messageData);
  await updateInboxAfterMessage(
    sender,
    receiver,
    chatId,
    '📍 Đã chia sẻ vị trí',
    'location',
    now
  );
};

/**
 * Cập nhật danh sách Inbox (Conversations) cho cả người gửi và người nhận:
 * - Người gửi: unreadCount = 0
 * - Người nhận: unreadCount tăng thêm 1
 * - Cập nhật lastMessage và timestamp mới nhất
 */
const updateInboxAfterMessage = async (
  sender: UserProfile,
  receiver: UserProfile,
  chatId: string,
  lastMessage: string,
  lastMessageType: MessageType,
  timestamp: number
): Promise<void> => {
  const db = getDbInstance();

  // 1. Cập nhật cho Người Gửi
  const senderConvRef = ref(db, `conversations/${sender.uid}/${receiver.uid}`);
  await set(senderConvRef, {
    chatId,
    otherUser: {
      uid: receiver.uid,
      displayName: receiver.displayName,
      email: receiver.email,
      avatar: receiver.avatar || '',
      online: Boolean(receiver.online),
    },
    lastMessage,
    lastMessageType,
    timestamp,
    unreadCount: 0,
  });

  // 2. Cập nhật cho Người Nhận (tăng unreadCount)
  const receiverConvRef = ref(db, `conversations/${receiver.uid}/${sender.uid}`);
  const currentSnap = await get(receiverConvRef);
  const currentUnread = currentSnap.exists()
    ? Number(currentSnap.val().unreadCount || 0)
    : 0;

  await set(receiverConvRef, {
    chatId,
    otherUser: {
      uid: sender.uid,
      displayName: sender.displayName,
      email: sender.email,
      avatar: sender.avatar || '',
      online: Boolean(sender.online),
    },
    lastMessage,
    lastMessageType,
    timestamp,
    unreadCount: currentUnread + 1,
  });
};

/**
 * Lắng nghe tin nhắn theo thời gian thực của 1 cuộc trò chuyện
 * Hủy lắng nghe trong cleanup của useEffect để tin nhắn không bị hiện lặp
 */
export const listenMessages = (
  chatId: string,
  onMessagesUpdate: (messages: ChatMessage[]) => void
): (() => void) => {
  const db = getDbInstance();
  const messagesRef = ref(db, `messages/${chatId}`);

  const unsubscribe = onValue(messagesRef, (snapshot) => {
    const data = snapshot.val();
    if (!data) {
      onMessagesUpdate([]);
      return;
    }

    const messageList: ChatMessage[] = Object.keys(data).map((key) => {
      const item = data[key];
      return {
        id: item.id || key,
        senderId: item.senderId,
        receiverId: item.receiverId,
        text: item.text,
        type: item.type || 'text',
        location: item.location,
        timestamp: Number(item.timestamp || 0),
        read: Boolean(item.read),
      };
    });

    // Sắp xếp thời gian tăng dần (cũ -> mới) để FlatList hiển thị theo thứ tự tự nhiên
    messageList.sort((a, b) => a.timestamp - b.timestamp);
    onMessagesUpdate(messageList);
  });

  return () => {
    off(messagesRef);
  };
};

/**
 * Lắng nghe danh sách cuộc trò chuyện ở màn hình Home
 * - Sắp xếp cuộc trò chuyện mới nhất lên đầu
 * - Tự động cập nhật số tin chưa đọc (unreadCount)
 * - Hủy lắng nghe trong cleanup của useEffect
 */
export const listenConversations = (
  currentUid: string,
  onConversationsUpdate: (conversations: Conversation[]) => void
): (() => void) => {
  const db = getDbInstance();
  const convRef = ref(db, `conversations/${currentUid}`);

  const unsubscribe = onValue(convRef, (snapshot) => {
    const data = snapshot.val();
    if (!data) {
      onConversationsUpdate([]);
      return;
    }

    const list: Conversation[] = Object.keys(data).map((otherUid) => {
      const item = data[otherUid];
      return {
        chatId: item.chatId,
        otherUser: item.otherUser || {
          uid: otherUid,
          displayName: 'Người dùng',
          email: '',
          online: false,
        },
        lastMessage: item.lastMessage || '',
        lastMessageType: item.lastMessageType || 'text',
        timestamp: Number(item.timestamp || 0),
        unreadCount: Number(item.unreadCount || 0),
      };
    });

    // Cuộc trò chuyện mới nhất nằm trên cùng
    list.sort((a, b) => b.timestamp - a.timestamp);
    onConversationsUpdate(list);
  });

  return () => {
    off(convRef);
  };
};

/**
 * Đặt số tin chưa đọc về 0 khi mở cuộc trò chuyện
 */
export const markConversationAsRead = async (
  currentUid: string,
  otherUid: string
): Promise<void> => {
  const db = getDbInstance();
  const convRef = ref(db, `conversations/${currentUid}/${otherUid}`);
  try {
    const snap = await get(convRef);
    if (snap.exists()) {
      await update(convRef, { unreadCount: 0 });
    }
  } catch (e) {
    console.warn('Lỗi markConversationAsRead:', e);
  }
};

