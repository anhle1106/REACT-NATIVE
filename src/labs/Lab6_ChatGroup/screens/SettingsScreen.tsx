import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import {
  getCloudinaryConfig,
  pickImageFromCamera,
  pickImageFromLibrary,
  saveCloudinaryConfig,
  updateUserProfileData,
  uploadImageToCloudinary,
} from '../services';
import { Avatar } from '../components/Avatar';
import { colors } from '../theme/colors';

export const SettingsScreen: React.FC = () => {
  const { currentUser, userProfile, logout } = useAuth();
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [cloudName, setCloudName] = useState('');
  const [uploadPreset, setUploadPreset] = useState('');
  const [savingCloud, setSavingCloud] = useState(false);

  useEffect(() => {
    if (userProfile?.displayName) {
      setDisplayName(userProfile.displayName);
    }
  }, [userProfile?.displayName]);

  useEffect(() => {
    getCloudinaryConfig().then((cfg) => {
      setCloudName(cfg.cloudName);
      setUploadPreset(cfg.uploadPreset);
    });
  }, []);

  const handleSaveName = async () => {
    if (!currentUser || !displayName.trim()) {
      Alert.alert('Lỗi', 'Họ tên không được để trống.');
      return;
    }
    try {
      setSavingProfile(true);
      await updateUserProfileData(currentUser.uid, {
        displayName: displayName.trim(),
      });
      Alert.alert('Đã lưu', 'Tên hiển thị đã được cập nhật ở Danh bạ, Home và Chat.');
    } catch (e: any) {
      Alert.alert('Lỗi', e?.message || 'Không thể cập nhật tên.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangeAvatar = () => {
    Alert.alert('Đổi ảnh đại diện', 'Chọn nguồn ảnh', [
      {
        text: 'Chụp ảnh',
        onPress: () => processAvatarUpload('camera'),
      },
      {
        text: 'Chọn từ thư viện',
        onPress: () => processAvatarUpload('library'),
      },
      { text: 'Hủy', style: 'cancel' },
    ]);
  };

  const processAvatarUpload = async (source: 'camera' | 'library') => {
    if (!currentUser) return;
    try {
      const asset =
        source === 'camera'
          ? await pickImageFromCamera()
          : await pickImageFromLibrary();
      if (!asset?.uri) return;

      setUploadingAvatar(true);
      const secureUrl = await uploadImageToCloudinary(
        asset.uri,
        asset.fileName,
        asset.type
      );
      await updateUserProfileData(currentUser.uid, { avatar: secureUrl });
      Alert.alert('Thành công', 'Ảnh đại diện mới đã được cập nhật.');
    } catch (e: any) {
      Alert.alert('Lỗi tải ảnh đại diện', e?.message || 'Không thể tải ảnh.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveCloudinary = async () => {
    if (!cloudName.trim() || !uploadPreset.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập Cloud Name và Unsigned Upload Preset.');
      return;
    }
    try {
      setSavingCloud(true);
      await saveCloudinaryConfig({
        cloudName: cloudName.trim(),
        uploadPreset: uploadPreset.trim(),
      });
      Alert.alert('Đã lưu', 'Cấu hình Cloudinary Unsigned Preset đã được lưu.');
    } finally {
      setSavingCloud(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert('Đăng xuất', 'Bạn có muốn đăng xuất khỏi tài khoản này?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Cá nhân & Cài đặt</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Hồ sơ cá nhân (Phần C) */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Hồ sơ cá nhân</Text>
          <View style={styles.profileRow}>
            <TouchableOpacity onPress={handleChangeAvatar} disabled={uploadingAvatar}>
              <Avatar
                name={userProfile?.displayName}
                uri={userProfile?.avatar}
                size={60}
                showOnlineDot
                online
              />
            </TouchableOpacity>
            <View style={styles.profileInfo}>
              <Text style={styles.profileName}>
                {userProfile?.displayName || 'Người dùng'}
              </Text>
              <Text style={styles.profileEmail}>{userProfile?.email}</Text>
              <TouchableOpacity
                onPress={handleChangeAvatar}
                disabled={uploadingAvatar}
                style={styles.changeAvatarBtn}
              >
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Text style={styles.changeAvatarText}>Đổi ảnh đại diện</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.fieldLabel}>Họ tên hiển thị</Text>
          <View style={styles.inlineRow}>
            <TextInput
              style={styles.input}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Nhập họ tên"
              placeholderTextColor="#9CA3AF"
            />
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleSaveName}
              disabled={savingProfile}
            >
              <Text style={styles.primaryBtnText}>
                {savingProfile ? '...' : 'Lưu'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Cấu hình Cloudinary Unsigned Upload Preset */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Cloudinary (Unsigned Upload)</Text>
          <Text style={styles.helperText}>
            Chỉ dùng Cloud Name và Unsigned Upload Preset. Không nhập API Secret.
          </Text>

          <Text style={styles.fieldLabel}>Cloud Name</Text>
          <TextInput
            style={styles.inputFull}
            value={cloudName}
            onChangeText={setCloudName}
            autoCapitalize="none"
            placeholder="Ví dụ: dxyz123abc"
            placeholderTextColor="#9CA3AF"
          />

          <Text style={styles.fieldLabel}>Unsigned Upload Preset</Text>
          <TextInput
            style={styles.inputFull}
            value={uploadPreset}
            onChangeText={setUploadPreset}
            autoCapitalize="none"
            placeholder="Ví dụ: chat_unsigned"
            placeholderTextColor="#9CA3AF"
          />

          <TouchableOpacity
            style={[styles.primaryBtn, styles.fullBtn]}
            onPress={handleSaveCloudinary}
            disabled={savingCloud}
          >
            <Text style={styles.primaryBtnText}>
              {savingCloud ? 'Đang lưu...' : 'Lưu cấu hình Cloudinary'}
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout}>
          <Text style={styles.logoutBtnText}>Đăng xuất</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  header: {
    height: 54,
    paddingHorizontal: 16,
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  content: {
    padding: 14,
    gap: 14,
  },
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E5E7EB',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },
  helperText: {
    fontSize: 12.5,
    color: '#6B7280',
    marginBottom: 10,
    lineHeight: 18,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    gap: 14,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  profileEmail: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  changeAvatarBtn: {
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  changeAvatarText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 6,
    marginTop: 6,
  },
  inlineRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 10,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },
  inputFull: {
    height: 40,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 10,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
  },
  primaryBtn: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 6,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullBtn: {
    marginTop: 6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  logoutBtn: {
    height: 44,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  logoutBtnText: {
    color: '#DC2626',
    fontSize: 14.5,
    fontWeight: '600',
  },
});
