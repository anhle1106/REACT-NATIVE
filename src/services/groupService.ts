import {
  ref,
  push,
  update,
  get,
  onValue,
  off,
  increment,
} from 'firebase/database';
import { getDbInstance } from './firebase';
import {
  ConversationMeta,
  UserProfile,
} from '../labs/Lab6_ChatGroup/types';
import { buildNotificationEntry } from './notificationService';

/**
 * Táº¡o nhÃ³m chat má»›i (tá»‘i thiá»ƒu 2 thÃ nh viÃªn ngoÃ i báº£n thÃ¢n)
 * Ghi conversations/{convId}, userChats/{uid}/{convId}, system message vÃ  notifications/{uid} trong 1 multi-path update
 */
export const createGroupConversation = async (
  creator: UserProfile,
  groupName: string,
  selectedMembers: UserProfile[]
): Promise<string> => {
  const trimmedName = groupName.trim();
  if (!trimmedName) {
    throw new Error('Vui lÃ²ng nháº­p tÃªn nhÃ³m.');
  }
  if (selectedMembers.length < 2) {
    throw new Error('Vui lÃ²ng chá»n tá»‘i thiá»ƒu 2 thÃ nh viÃªn ngoÃ i báº£n thÃ¢n.');
  }

  const db = getDbInstance();
  const convKey = push(ref(db, 'conversations')).key;
  if (!convKey) throw new Error('KhÃ´ng thá»ƒ táº¡o ID nhÃ³m.');

  const now = Date.now();
  const membersMap: Record<string, boolean> = {
    [creator.uid]: true,
  };
  selectedMembers.forEach((m) => {
    membersMap[m.uid] = true;
  });

  const sysMsgKey = push(ref(db, `messages/${convKey}`)).key || `${now}`;
  const sysText = `${creator.displayName} Ä‘Ã£ táº¡o nhÃ³m "${trimmedName}"`;

  const updates: Record<string, any> = {
    [`conversations/${convKey}`]: {
      type: 'group',
      name: trimmedName,
      members: membersMap,
      createdBy: creator.uid,
      createdAt: now,
    },
    [`messages/${convKey}/${sysMsgKey}`]: {
      senderId: creator.uid,
      type: 'system',
      text: sysText,
      createdAt: now,
      recalled: false,
    },
  };

  Object.keys(membersMap).forEach((memberUid) => {
    updates[`userChats/${memberUid}/${convKey}`] = {
      lastMessage: sysText,
      lastMessageId: sysMsgKey,
      lastSenderId: creator.uid,
      updatedAt: now,
      unread: memberUid === creator.uid ? 0 : 1,
    };

    if (memberUid !== creator.uid) {
      const notif = buildNotificationEntry(memberUid, {
        type: 'group_add',
        convId: convKey,
        fromUid: creator.uid,
        fromName: creator.displayName,
        text: `${creator.displayName} Ä‘Ã£ thÃªm báº¡n vÃ o nhÃ³m "${trimmedName}"`,
        createdAt: now,
      });
      updates[notif.path] = notif.value;
    }
  });

  await update(ref(db), updates);
  return convKey;
};

/**
 * Láº¯ng nghe metadata cá»§a 1 cuá»™c trÃ² chuyá»‡n (conversations/{convId})
 */
export const listenConversationMeta = (
  convId: string,
  onMetaUpdate: (meta: ConversationMeta | null) => void
): (() => void) => {
  const db = getDbInstance();
  const convRef = ref(db, `conversations/${convId}`);

  const unsubscribe = onValue(convRef, (snap) => {
    if (!snap.exists()) {
      onMetaUpdate(null);
      return;
    }
    const val = snap.val();
    onMetaUpdate({
      convId,
      type: val.type || 'direct',
      name: val.name || '',
      members: val.members || {},
      createdBy: val.createdBy || '',
      createdAt: Number(val.createdAt || 0),
    });
  });

  return () => {
    off(convRef);
    unsubscribe();
  };
};

/**
 * Láº¥y metadata cá»§a 1 cuá»™c trÃ² chuyá»‡n 1 láº§n
 */
export const getConversationMeta = async (
  convId: string
): Promise<ConversationMeta | null> => {
  const db = getDbInstance();
  const snap = await get(ref(db, `conversations/${convId}`));
  if (!snap.exists()) return null;
  const val = snap.val();
  return {
    convId,
    type: val.type || 'direct',
    name: val.name || '',
    members: val.members || {},
    createdBy: val.createdBy || '',
    createdAt: Number(val.createdAt || 0),
  };
};

/**
 * Pháº§n C: Äá»•i tÃªn nhÃ³m + gá»­i tin há»‡ thá»‘ng
 */
export const renameGroup = async (
  convId: string,
  actor: UserProfile,
  newName: string
): Promise<void> => {
  const trimmed = newName.trim();
  if (!trimmed) throw new Error('TÃªn nhÃ³m khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng.');

  const meta = await getConversationMeta(convId);
  if (!meta) return;

  const db = getDbInstance();
  const now = Date.now();
  const msgKey = push(ref(db, `messages/${convId}`)).key || `${now}`;
  const sysText = `${actor.displayName} Ä‘Ã£ Ä‘á»•i tÃªn nhÃ³m thÃ nh "${trimmed}"`;

  const updates: Record<string, any> = {
    [`conversations/${convId}/name`]: trimmed,
    [`messages/${convId}/${msgKey}`]: {
      senderId: actor.uid,
      type: 'system',
      text: sysText,
      createdAt: now,
      recalled: false,
    },
  };

  Object.keys(meta.members).forEach((uid) => {
    updates[`userChats/${uid}/${convId}/lastMessage`] = sysText;
    updates[`userChats/${uid}/${convId}/lastMessageId`] = msgKey;
    updates[`userChats/${uid}/${convId}/lastSenderId`] = actor.uid;
    updates[`userChats/${uid}/${convId}/updatedAt`] = now;
    if (uid !== actor.uid) {
      updates[`userChats/${uid}/${convId}/unread`] = increment(1);
    }
  });

  await update(ref(db), updates);
};

