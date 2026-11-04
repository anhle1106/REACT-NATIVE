import React, { useState } from 'react';
import {
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { NotificationItem } from '../types';
import { colors } from '../theme/colors';

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: '1',
    title: 'Hệ thống Firebase',
    body: 'Đã kết nối thành công tới Firebase Realtime Database.',
    time: 'Vừa xong',
    read: false,
    type: 'system',
  },
  {
    id: '2',
    title: 'Trạng thái Presence',
    body: 'Trạng thái trực tuyến của bạn đang được đồng bộ theo thời gian thực.',
    time: '5 phút trước',
    read: false,
    type: 'system',
  },
  {
    id: '3',
    title: 'Tin nhắn mới',
    body: 'Bạn có tin nhắn mới từ Lan Anh trong cuộc trò chuyện.',
    time: '15 phút trước',
    read: true,
    type: 'message',
  },
  {
    id: '4',
    title: 'Quyền Vị trí GPS',
    body: 'Tính năng chia sẻ tọa độ 📍 đã sẵn sàng hoạt động.',
    time: '1 giờ trước',
    read: true,
    type: 'system',
  },
  {
    id: '5',
    title: 'Chào mừng thành viên mới',
    body: 'Minh Tuấn vừa kích hoạt tài khoản trên ứng dụng chat.',
    time: 'Hôm qua',
    read: true,
    type: 'friend',
  },
];

export const NotificationsScreen: React.FC = () => {
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    INITIAL_NOTIFICATIONS
  );

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleToggleRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n))
    );
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const renderItem = ({ item }: { item: NotificationItem }) => {
    const icon =
      item.type === 'message'
        ? '💬'
        : item.type === 'friend'
        ? '👤'
        : '🔔';

    return (
      <TouchableOpacity
        style={[styles.itemCard, !item.read && styles.itemCardUnread]}
        onPress={() => handleToggleRead(item.id)}
        activeOpacity={0.7}
      >
        <View style={styles.iconCircle}>
          <Text style={styles.iconText}>{icon}</Text>
        </View>

        <View style={styles.content}>
          <View style={styles.titleRow}>
            <Text
              style={[styles.itemTitle, !item.read && styles.itemTitleUnread]}
            >
              {item.title}
            </Text>
            <Text style={styles.itemTime}>{item.time}</Text>
          </View>
          <Text style={styles.itemBody}>{item.body}</Text>
        </View>

        {!item.read && <View style={styles.unreadDot} />}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Thông báo</Text>
          <Text style={styles.unreadSubtitle}>
            {unreadCount > 0
              ? `${unreadCount} thông báo chưa đọc`
              : 'Tất cả thông báo đã đọc'}
          </Text>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity
            style={styles.markReadBtn}
            onPress={handleMarkAllRead}
          >
            <Text style={styles.markReadBtnText}>Đọc tất cả</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Danh sách */}
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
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
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  unreadSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  markReadBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: colors.primaryLight,
    borderRadius: 6,
  },
  markReadBtnText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  listContent: {
    paddingVertical: 8,
  },
  itemCard: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 14,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  itemCardUnread: {
    backgroundColor: '#F8FAFC',
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  iconText: {
    fontSize: 20,
  },
  content: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
    marginRight: 8,
  },
  itemTitleUnread: {
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  itemTime: {
    fontSize: 11,
    color: colors.textMuted,
  },
  itemBody: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginLeft: 8,
  },
});

