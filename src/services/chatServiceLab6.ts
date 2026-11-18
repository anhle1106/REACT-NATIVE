import {
  ref,
  push,
  set,
  get,
  update,
  remove,
  onValue,
  off,
  query,
  orderByKey,
  limitToLast,
  endBefore,
  increment,
  onDisconnect,
} from 'firebase/database';
import { getDbInstance } from './firebase';
import {
  ChatMessage,
  ConversationMeta,
  LocationData,
  MessageType,
  ReplyPreview,
  UserChatItem,
  UserProfile,
} from '../labs/Lab6_ChatGroup/types';
import { buildNotificationEntry } from './notificationService';

export const getDirectConvId = (uid1: string, uid2: string): string => {
  return [uid1, uid2].sort().join('_');
};

// Backwards-compatible alias
export const getChatId = getDirectConvId;

const parseMessageNode = (id: string, raw: any): ChatMessage => {
  const lat = raw.lat !== undefined ? Number(raw.lat) : raw.location?.latitude;
  const lng = raw.lng !== undefined ? Number(raw.lng) : raw.location?.longitude;
  return {
    id,
    senderId: raw.senderId || '',
    type: (raw.type as MessageType) || 'text',
    text: raw.text || '',
    imageUrl: raw.imageUrl || undefined,
    lat,
    lng,
    location:
      lat !== undefined && lng !== undefined
        ? {
            latitude: lat,
            longitude: lng,
            addressName: raw.location?.addressName,
          }
        : undefined,
    createdAt: Number(raw.createdAt || raw.timestamp || 0),
    recalled: Boolean(raw.recalled),
    reactions: raw.reactions || undefined,
    replyTo: raw.replyTo || undefined,
  };
};

const getLastMessagePreview = (type: MessageType, text?: string): string => {
  if (type === 'image') return '📷 Hình ảnh';
  if (type === 'location') return '📍 Vị trí';
  return text || '';
};

/**
 * Đảm bảo node conversations/{convId} tồn tại cho cuộc trò chuyện 1-1
 */
export const ensureDirectConversation = async (
  currentUid: string,
  otherUid: string
): Promise<string> => {
  const convId = getDirectConvId(currentUid, otherUid);
  const db = getDbInstance();
  const convRef = ref(db, `conversations/${convId}`);
  const snap = await get(convRef);
  if (!snap.exists()) {
    await set(convRef, {
      type: 'direct',
      name: '',
      members: {
        [currentUid]: true,
        [otherUid]: true,
      },
      createdBy: currentUid,
      createdAt: Date.now(),
    });
  }
  return convId;
};

/**
 * Gửi tin nhắn (text / image / location) bằng ĐÚNG MỘT lệnh multi-path update()
 * - Ghi messages/{convId}/{msgId}
 * - Cập nhật userChats/{uid}/{convId} (unread dùng increment(1) cho người khác, 0 cho người gửi)
 * - Cập nhật readStatus/{convId}/{senderId} & tắt typing/{convId}/{senderId}
 * - Ghi notifications/{uid} cho thành viên không đang ở trong cuộc trò chuyện đó
 */
