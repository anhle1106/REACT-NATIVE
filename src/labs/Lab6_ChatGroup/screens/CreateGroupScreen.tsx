import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { createGroupConversation, listenAllUsers } from '../services';
import { RootStackParamList, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { colors } from '../theme/colors';

type NavProp = NativeStackNavigationProp<RootStackParamList>;

export const CreateGroupScreen: React.FC = () => {
  const { currentUser, userProfile } = useAuth();
  const navigation = useNavigation<NavProp>();
  const [groupName, setGroupName] = useState('');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [selectedUids, setSelectedUids] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    const unsubscribe = listenAllUsers(currentUser.uid, setUsers);
    return () => {
      unsubscribe();
    };
  }, [currentUser]);

  const toggleSelect = (uid: string) => {
    setSelectedUids((prev) => ({
      ...prev,
      [uid]: !prev[uid],
    }));
  };

  const selectedUsers = users.filter((u) => selectedUids[u.uid]);
  const canCreate = groupName.trim().length > 0 && selectedUsers.length >= 2 && !creating;

  const handleCreate = async () => {
    if (!userProfile) return;
    if (!groupName.trim()) {
      Alert.alert('Thiếu tên nhóm', 'Vui lòng nhập tên nhóm.');
      return;
    }
    if (selectedUsers.length < 2) {
      Alert.alert(
        'Chưa đủ thành viên',
        'Nhóm cần tối thiểu 2 thành viên ngoài bản thân.'
      );
      return;
    }

    try {
      setCreating(true);
      const convId = await createGroupConversation(
        userProfile,
        groupName.trim(),
        selectedUsers
      );
      navigation.replace('Chat', {
        convId,
        type: 'group',
        title: groupName.trim(),
      });
    } catch (err: any) {
      Alert.alert('Lỗi tạo nhóm', err?.message || 'Không thể tạo nhóm.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>Hủy</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tạo nhóm mới</Text>
        <TouchableOpacity
          onPress={handleCreate}
          disabled={!canCreate}
          style={styles.createBtn}
        >
          {creating ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Text style={[styles.createText, !canCreate && styles.createTextDisabled]}>
              Tạo
            </Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.nameSection}>
        <Text style={styles.label}>Tên nhóm</Text>
        <TextInput
          style={styles.input}
          placeholder="Nhập tên nhóm..."
          placeholderTextColor="#9CA3AF"
          value={groupName}
          onChangeText={setGroupName}
          maxLength={60}
        />
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          Chọn thành viên (tối thiểu 2 người) — Đã chọn: {selectedUsers.length}
        </Text>
      </View>

      <FlatList
        data={users}
        keyExtractor={(item) => item.uid}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={({ item }) => {
          const checked = Boolean(selectedUids[item.uid]);
          return (
            <TouchableOpacity
              style={styles.row}
              activeOpacity={0.7}
              onPress={() => toggleSelect(item.uid)}
            >
              <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                {checked && <Text style={styles.checkmark}>✓</Text>}
              </View>
              <Avatar
                name={item.displayName}
                uri={item.avatar}
                size={40}
                showOnlineDot
                online={item.online}
              />
              <View style={styles.info}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.displayName}
                </Text>
                <Text style={styles.email} numberOfLines={1}>
                  {item.email}
                </Text>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>Chưa có người dùng khác trong danh bạ.</Text>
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
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  backBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
    minWidth: 50,
  },
  backText: {
    fontSize: 15,
    color: '#6B7280',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  createBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
    minWidth: 50,
    alignItems: 'flex-end',
  },
  createText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.primary,
  },
  createTextDisabled: {
    color: '#CBD5E1',
  },
  nameSection: {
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
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 15,
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#F9FAFB',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  sectionTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#4B5563',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#9CA3AF',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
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
  info: {
    flex: 1,
  },
  name: {
    fontSize: 15,
    fontWeight: '500',
    color: '#111827',
  },
  email: {
    fontSize: 12.5,
    color: '#6B7280',
    marginTop: 1,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#F3F4F6',
    marginLeft: 50,
  },
  emptyWrap: {
    paddingTop: 56,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
  },
});
