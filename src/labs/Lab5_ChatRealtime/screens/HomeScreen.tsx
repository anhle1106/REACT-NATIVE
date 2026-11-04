import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { listenConversations, markConversationAsRead } from '../../../services';
import { Conversation } from '../types';
import { colors } from '../theme/colors';
import {
  formatConversationTime,
  getAvatarColor,
  getInitials,
} from '../utils/timeUtils';

interface HomeScreenProps {
  navigation: any;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ navigation }) => {
  const { currentUser, userProfile } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser) return;

    // Lắng nghe danh sách cuộc trò chuyện theo thời gian thực từ Firebase
    // Cleanup trong return của useEffect để tránh rò rỉ và lặp tin
    const unsubscribe = listenConversations(
      currentUser.uid,
      (updatedList: Conversation[]) => {
        setConversations(updatedList);
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [currentUser]);

  const handleOpenChat = async (conv: Conversation) => {
    if (!currentUser) return;

    // Đặt số tin chưa đọc về 0 khi mở cuộc trò chuyện
    await markConversationAsRead(currentUser.uid, conv.otherUser.uid);

    // Chuyển sang màn hình Chat 1-1
    navigation.navigate('Chat', { user: conv.otherUser });
  };

  const renderConversationItem = ({ item }: { item: Conversation }) => {
    const hasUnread = item.unreadCount > 0;
    const avatarBg = getAvatarColor(item.otherUser.displayName || item.otherUser.uid);

    return (
      <TouchableOpacity
        style={[styles.chatItem, hasUnread && styles.chatItemUnread]}
        onPress={() => handleOpenChat(item)}
        activeOpacity={0.7}
      >
        {/* Avatar với chấm Online/Offline */}
        <View style={styles.avatarWrapper}>
          <View style={[styles.avatar, { backgroundColor: avatarBg }]}>
            <Text style={styles.avatarText}>
              {getInitials(item.otherUser.displayName)}
            </Text>
          </View>
          <View
            style={[
              styles.onlineDot,
              {
                backgroundColor: item.otherUser.online
                  ? colors.online
                  : colors.offline,
              },
            ]}
          />
        </View>

        {/* Nội dung cuộc trò chuyện */}
        <View style={styles.chatInfo}>
          <View style={styles.chatTopRow}>
            <Text
              style={[styles.chatName, hasUnread && styles.chatNameUnread]}
              numberOfLines={1}
            >
              {item.otherUser.displayName}
            </Text>
            <Text
              style={[styles.chatTime, hasUnread && styles.chatTimeUnread]}
            >
              {formatConversationTime(item.timestamp)}
            </Text>
          </View>

          <View style={styles.chatBottomRow}>
            <Text
              style={[
                styles.lastMessage,
                hasUnread && styles.lastMessageUnread,
              ]}
              numberOfLines={1}
            >
              {item.lastMessageType === 'location' ? '📍 [Vị trí]' : item.lastMessage}
            </Text>

            {/* Badge số tin chưa đọc */}
            {hasUnread ? (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>
                  {item.unreadCount > 99 ? '99+' : item.unreadCount}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View
            style={[
              styles.myAvatar,
              { backgroundColor: getAvatarColor(userProfile?.displayName) },
            ]}
          >
            <Text style={styles.myAvatarText}>
              {getInitials(userProfile?.displayName)}
            </Text>
          </View>
          <View>
            <Text style={styles.headerTitle}>Đoạn chat</Text>
            <Text style={styles.userSubtitle}>
              {userProfile?.displayName || 'Đang kết nối...'}
            </Text>
          </View>
        </View>
      </View>

      {/* Danh sách cuộc trò chuyện */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Đang tải cuộc trò chuyện...</Text>
        </View>
      ) : conversations.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>💬</Text>
          <Text style={styles.emptyTitle}>Chưa có cuộc trò chuyện nào</Text>
          <Text style={styles.emptySubtitle}>
            Hãy chuyển sang tab "Danh bạ" để chọn bạn bè và bắt đầu nhắn tin thời gian thực!
          </Text>
          <TouchableOpacity
            style={styles.openContactsBtn}
            onPress={() => navigation.navigate('Contacts')}
          >
            <Text style={styles.openContactsBtnText}>Mở Danh Bạ</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.chatId}
          renderItem={renderConversationItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  myAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  myAvatarText: {
    color: colors.textWhite,
    fontSize: 14,
    fontWeight: 'bold',
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  userSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  listContent: {
    paddingVertical: 4,
  },
  chatItem: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    alignItems: 'center',
  },
  chatItemUnread: {
    backgroundColor: '#F8FAFC',
  },
  avatarWrapper: {
    position: 'relative',
    marginRight: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: colors.textWhite,
    fontSize: 18,
    fontWeight: 'bold',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.background,
  },
  chatInfo: {
    flex: 1,
  },
  chatTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  chatName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
    marginRight: 8,
  },
  chatNameUnread: {
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  chatTime: {
    fontSize: 12,
    color: colors.textMuted,
  },
  chatTimeUnread: {
    color: colors.primary,
    fontWeight: '600',
  },
  chatBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lastMessage: {
    fontSize: 14,
    color: colors.textSecondary,
    flex: 1,
    marginRight: 8,
  },
  lastMessageUnread: {
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  unreadBadge: {
    backgroundColor: colors.badge,
    borderRadius: 12,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  unreadBadgeText: {
    color: colors.textWhite,
    fontSize: 11,
    fontWeight: 'bold',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyIcon: {
    fontSize: 54,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  openContactsBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  openContactsBtnText: {
    color: colors.textWhite,
    fontWeight: 'bold',
    fontSize: 15,
  },
});