export const sendChatMessage = async (params: {
  convId: string;
  sender: UserProfile;
  memberUids: string[];
  convType: 'direct' | 'group';
  convName?: string;
  type: 'text' | 'image' | 'location';
  text?: string;
  imageUrl?: string;
  location?: LocationData;
  replyTo?: ReplyPreview;
}): Promise<string> => {
  const {
    convId,
    sender,
    memberUids,
    convType,
    convName,
    type,
    text,
    imageUrl,
    location,
    replyTo,
  } = params;

  const trimmedText = (text || '').trim();
  if (type === 'text' && !trimmedText) return '';

  const db = getDbInstance();
  const msgKey = push(ref(db, `messages/${convId}`)).key;
  if (!msgKey) throw new Error('Không thể tạo mã tin nhắn.');

  const now = Date.now();
  const lastPreview = getLastMessagePreview(type, trimmedText);

  const messagePayload: Record<string, any> = {
    senderId: sender.uid,
    type,
    text: type === 'text' ? trimmedText : lastPreview,
    createdAt: now,
    recalled: false,
  };

  if (type === 'image' && imageUrl) {
    messagePayload.imageUrl = imageUrl;
  }
  if (type === 'location' && location) {
    messagePayload.lat = location.latitude;
    messagePayload.lng = location.longitude;
    messagePayload.location = location;
  }
  if (replyTo) {
    messagePayload.replyTo = replyTo;
  }

  const uniqueMembers = Array.from(new Set([...memberUids, sender.uid]));

  // Kiểm tra nhanh activeConv của các thành viên khác để không bắn thông báo nếu họ đang mở đúng phòng chat
  const activeConvMap: Record<string, string | null> = {};
  await Promise.all(
    uniqueMembers
      .filter((uid) => uid !== sender.uid)
      .map(async (uid) => {
        try {
          const snap = await get(ref(db, `users/${uid}/activeConv`));
          activeConvMap[uid] = snap.exists() ? snap.val() : null;
        } catch {
          activeConvMap[uid] = null;
        }
      })
  );

  // Đảm bảo conversations/{convId} có metadata nếu là chat 1-1 lần đầu
  const updates: Record<string, any> = {};
  if (convType === 'direct') {
    const convSnap = await get(ref(db, `conversations/${convId}`));
    if (!convSnap.exists()) {
      const membersObj: Record<string, boolean> = {};
      uniqueMembers.forEach((uid) => {
        membersObj[uid] = true;
      });
      updates[`conversations/${convId}`] = {
        type: 'direct',
        name: '',
        members: membersObj,
        createdBy: sender.uid,
        createdAt: now,
      };
    }
  }

  // 1. Ghi tin nhắn mới
  updates[`messages/${convId}/${msgKey}`] = messagePayload;

  // 2. Xóa trạng thái đang gõ & cập nhật thời điểm đọc của người gửi
  updates[`typing/${convId}/${sender.uid}`] = null;
  updates[`readStatus/${convId}/${sender.uid}`] = now;

  // 3. Cập nhật userChats cho tất cả thành viên (tăng unread bằng increment(1))
  uniqueMembers.forEach((uid) => {
    updates[`userChats/${uid}/${convId}/lastMessage`] = lastPreview;
    updates[`userChats/${uid}/${convId}/lastMessageId`] = msgKey;
    updates[`userChats/${uid}/${convId}/lastSenderId`] = sender.uid;
    updates[`userChats/${uid}/${convId}/updatedAt`] = now;

    if (uid === sender.uid) {
      updates[`userChats/${uid}/${convId}/unread`] = 0;
    } else {
      updates[`userChats/${uid}/${convId}/unread`] = increment(1);

      // 4. Ghi thông báo nếu người nhận không đang ở trong cuộc trò chuyện này
      if (activeConvMap[uid] !== convId) {
        const prefix =
          convType === 'group' && convName
            ? `[${convName}] ${sender.displayName}`
            : sender.displayName;
        const notif = buildNotificationEntry(uid, {
          type: 'message',
          convId,
          fromUid: sender.uid,
          fromName: sender.displayName,
          text: `${prefix}: ${lastPreview}`,
          createdAt: now,
        });
        updates[notif.path] = notif.value;
      }
    }
  });

  // Ghi nguyên tử bằng 1 lệnh update() nhiều đường dẫn
  await update(ref(db), updates);
  return msgKey;
};

/**
 * Lắng nghe 20 tin nhắn mới nhất của cuộc trò chuyện (limitToLast(20))
 */
export const listenLatestMessages = (
  convId: string,
  pageSize: number,
  onMessagesUpdate: (messages: ChatMessage[]) => void
): (() => void) => {
  const db = getDbInstance();
  const msgQuery = query(
    ref(db, `messages/${convId}`),
    orderByKey(),
    limitToLast(pageSize)
  );

  const unsubscribe = onValue(msgQuery, (snapshot) => {
    const raw = snapshot.val();
    if (!raw) {
      onMessagesUpdate([]);
      return;
    }
    const list: ChatMessage[] = Object.keys(raw)
      .sort()
      .map((id) => parseMessageNode(id, raw[id]));
    onMessagesUpdate(list);
  });

  return () => {
    off(msgQuery);
    unsubscribe();
  };
};

/**
 * Tải thêm 20 tin nhắn cũ hơn trước oldestMsgId (phân trang)
 */
