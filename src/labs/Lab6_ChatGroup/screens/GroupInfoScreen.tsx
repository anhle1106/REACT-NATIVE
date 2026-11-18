import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import {
  addMembersToGroup,
  leaveGroup,
  listenConversationMeta,
  listenUsersMap,
  removeMemberFromGroup,
  renameGroup,
} from '../services';
import {
  ConversationMeta,
  RootStackParamList,
  UserProfile,
} from '../types';
import { Avatar } from '../components/Avatar';
import { colors } from '../theme/colors';
import { formatLastSeen } from '../utils/timeUtils';

type GroupInfoRoute = RouteProp<RootStackParamList, 'GroupInfo'>;
type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const GroupInfoScreen: React.FC = () => {
  const route = useRoute<GroupInfoRoute>();
  const navigation = useNavigation<NavProp>();
  const { convId } = route.params;
  const { currentUser, userProfile } = useAuth();

  const [meta, setMeta] = useState<ConversationMeta | null>(null);
  const [usersMap, setUsersMap] = useState<Record<string, UserProfile>>({});
  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [addModalVisible, setAddModalVisible] = useState(false);
  const [selectedToAdd, setSelectedToAdd] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const unsubMeta = listenConversationMeta(convId, (m) => {
      setMeta(m);
      if (m?.name) setNameInput(m.name);
    });
    const unsubUsers = listenUsersMap(setUsersMap);
    return () => {
      unsubMeta();
      unsubUsers();
    };
  }, [convId]);

  const memberUids = Object.keys(meta?.members || {});
  const memberProfiles: UserProfile[] = memberUids
    .map((uid) => usersMap[uid])
    .filter(Boolean);

  const nonMembers = Object.values(usersMap).filter(
    (u) => !meta?.members?.[u.uid]
  );

  const handleRename = async () => {
    if (!userProfile || !nameInput.trim()) return;
    if (nameInput.trim() === meta?.name) return;
    try {
      setSavingName(true);
      await renameGroup(convId, userProfile, nameInput.trim());
      Alert.alert('ThÃ nh cÃ´ng', 'ÄÃ£ Ä‘á»•i tÃªn nhÃ³m.');
    } catch (e: any) {
      Alert.alert('Lá»—i', e?.message || 'KhÃ´ng thá»ƒ Ä‘á»•i tÃªn nhÃ³m.');
    } finally {
      setSavingName(false);
    }
  };

  const handleAddMembers = async () => {
    if (!userProfile) return;
    const chosen = nonMembers.filter((u) => selectedToAdd[u.uid]);
    if (chosen.length === 0) {
      setAddModalVisible(false);
      return;
    }
    try {
      await addMembersToGroup(convId, userProfile, chosen);
      setSelectedToAdd({});
      setAddModalVisible(false);
    } catch (e: any) {
      Alert.alert('Lá»—i', e?.message || 'KhÃ´ng thá»ƒ thÃªm thÃ nh viÃªn.');
    }
  };

  const handleRemoveMember = (target: UserProfile) => {
    if (!userProfile) return;
    Alert.alert(
      'XÃ³a thÃ nh viÃªn',
      `XÃ³a ${target.displayName} khá»i nhÃ³m?`,
      [
        { text: 'Há»§y', style: 'cancel' },
        {
          text: 'XÃ³a',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeMemberFromGroup(convId, userProfile, target);
            } catch (e: any) {
              Alert.alert('Lá»—i', e?.message || 'KhÃ´ng thá»ƒ xÃ³a thÃ nh viÃªn.');
            }
          },
        },
      ]
    );
  };

  const handleLeaveGroup = () => {
    if (!userProfile) return;
    Alert.alert('Rá»i nhÃ³m', 'Báº¡n cÃ³ cháº¯c cháº¯n muá»‘n rá»i khá»i nhÃ³m nÃ y?', [
      { text: 'Há»§y', style: 'cancel' },
      {
        text: 'Rá»i nhÃ³m',
        style: 'destructive',
        onPress: async () => {
          try {
            await leaveGroup(convId, userProfile);
            navigation.popToTop();
          } catch (e: any) {
            Alert.alert('Lá»—i', e?.message || 'KhÃ´ng thá»ƒ rá»i nhÃ³m.');
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>â† Quay láº¡i</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>ThÃ´ng tin nhÃ³m</Text>
        <View style={{ width: 70 }} />
      </View>

      <View style={styles.renameBlock}>
        <Text style={styles.label}>TÃªn nhÃ³m</Text>
        <View style={styles.renameRow}>
          <TextInput
            style={styles.input}
            value={nameInput}
            onChangeText={setNameInput}
            placeholder="TÃªn nhÃ³m"
            placeholderTextColor="#9CA3AF"
          />
          <TouchableOpacity
            style={styles.saveBtn}
            onPress={handleRename}
            disabled={savingName}
          >
            <Text style={styles.saveBtnText}>LÆ°u</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          ThÃ nh viÃªn ({memberProfiles.length})
        </Text>
        <TouchableOpacity onPress={() => setAddModalVisible(true)}>
          <Text style={styles.addLink}>+ ThÃªm thÃ nh viÃªn</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={memberProfiles}
        keyExtractor={(item) => item.uid}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => {
          const isMe = item.uid === currentUser?.uid;
          const isCreator = item.uid === meta?.createdBy;
          return (
            <View style={styles.memberRow}>
              <Avatar
                name={item.displayName}
                uri={item.avatar}
                size={40}
                showOnlineDot
                online={item.online}
              />
              <View style={styles.memberInfo}>
                <Text style={styles.memberName}>
                  {item.displayName}
                  {isMe ? ' (Báº¡n)' : ''}
                  {isCreator ? ' Â· TrÆ°á»Ÿng nhÃ³m' : ''}
                </Text>
                <Text style={styles.memberStatus}>
                  {formatLastSeen(item.online, item.lastSeen)}
                </Text>
              </View>
              {!isMe && (
                <TouchableOpacity
                  onPress={() => handleRemoveMember(item)}
                  style={styles.removeBtn}
                >
                  <Text style={styles.removeText}>XÃ³a</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        }}
        ListFooterComponent={
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.leaveBtn}
              onPress={handleLeaveGroup}
            >
              <Text style={styles.leaveBtnText}>Rá»i khá»i nhÃ³m</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <Modal
        visible={addModalVisible}
        animationType="slide"
        onRequestClose={() => setAddModalVisible(false)}
      >
        <SafeAreaView style={styles.container}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => setAddModalVisible(false)}>
              <Text style={styles.backText}>Há»§y</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>ThÃªm thÃ nh viÃªn</Text>
            <TouchableOpacity onPress={handleAddMembers}>
              <Text style={styles.addLink}>Xong</Text>
            </TouchableOpacity>
          </View>
          <FlatList
            data={nonMembers}
            keyExtractor={(item) => item.uid}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            renderItem={({ item }) => {
              const checked = Boolean(selectedToAdd[item.uid]);
              return (
                <TouchableOpacity
                  style={styles.memberRow}
                  onPress={() =>
                    setSelectedToAdd((prev) => ({
                      ...prev,
                      [item.uid]: !prev[item.uid],
                    }))
                  }
                >
                  <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                    {checked && <Text style={styles.checkmark}>âœ“</Text>}
                  </View>
                  <Avatar name={item.displayName} uri={item.avatar} size={38} />
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>{item.displayName}</Text>
                    <Text style={styles.memberStatus}>{item.email}</Text>
                  </View>
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Text style={styles.emptyText}>
                  Táº¥t cáº£ ngÆ°á»i dÃ¹ng trong danh báº¡ Ä‘Ã£ á»Ÿ trong nhÃ³m.
                </Text>
              </View>
            }
          />
        </SafeAreaView>
      </Modal>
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
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  backBtn: {
    width: 70,
  },
  backText: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '500',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  renameBlock: {
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 8,
  },
  renameRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#111827',
  },
  saveBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#F9FAFB',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
  },
  addLink: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.primary,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 12,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 14.5,
    fontWeight: '500',
    color: '#111827',
  },
  memberStatus: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  removeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
  },
  removeText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#DC2626',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#F3F4F6',
    marginLeft: 68,
  },
  footer: {
    padding: 20,
    marginTop: 12,
  },
  leaveBtn: {
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  leaveBtnText: {
    color: '#DC2626',
    fontSize: 14.5,
    fontWeight: '600',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#9CA3AF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  emptyWrap: {
    paddingTop: 56,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
});
