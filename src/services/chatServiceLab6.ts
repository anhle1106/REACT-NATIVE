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
  if (type === 'image') return 'ðŸ“· HÃ¬nh áº£nh';
  if (type === 'location') return 'ðŸ“ Vá»‹ trÃ­';
  return text || '';
};

/**
 * Äáº£m báº£o node conversations/{convId} tá»“n táº¡i cho cuá»™c trÃ² chuyá»‡n 1-1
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
 * Gá»­i tin nháº¯n (text / image / location) báº±ng ÄÃšNG Má»˜T lá»‡nh multi-path update()
 * - Ghi messages/{convId}/{msgId}
 * - Cáº­p nháº­t userChats/{uid}/{convId} (unread dÃ¹ng increment(1) cho ngÆ°á»i khÃ¡c, 0 cho ngÆ°á»i gá»­i)
 * - Cáº­p nháº­t readStatus/{convId}/{senderId} & táº¯t typing/{convId}/{senderId}
 * - Ghi notifications/{uid} cho thÃ nh viÃªn khÃ´ng Ä‘ang á»Ÿ trong cuá»™c trÃ² chuyá»‡n Ä‘Ã³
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
  if (!msgKey) throw new Error('KhÃ´ng thá»ƒ táº¡o mÃ£ tin nháº¯n.');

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

  // Kiá»ƒm tra nhanh activeConv cá»§a cÃ¡c thÃ nh viÃªn khÃ¡c Ä‘á»ƒ khÃ´ng báº¯n thÃ´ng bÃ¡o náº¿u há» Ä‘ang má»Ÿ Ä‘Ãºng phÃ²ng chat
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

  // Äáº£m báº£o conversations/{convId} cÃ³ metadata náº¿u lÃ  chat 1-1 láº§n Ä‘áº§u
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

  // 1. Ghi tin nháº¯n má»›i
  updates[`messages/${convId}/${msgKey}`] = messagePayload;

  // 2. XÃ³a tráº¡ng thÃ¡i Ä‘ang gÃµ & cáº­p nháº­t thá»i Ä‘iá»ƒm Ä‘á»c cá»§a ngÆ°á»i gá»­i
  updates[`typing/${convId}/${sender.uid}`] = null;
  updates[`readStatus/${convId}/${sender.uid}`] = now;

  // 3. Cáº­p nháº­t userChats cho táº¥t cáº£ thÃ nh viÃªn (tÄƒng unread báº±ng increment(1))
  uniqueMembers.forEach((uid) => {
    updates[`userChats/${uid}/${convId}/lastMessage`] = lastPreview;
    updates[`userChats/${uid}/${convId}/lastMessageId`] = msgKey;
    updates[`userChats/${uid}/${convId}/lastSenderId`] = sender.uid;
    updates[`userChats/${uid}/${convId}/updatedAt`] = now;

    if (uid === sender.uid) {
      updates[`userChats/${uid}/${convId}/unread`] = 0;
    } else {
      updates[`userChats/${uid}/${convId}/unread`] = increment(1);

      // 4. Ghi thÃ´ng bÃ¡o náº¿u ngÆ°á»i nháº­n khÃ´ng Ä‘ang á»Ÿ trong cuá»™c trÃ² chuyá»‡n nÃ y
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

  // Ghi nguyÃªn tá»­ báº±ng 1 lá»‡nh update() nhiá»u Ä‘Æ°á»ng dáº«n
  await update(ref(db), updates);
  return msgKey;
};

/**
 * Láº¯ng nghe 20 tin nháº¯n má»›i nháº¥t cá»§a cuá»™c trÃ² chuyá»‡n (limitToLast(20))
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
 * Táº£i thÃªm 20 tin nháº¯n cÅ© hÆ¡n trÆ°á»›c oldestMsgId (phÃ¢n trang)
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
 * Thu há»“i tin nháº¯n: KHÃ”NG xÃ³a node mÃ  Ä‘áº·t recalled: true
 * Náº¿u lÃ  tin cuá»‘i cá»§a cuá»™c trÃ² chuyá»‡n thÃ¬ cáº­p nháº­t luÃ´n lastMessage á»Ÿ userChats cá»§a má»i thÃ nh viÃªn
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

  // Kiá»ƒm tra xem tin bá»‹ thu há»“i cÃ³ pháº£i tin cuá»‘i cÃ¹ng cá»§a cuá»™c trÃ² chuyá»‡n khÃ´ng
  await Promise.all(
    memberUids.map(async (uid) => {
      try {
        const snap = await get(ref(db, `userChats/${uid}/${convId}/lastMessageId`));
        if (snap.exists() && snap.val() === msgId) {
          updates[`userChats/${uid}/${convId}/lastMessage`] =
            'Tin nháº¯n Ä‘Ã£ Ä‘Æ°á»£c thu há»“i';
        }
      } catch {
        // ignore
      }
    })
  );

  await update(ref(db), updates);
};

/**
 * Tháº£ hoáº·c bá» cáº£m xÃºc (ðŸ‘ â¤ï¸ ðŸ˜‚ ðŸ˜® ðŸ˜¢) lÃªn 1 tin nháº¯n
 * Chá»‰ ghi vÃ o reactions/{actor.uid} cá»§a chÃ­nh mÃ¬nh; náº¿u tháº£ vÃ o tin cá»§a ngÆ°á»i khÃ¡c thÃ¬ gá»­i thÃ´ng bÃ¡o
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
      text: `${actor.displayName} Ä‘Ã£ tháº£ ${nextEmoji} vÃ o tin nháº¯n cá»§a báº¡n`,
      createdAt: Date.now(),
    });
    updates[notif.path] = notif.value;
  }

  await update(ref(db), updates);
};

/**
 * Cáº­p nháº­t tráº¡ng thÃ¡i "Ä‘ang soáº¡n tin..." vá»›i onDisconnect().remove()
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
 * Láº¯ng nghe danh sÃ¡ch UID Ä‘ang gÃµ trong 1 cuá»™c trÃ² chuyá»‡n (loáº¡i trá»« báº£n thÃ¢n)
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
 * ÄÃ¡nh dáº¥u Ä‘Ã£ Ä‘á»c cuá»™c trÃ² chuyá»‡n: cáº­p nháº­t readStatus/{convId}/{uid} vÃ  reset unread = 0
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
  // Chá»‰ reset unread náº¿u userChats/{uid}/{convId} Ä‘Ã£ tá»“n táº¡i
  const chatSnap = await get(ref(db, `userChats/${uid}/${convId}`));
  if (chatSnap.exists()) {
    updates[`userChats/${uid}/${convId}/unread`] = 0;
  }
  await update(ref(db), updates);
};

/**
 * Láº¯ng nghe thá»i Ä‘iá»ƒm Ä‘á»c cuá»‘i readStatus/{convId} cá»§a má»i thÃ nh viÃªn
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
 * Láº¯ng nghe danh sÃ¡ch táº¥t cáº£ cuá»™c trÃ² chuyá»‡n (1-1 & nhÃ³m) cá»§a user tá»« userChats/{uid}
 * Tá»± Ä‘á»™ng káº¿t há»£p thÃ´ng tin conversations/{convId} vÃ  users/{uid} (cáº­p nháº­t live tÃªn/avatar/online)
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

      let name = convMeta.name || 'NhÃ³m chat';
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
              uData.displayName || uData.email?.split('@')[0] || 'NgÆ°á»i dÃ¹ng',
            email: uData.email || '',
            avatar: uData.avatar || '',
            online: Boolean(uData.online),
            lastSeen: uData.lastSeen ? Number(uData.lastSeen) : undefined,
          };
          name = otherUser.displayName;
          avatar = otherUser.avatar || '';
        } else {
          name = 'NgÆ°á»i dÃ¹ng';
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