export const loadOlderMessages = async (
  convId: string,
  oldestMsgId: string,
  pageSize = 20
): Promise<ChatMessage[]> => {
  if (!oldestMsgId) return [];
  const db = getDbInstance();
  const olderQuery = query(
    ref(db, `messages/${convId}`),
    orderByKey(),
    endBefore(oldestMsgId),
    limitToLast(pageSize)
  );
  const snap = await get(olderQuery);
  if (!snap.exists()) return [];
  const raw = snap.val();
  return Object.keys(raw)
    .sort()
    .map((id) => parseMessageNode(id, raw[id]));
};

/**
 * Thu hồi tin nhắn: KHÔNG xóa node mà đặt recalled: true
 * Nếu là tin cuối của cuộc trò chuyện thì cập nhật luôn lastMessage ở userChats của mọi thành viên
 */
export const recallMessage = async (
  convId: string,
  msgId: string,
  memberUids: string[]
): Promise<void> => {
  const db = getDbInstance();
  const updates: Record<string, any> = {
    [`messages/${convId}/${msgId}/recalled`]: true,
  };

  // Kiểm tra xem tin bị thu hồi có phải tin cuối cùng của cuộc trò chuyện không
  await Promise.all(
    memberUids.map(async (uid) => {
      try {
        const snap = await get(ref(db, `userChats/${uid}/${convId}/lastMessageId`));
        if (snap.exists() && snap.val() === msgId) {
          updates[`userChats/${uid}/${convId}/lastMessage`] =
            'Tin nhắn đã được thu hồi';
        }
      } catch {
        // ignore
      }
    })
  );

  await update(ref(db), updates);
};

/**
 * Thả hoặc bỏ cảm xúc (👍 ❤️ 😂 😮 😢) lên 1 tin nhắn
 * Chỉ ghi vào reactions/{actor.uid} của chính mình; nếu thả vào tin của người khác thì gửi thông báo
 */
export const toggleMessageReaction = async (
  convId: string,
  msgId: string,
  emoji: string,
  currentReaction: string | undefined,
  actor: UserProfile,
  messageSenderId: string
): Promise<void> => {
  const db = getDbInstance();
  const nextEmoji = currentReaction === emoji ? null : emoji;

  const updates: Record<string, any> = {
    [`messages/${convId}/${msgId}/reactions/${actor.uid}`]: nextEmoji,
  };

  if (nextEmoji && messageSenderId && messageSenderId !== actor.uid) {
    const notif = buildNotificationEntry(messageSenderId, {
      type: 'reaction',
      convId,
      fromUid: actor.uid,
      fromName: actor.displayName,
      text: `${actor.displayName} đã thả ${nextEmoji} vào tin nhắn của bạn`,
      createdAt: Date.now(),
    });
    updates[notif.path] = notif.value;
  }

  await update(ref(db), updates);
};

/**
 * Cập nhật trạng thái "đang soạn tin..." với onDisconnect().remove()
 */
export const setTypingStatus = async (
  convId: string,
  uid: string,
  isTyping: boolean
): Promise<void> => {
  const db = getDbInstance();
  const typingRef = ref(db, `typing/${convId}/${uid}`);
  if (isTyping) {
    await onDisconnect(typingRef).remove();
    await set(typingRef, true);
  } else {
    await remove(typingRef);
  }
};

/**
 * Lắng nghe danh sách UID đang gõ trong 1 cuộc trò chuyện (loại trừ bản thân)
 */
export const listenTypingUsers = (
  convId: string,
  currentUid: string,
  onTypingUpdate: (typingUids: string[]) => void
): (() => void) => {
  const db = getDbInstance();
  const typingRef = ref(db, `typing/${convId}`);

  const unsubscribe = onValue(typingRef, (snap) => {
    const raw = snap.val();
    if (!raw) {
      onTypingUpdate([]);
      return;
    }
    const uids = Object.keys(raw).filter(
      (uid) => uid !== currentUid && raw[uid] === true
    );
    onTypingUpdate(uids);
  });

  return () => {
    off(typingRef);
    unsubscribe();
  };
};

/**
 * Đánh dấu đã đọc cuộc trò chuyện: cập nhật readStatus/{convId}/{uid} và reset unread = 0
 */
