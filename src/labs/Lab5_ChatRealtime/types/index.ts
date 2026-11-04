export type MessageType = 'text' | 'location';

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

export interface ChatMessage {
  id: string;
  senderId: string;
  receiverId: string;
  text?: string;
  type: MessageType;
  location?: LocationData;
  timestamp: number;
  read?: boolean;
}

export interface Conversation {
  chatId: string;
  otherUser: UserProfile;
  lastMessage: string;
  lastMessageType: MessageType;
  timestamp: number;
  unreadCount: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
  type?: 'message' | 'system' | 'friend';
}

export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  Chat: { user: UserProfile };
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

