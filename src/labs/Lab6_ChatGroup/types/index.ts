export type MessageType = 'text' | 'image' | 'location' | 'system';

export type ConversationType = 'direct' | 'group';

export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢'] as const;

export interface LocationData {
  latitude: number;
  longitude: number;
  addressName?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  avatar?: string;
  online: boolean;
  lastSeen?: number;
}

export interface ReplyPreview {
  msgId: string;
  senderId: string;
  senderName: string;
  text: string;
  type: MessageType;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  type: MessageType;
  text?: string;
  imageUrl?: string;
  lat?: number;
  lng?: number;
  location?: LocationData;
  createdAt: number;
  recalled?: boolean;
  reactions?: Record<string, string>;
  replyTo?: ReplyPreview;
  // Local-only fields for optimistic image upload bubble
  localUri?: string;
  uploadStatus?: 'uploading' | 'failed';
}

export interface ConversationMeta {
  convId: string;
  type: ConversationType;
  name?: string;
  members: Record<string, boolean>;
  createdBy: string;
  createdAt: number;
}

export interface UserChatItem {
  convId: string;
  type: ConversationType;
  name: string;
  avatar?: string;
  otherUser?: UserProfile;
  members: Record<string, boolean>;
  lastMessage: string;
  lastMessageId?: string;
  lastSenderId: string;
  updatedAt: number;
  unread: number;
}

export type NotificationType = 'message' | 'group_add' | 'reaction';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  convId: string;
  fromUid: string;
  fromName?: string;
  text: string;
  createdAt: number;
  read: boolean;
}

export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
}

export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  Chat: {
    convId: string;
    type: ConversationType;
    title?: string;
    otherUser?: UserProfile;
  };
  CreateGroup: undefined;
  GroupInfo: {
    convId: string;
  };
};

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Contacts: undefined;
  Notifications: undefined;
  Settings: undefined;
};
