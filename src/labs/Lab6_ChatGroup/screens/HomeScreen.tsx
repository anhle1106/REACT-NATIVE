import React, { useEffect, useState } from 'react';
import {
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { listenUserChats } from '../services';
import { RootStackParamList, UserChatItem } from '../types';
import { Avatar } from '../components/Avatar';
import { colors } from '../theme/colors';
import { formatConversationTime } from '../utils/timeUtils';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const HomeScreen: React.FC = () => {
  const { currentUser } = useAuth();
  const navigation = useNavigation<NavProp>();
  const [chats, setChats] = useState<UserChatItem[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = listenUserChats(currentUser.uid, setChats);
    return () => {
      unsubscribe();
    };
  }, [currentUser]);

  const filteredChats = search.trim()
    ? chats.filter((c) =>
        c.name.toLowerCase().includes(search.trim().toLowerCase())
      )
    : chats;

  const openChat = (item: UserChatItem) => {
    navigation.navigate('Chat', {
      convId: item.convId,
      type: item.type,
      title: item.name,
      otherUser: item.otherUser,
    });
  };

  const renderItem = ({ item }: { item: UserChatItem }) => {
    const isUnread = item.unread > 0;
    const memberCount = Object.keys(item.members || {}).length;
    const isMyLastMsg = item.lastSenderId === currentUser?.uid;
    const previewText = item.lastMessage
      ? isMyLastMsg && !item.lastMessage.startsWith('Tin nháº¯n Ä‘Ã£ Ä‘Æ°á»£c thu há»“i')
        ? `Báº¡n: ${item.lastMessage}`
        : item.lastMessage
      : 'Báº¯t Ä‘áº§u trÃ² chuyá»‡n';

    return (
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.65}
        onPress={() => openChat(item)}
      >
        <Avatar
          name={item.name}
          uri={item.avatar}
          size={48}
          isGroup={item.type === 'group'}
          showOnlineDot={item.type === 'direct'}
          online={Boolean(item.otherUser?.online)}
        />

        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <View style={styles.titleWrap}>
              <Text
                style={[styles.name, isUnread && styles.nameUnread]}
                numberOfLines={1}
              >
                {item.name}
              </Text>
              {item.type === 'group' && (
                <Text style={styles.groupTag}>NhÃ³m ({memberCount})</Text>
              )}
            </View>
            <Text style={[styles.time, isUnread && styles.timeUnread]}>
              {formatConversationTime(item.updatedAt)}
            </Text>
          </View>

          <View style={styles.rowBottom}>
            <Text
              style={[styles.preview, isUnread && styles.previewUnread]}
              numberOfLines={1}
            >
              {previewText}
            </Text>
            {isUnread && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadText}>
                  {item.unread > 99 ? '99+' : item.unread}
                </Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Tin nháº¯n</Text>
        <TouchableOpacity
          style={styles.createGroupBtn}
          onPress={() => navigation.navigate('CreateGroup')}
        >
          <Text style={styles.createGroupBtnText}>+ Táº¡o nhÃ³m</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <TextInput
          style={styles.searchInput}
          placeholder="TÃ¬m cuá»™c trÃ² chuyá»‡n..."
          placeholderTextColor="#9CA3AF"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <FlatList
        data={filteredChats}
        keyExtractor={(item) => item.convId}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyTitle}>ChÆ°a cÃ³ cuá»™c trÃ² chuyá»‡n nÃ o</Text>
            <Text style={styles.emptySub}>
              Chá»n ngÆ°á»i liÃªn há»‡ á»Ÿ tab Danh báº¡ hoáº·c báº¥m "+ Táº¡o nhÃ³m" Ä‘á»ƒ báº¯t Ä‘áº§u.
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
  createGroupBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#F3F4F6',
  },
  createGroupBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F3F4F6',
  },
  searchInput: {
    height: 38,
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#111827',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowBody: {
    flex: 1,
    marginLeft: 12,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  titleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
    gap: 6,
  },
  name: {
    fontSize: 15,
    fontWeight: '500',
    color: '#111827',
    flexShrink: 1,
  },
  nameUnread: {
    fontWeight: '700',
  },
  groupTag: {
    fontSize: 11,
    color: '#6B7280',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  time: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  timeUnread: {
    color: colors.primary,
    fontWeight: '600',
  },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  preview: {
    fontSize: 13.5,
    color: '#6B7280',
    flex: 1,
    marginRight: 8,
  },
  previewUnread: {
    color: '#111827',
    fontWeight: '600',
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#F3F4F6',
    marginLeft: 76,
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