/**
 * Pháº§n C: ThÃªm thÃ nh viÃªn má»›i vÃ o nhÃ³m + gá»­i tin há»‡ thá»‘ng & thÃ´ng bÃ¡o
 */
export const addMembersToGroup = async (
  convId: string,
  actor: UserProfile,
  newMembers: UserProfile[]
): Promise<void> => {
  if (newMembers.length === 0) return;
  const meta = await getConversationMeta(convId);
  if (!meta) return;

  const db = getDbInstance();
  const now = Date.now();
  const msgKey = push(ref(db, `messages/${convId}`)).key || `${now}`;
  const names = newMembers.map((m) => m.displayName).join(', ');
  const sysText = `${actor.displayName} Ä‘Ã£ thÃªm ${names} vÃ o nhÃ³m`;

  const updates: Record<string, any> = {
    [`messages/${convId}/${msgKey}`]: {
      senderId: actor.uid,
      type: 'system',
      text: sysText,
      createdAt: now,
      recalled: false,
    },
  };

  const allMemberUids = new Set(Object.keys(meta.members));
  newMembers.forEach((m) => {
    updates[`conversations/${convId}/members/${m.uid}`] = true;
    allMemberUids.add(m.uid);

    const notif = buildNotificationEntry(m.uid, {
      type: 'group_add',
      convId,
      fromUid: actor.uid,
      fromName: actor.displayName,
      text: `${actor.displayName} Ä‘Ã£ thÃªm báº¡n vÃ o nhÃ³m "${meta.name || 'NhÃ³m chat'}"`,
      createdAt: now,
    });
    updates[notif.path] = notif.value;
  });

  allMemberUids.forEach((uid) => {
    updates[`userChats/${uid}/${convId}/lastMessage`] = sysText;
    updates[`userChats/${uid}/${convId}/lastMessageId`] = msgKey;
    updates[`userChats/${uid}/${convId}/lastSenderId`] = actor.uid;
    updates[`userChats/${uid}/${convId}/updatedAt`] = now;
    if (uid !== actor.uid) {
      updates[`userChats/${uid}/${convId}/unread`] = increment(1);
    }
  });

  await update(ref(db), updates);
};

/**
 * Pháº§n C: XÃ³a thÃ nh viÃªn khá»i nhÃ³m + gá»­i tin há»‡ thá»‘ng
 */
export const removeMemberFromGroup = async (
  convId: string,
  actor: UserProfile,
  target: UserProfile
): Promise<void> => {
  const meta = await getConversationMeta(convId);
  if (!meta) return;

  const db = getDbInstance();
  const now = Date.now();
  const msgKey = push(ref(db, `messages/${convId}`)).key || `${now}`;
  const sysText = `${actor.displayName} Ä‘Ã£ xÃ³a ${target.displayName} khá»i nhÃ³m`;

  const updates: Record<string, any> = {
    [`conversations/${convId}/members/${target.uid}`]: null,
    [`userChats/${target.uid}/${convId}`]: null,
    [`typing/${convId}/${target.uid}`]: null,
    [`messages/${convId}/${msgKey}`]: {
      senderId: actor.uid,
      type: 'system',
      text: sysText,
      createdAt: now,
      recalled: false,
    },
  };

  Object.keys(meta.members).forEach((uid) => {
    if (uid === target.uid) return;
    updates[`userChats/${uid}/${convId}/lastMessage`] = sysText;
    updates[`userChats/${uid}/${convId}/lastMessageId`] = msgKey;
    updates[`userChats/${uid}/${convId}/lastSenderId`] = actor.uid;
    updates[`userChats/${uid}/${convId}/updatedAt`] = now;
    if (uid !== actor.uid) {
      updates[`userChats/${uid}/${convId}/unread`] = increment(1);
    }
  });

  await update(ref(db), updates);
};

/**
 * Pháº§n C: Rá»i nhÃ³m (hiá»ƒn thá»‹ tin há»‡ thá»‘ng "A Ä‘Ã£ rá»i nhÃ³m")
 */
export const leaveGroup = async (
  convId: string,
  member: UserProfile
): Promise<void> => {
  const meta = await getConversationMeta(convId);
  if (!meta) return;

  const db = getDbInstance();
  const now = Date.now();
  const msgKey = push(ref(db, `messages/${convId}`)).key || `${now}`;
  const sysText = `${member.displayName} Ä‘Ã£ rá»i nhÃ³m`;

  const updates: Record<string, any> = {
    [`messages/${convId}/${msgKey}`]: {
      senderId: member.uid,
      type: 'system',
      text: sysText,
      createdAt: now,
      recalled: false,
    },
    [`conversations/${convId}/members/${member.uid}`]: null,
    [`userChats/${member.uid}/${convId}`]: null,
    [`typing/${convId}/${member.uid}`]: null,
  };

  Object.keys(meta.members).forEach((uid) => {
    if (uid === member.uid) return;
    updates[`userChats/${uid}/${convId}/lastMessage`] = sysText;
    updates[`userChats/${uid}/${convId}/lastMessageId`] = msgKey;
    updates[`userChats/${uid}/${convId}/lastSenderId`] = member.uid;
    updates[`userChats/${uid}/${convId}/updatedAt`] = now;
    updates[`userChats/${uid}/${convId}/unread`] = increment(1);
  });

  await update(ref(db), updates);
};