export const markConversationAsRead = async (
  convId: string,
  uid: string
): Promise<void> => {
  const db = getDbInstance();
  const now = Date.now();
  const updates: Record<string, any> = {
    [`readStatus/${convId}/${uid}`]: now,
  };
  // Chỉ reset unread nếu userChats/{uid}/{convId} đã tồn tại
  const chatSnap = await get(ref(db, `userChats/${uid}/${convId}`));
  if (chatSnap.exists()) {
    updates[`userChats/${uid}/${convId}/unread`] = 0;
  }
  await update(ref(db), updates);
};

/**
 * Lắng nghe thời điểm đọc cuối readStatus/{convId} của mọi thành viên
 */
export const listenReadStatus = (
  convId: string,
  onReadUpdate: (readMap: Record<string, number>) => void
): (() => void) => {
  const db = getDbInstance();
  const readRef = ref(db, `readStatus/${convId}`);

  const unsubscribe = onValue(readRef, (snap) => {
    const raw = snap.val();
    if (!raw) {
      onReadUpdate({});
      return;
    }
    const map: Record<string, number> = {};
    Object.keys(raw).forEach((uid) => {
      map[uid] = Number(raw[uid] || 0);
    });
    onReadUpdate(map);
  });

  return () => {
    off(readRef);
    unsubscribe();
  };
};

/**
 * Lắng nghe danh sách tất cả cuộc trò chuyện (1-1 & nhóm) của user từ userChats/{uid}
 * Tự động kết hợp thông tin conversations/{convId} và users/{uid} (cập nhật live tên/avatar/online)
 */
export const listenUserChats = (
  currentUid: string,
  onChatsUpdate: (items: UserChatItem[]) => void
): (() => void) => {
  const db = getDbInstance();
  const userChatsRef = ref(db, `userChats/${currentUid}`);
  const usersRef = ref(db, 'users');
  const convsRef = ref(db, 'conversations');

  let rawUserChats: Record<string, any> = {};
  let rawUsers: Record<string, any> = {};
  let rawConvs: Record<string, any> = {};

  const emitCombined = () => {
    const convIds = Object.keys(rawUserChats);
    if (convIds.length === 0) {
      onChatsUpdate([]);
      return;
    }

    const list: UserChatItem[] = convIds.map((convId) => {
      const chatEntry = rawUserChats[convId] || {};
      const convMeta: Partial<ConversationMeta> = rawConvs[convId] || {};
      const type = convMeta.type || 'direct';
      const members: Record<string, boolean> = convMeta.members || {};

      let name = convMeta.name || 'Nhóm chat';
      let avatar = '';
      let otherUser: UserProfile | undefined;

      if (type === 'direct') {
        const otherUid =
          Object.keys(members).find((u) => u !== currentUid) ||
          convId.split('_').find((u) => u !== currentUid) ||
          '';
        const uData = rawUsers[otherUid];
        if (uData) {
          otherUser = {
            uid: otherUid,
            displayName:
              uData.displayName || uData.email?.split('@')[0] || 'Người dùng',
            email: uData.email || '',
            avatar: uData.avatar || '',
            online: Boolean(uData.online),
            lastSeen: uData.lastSeen ? Number(uData.lastSeen) : undefined,
          };
          name = otherUser.displayName;
          avatar = otherUser.avatar || '';
        } else {
          name = 'Người dùng';
        }
      }

      return {
        convId,
        type,
        name,
        avatar,
        otherUser,
        members,
        lastMessage: chatEntry.lastMessage || '',
        lastMessageId: chatEntry.lastMessageId,
        lastSenderId: chatEntry.lastSenderId || '',
        updatedAt: Number(chatEntry.updatedAt || 0),
        unread: Number(chatEntry.unread || 0),
      };
    });

    list.sort((a, b) => b.updatedAt - a.updatedAt);
    onChatsUpdate(list);
  };

  const unsubChats = onValue(userChatsRef, (snap) => {
    rawUserChats = snap.val() || {};
    emitCombined();
  });

  const unsubUsers = onValue(usersRef, (snap) => {
    rawUsers = snap.val() || {};
    emitCombined();
  });

  const unsubConvs = onValue(convsRef, (snap) => {
    rawConvs = snap.val() || {};
    emitCombined();
  });

  return () => {
    off(userChatsRef);
    off(usersRef);
    off(convsRef);
    unsubChats();
    unsubUsers();
    unsubConvs();
  };
};
