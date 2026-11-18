import React, { useEffect, useState } from 'react';
import {
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import {
  getConversationMeta,
  getUserProfile,
  listenNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services';
import { NotificationItem, RootStackParamList } from '../types';
import { colors } from '../theme/colors';
import { formatConversationTime } from '../utils/timeUtils';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const NotificationsScreen: React.FC = () => {
  const { currentUser } = useAuth();
  const navigation = useNavigation<NavProp>();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = listenNotifications(
      currentUser.uid,
      (list, count) => {
        setItems(list);
        setUnreadCount(count);
      }
    );
    return () => {
      unsubscribe();
    };
  }, [currentUser]);

  const handleOpenNotification = async (item: NotificationItem) => {
    if (!currentUser) return;
    if (!item.read) {
      markNotificationRead(currentUser.uid, item.id).catch(() => {});
    }
    if (!item.convId) return;

    const meta = await getConversationMeta(item.convId);
    if (meta && meta.type === 'group') {
      navigation.navigate('Chat', {
        convId: item.convId,
        type: 'group',
        title: meta.name || 'Nhóm chat',
      });
      return;
    }

    const otherUid =
      Object.keys(meta?.members || {}).find((u) => u !== currentUser.uid) ||
      item.fromUid;
    const otherProfile = otherUid ? await getUserProfile(otherUid) : null;
    navigation.navigate('Chat', {
      convId: item.convId,
      type: 'direct',
      title: otherProfile?.displayName || item.fromName || 'Trò chuyện',
      otherUser: otherProfile || undefined,
    });
  };

  const handleMarkAll = async () => {
    if (!currentUser || unreadCount === 0) return;
    await markAllNotificationsRead(currentUser.uid);
  };

  const getTypeLabel = (type: NotificationItem['type']): string => {
    if (type === 'group_add') return 'Nhóm';
    if (type === 'reaction') return 'Cảm xúc';
    return 'Tin nhắn';
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Thông báo</Text>
        {unreadCount > 0 && (
          <TouchableOpacity onPress={handleMarkAll}>
            <Text style={styles.markAllText}>Đánh dấu tất cả đã đọc</Text>
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.row, !item.read && styles.rowUnread]}
            activeOpacity={0.65}
            onPress={() => handleOpenNotification(item)}
          >
            <View style={[styles.dot, item.read && styles.dotRead]} />
            <View style={styles.body}>
              <View style={styles.topRow}>
                <Text style={styles.typeTag}>{getTypeLabel(item.type)}</Text>
                <Text style={styles.time}>
                  {formatConversationTime(item.createdAt)}
                </Text>
              </View>
              <Text
                style={[styles.text, !item.read && styles.textUnread]}
                numberOfLines={2}
              >
                {item.text}
              </Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyTitle}>Chưa có thông báo</Text>
            <Text style={styles.emptySub}>
              Thông báo tin nhắn mới, được thêm vào nhóm hoặc cảm xúc sẽ hiển thị tại đây.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    height: 54,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  markAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: '#FFFFFF',
  },
  rowUnread: {
    backgroundColor: '#F0F7FF',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginTop: 6,
    marginRight: 12,
  },
  dotRead: {
    backgroundColor: 'transparent',
  },
  body: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  typeTag: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#4B5563',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  time: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  text: {
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
  },
  textUnread: {
    color: '#111827',
    fontWeight: '500',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#F3F4F6',
  },
  emptyWrap: {
    paddingTop: 80,
    paddingHorizontal: 32,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 19,
  },
});
