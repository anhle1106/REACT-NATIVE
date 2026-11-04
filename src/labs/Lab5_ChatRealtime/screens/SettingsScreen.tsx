import React, { useState } from 'react';
import {
  Alert,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import {
  getActiveConfig,
  saveFirebaseConfig,
  setUserOnlineStatus,
} from '../../../services';
import { colors } from '../theme/colors';
import { getAvatarColor, getInitials } from '../utils/timeUtils';

export const SettingsScreen: React.FC = () => {
  const { userProfile, currentUser, logout, refreshConfig } = useAuth();
  const [onlineStatus, setOnlineStatus] = useState<boolean>(true);
  const [modalVisible, setModalVisible] = useState(false);

  // Cấu hình Firebase
  const currentConfig = getActiveConfig();
  const [apiKey, setApiKey] = useState(currentConfig.apiKey);
  const [databaseURL, setDatabaseURL] = useState(currentConfig.databaseURL);
  const [projectId, setProjectId] = useState(currentConfig.projectId);

  const handleToggleOnline = async (value: boolean) => {
    setOnlineStatus(value);
    if (currentUser) {
      await setUserOnlineStatus(currentUser.uid, value);
    }
  };

  const handleSaveConfig = async () => {
    try {
      await saveFirebaseConfig({
        ...currentConfig,
        apiKey: apiKey.trim(),
        databaseURL: databaseURL.trim(),
        projectId: projectId.trim(),
      });
      await refreshConfig();
      setModalVisible(false);
      Alert.alert(
        'Đã lưu cấu hình',
        'Cấu hình Firebase đã được cập nhật thành công!'
      );
    } catch (e: any) {
      Alert.alert('Lỗi', e.message || 'Không thể lưu cấu hình.');
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Xác nhận đăng xuất',
      'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản này?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Đăng xuất',
          style: 'destructive',
          onPress: async () => {
            // Đăng xuất ở màn hình Cài đặt thì quay về màn hình Đăng nhập
            await logout();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Cài đặt</Text>
        </View>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View
            style={[
              styles.avatar,
              { backgroundColor: getAvatarColor(userProfile?.displayName) },
            ]}
          >
            <Text style={styles.avatarText}>
              {getInitials(userProfile?.displayName)}
            </Text>
          </View>
          <Text style={styles.profileName}>
            {userProfile?.displayName || 'Người dùng'}
          </Text>
          <Text style={styles.profileEmail}>{userProfile?.email}</Text>

          <View style={styles.uidBadge}>
            <Text style={styles.uidText}>
              UID: {currentUser?.uid ? `${currentUser.uid.slice(0, 14)}...` : ''}
            </Text>
          </View>
        </View>

        {/* Cài đặt trạng thái */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Trạng thái hoạt động</Text>
          <View style={styles.settingRow}>
            <View style={styles.settingLabelGroup}>
              <Text style={styles.settingLabel}>Hiển thị trạng thái Online</Text>
              <Text style={styles.settingDescription}>
                Cho phép người khác thấy bạn đang trực tuyến
              </Text>
            </View>
            <Switch
              value={onlineStatus}
              onValueChange={handleToggleOnline}
              trackColor={{ false: '#CBD5E1', true: colors.primary }}
              thumbColor={colors.textWhite}
            />
          </View>
        </View>

        {/* Cài đặt kết nối Firebase */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Dịch vụ Firebase</Text>
          <TouchableOpacity
            style={styles.settingActionRow}
            onPress={() => setModalVisible(true)}
            activeOpacity={0.7}
          >
            <View>
              <Text style={styles.settingLabel}>Cấu hình Project Firebase</Text>
              <Text style={styles.settingDescription}>
                Project: {currentConfig.projectId}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Thông tin bài lab */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Thông tin ứng dụng</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Bài thực hành</Text>
            <Text style={styles.infoValue}>Bài 5: Chat 1-1 Realtime</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Nền tảng</Text>
            <Text style={styles.infoValue}>React Native CLI</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Database</Text>
            <Text style={styles.infoValue}>Firebase Realtime Database</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Authentication</Text>
            <Text style={styles.infoValue}>Firebase Auth (Email/Pass)</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Định vị</Text>
            <Text style={styles.infoValue}>@react-native-community/geolocation</Text>
          </View>
        </View>

        {/* Nút Đăng xuất */}
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={handleLogout}
          activeOpacity={0.8}
        >
          <Text style={styles.logoutBtnText}>🚪 Đăng Xuất</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Modal Cấu hình Firebase */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Cấu hình Firebase</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              <Text style={styles.modalNotice}>
                Điền thông số từ Firebase Console của bạn để kết nối với cơ sở dữ liệu thật:
              </Text>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>API Key</Text>
                <TextInput
                  style={styles.modalInput}
                  value={apiKey}
                  onChangeText={setApiKey}
                  placeholder="AIzaSy..."
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Project ID</Text>
                <TextInput
                  style={styles.modalInput}
                  value={projectId}
                  onChangeText={setProjectId}
                  placeholder="my-chat-app"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Realtime Database URL</Text>
                <TextInput
                  style={styles.modalInput}
                  value={databaseURL}
                  onChangeText={setDatabaseURL}
                  placeholder="https://...firebaseio.com"
                  autoCapitalize="none"
                />
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.cancelBtnText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={handleSaveConfig}
              >
                <Text style={styles.saveBtnText}>Lưu cấu hình</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    padding: 16,
  },
  header: {
    paddingVertical: 10,
    marginBottom: 8,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  profileCard: {
    alignItems: 'center',
    padding: 20,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 20,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  avatarText: {
    color: colors.textWhite,
    fontSize: 24,
    fontWeight: 'bold',
  },
  profileName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  profileEmail: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 10,
  },
  uidBadge: {
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  uidText: {
    fontSize: 11,
    color: colors.textMuted,
    fontFamily: 'monospace',
  },
  section: {
    marginBottom: 20,
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  settingLabelGroup: {
    flex: 1,
    marginRight: 10,
  },
  settingLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  settingDescription: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  settingActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chevron: {
    fontSize: 22,
    color: colors.textMuted,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  infoLabel: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  logoutBtn: {
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 40,
  },
  logoutBtnText: {
    color: colors.error,
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: colors.background,
    borderRadius: 16,
    width: '100%',
    maxHeight: '80%',
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  closeBtnText: {
    fontSize: 18,
    color: colors.textMuted,
  },
  modalBody: {
    marginVertical: 10,
  },
  modalNotice: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 14,
    lineHeight: 18,
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: colors.surface,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: colors.card,
  },
  cancelBtnText: {
    color: colors.textSecondary,
    fontWeight: '600',
  },
  saveBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
    backgroundColor: colors.primary,
  },
  saveBtnText: {
    color: colors.textWhite,
    fontWeight: 'bold',
  },
});
