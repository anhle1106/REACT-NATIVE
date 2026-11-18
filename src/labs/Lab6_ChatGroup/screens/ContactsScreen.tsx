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
import {
  ensureDirectConversation,
  listenAllUsers,
} from '../services';
import { RootStackParamList, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { colors } from '../theme/colors';
import { formatLastSeen } from '../utils/timeUtils';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const ContactsScreen: React.FC = () => {
  const { currentUser } = useAuth();
  const navigation = useNavigation<NavProp>();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = listenAllUsers(currentUser.uid, setUsers);
    return () => {
      unsubscribe();
    };
  }, [currentUser]);

  const filtered = search.trim()
    ? users.filter(
        (u) =>
          u.displayName.toLowerCase().includes(search.trim().toLowerCase()) ||
          u.email.toLowerCase().includes(search.trim().toLowerCase())
      )
    : users;

  const openDirectChat = async (target: UserProfile) => {
    if (!currentUser) return;
    const convId = await ensureDirectConversation(currentUser.uid, target.uid);
    navigation.navigate('Chat', {
      convId,
      type: 'direct',
      title: target.displayName,
      otherUser: target,
    });
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Danh báº¡</Text>
        <TouchableOpacity
          style={styles.groupBtn}
          onPress={() => navigation.navigate('CreateGroup')}
        >
          <Text style={styles.groupBtnText}>+ Táº¡o nhÃ³m</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <TextInput
          style={styles.searchInput}
          placeholder="TÃ¬m theo tÃªn hoáº·c email..."
          placeholderTextColor="#9CA3AF"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.uid}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.65}
            onPress={() => openDirectChat(item)}
          >
            <Avatar
              name={item.displayName}
              uri={item.avatar}
              size={44}
              showOnlineDot
              online={item.online}
            />
            <View style={styles.info}>
              <Text style={styles.name} numberOfLines={1}>
                {item.displayName}
              </Text>
              <Text
                style={[styles.status, item.online && styles.statusOnline]}
                numberOfLines={1}
              >
                {formatLastSeen(item.online, item.lastSeen)}
              </Text>
            </View>
            <Text style={styles.chatLink}>Nháº¯n tin</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>ChÆ°a cÃ³ ngÆ°á»i dÃ¹ng khÃ¡c trong danh báº¡.</Text>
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
  groupBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#F3F4F6',
  },
  groupBtnText: {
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
    paddingVertical: 11,
  },
  info: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  name: {
    fontSize: 15,
    fontWeight: '500',
    color: '#111827',
  },
  status: {
    fontSize: 12.5,
    color: '#6B7280',
    marginTop: 2,
  },
  statusOnline: {
    color: '#16A34A',
  },
  chatLink: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.primary,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#F3F4F6',
    marginLeft: 72,
  },
  emptyWrap: {
    paddingTop: 64,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
  },
});
