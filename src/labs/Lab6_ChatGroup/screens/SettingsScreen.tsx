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
      Alert.alert('Lá»—i', 'Há» tÃªn khÃ´ng Ä‘Æ°á»£c Ä‘á»ƒ trá»‘ng.');
      return;
    }
    try {
      setSavingProfile(true);
      await updateUserProfileData(currentUser.uid, {
        displayName: displayName.trim(),
      });
      Alert.alert('ÄÃ£ lÆ°u', 'TÃªn hiá»ƒn thá»‹ Ä‘Ã£ Ä‘Æ°á»£c cáº­p nháº­t á»Ÿ Danh báº¡, Home vÃ  Chat.');
    } catch (e: any) {
      Alert.alert('Lá»—i', e?.message || 'KhÃ´ng thá»ƒ cáº­p nháº­t tÃªn.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangeAvatar = () => {
    Alert.alert('Äá»•i áº£nh Ä‘áº¡i diá»‡n', 'Chá»n nguá»“n áº£nh', [
      {
        text: 'Chá»¥p áº£nh',
        onPress: () => processAvatarUpload('camera'),
      },
      {
        text: 'Chá»n tá»« thÆ° viá»‡n',
        onPress: () => processAvatarUpload('library'),
      },
      { text: 'Há»§y', style: 'cancel' },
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
      Alert.alert('ThÃ nh cÃ´ng', 'áº¢nh Ä‘áº¡i diá»‡n má»›i Ä‘Ã£ Ä‘Æ°á»£c cáº­p nháº­t.');
    } catch (e: any) {
      Alert.alert('Lá»—i táº£i áº£nh Ä‘áº¡i diá»‡n', e?.message || 'KhÃ´ng thá»ƒ táº£i áº£nh.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveCloudinary = async () => {
    if (!cloudName.trim() || !uploadPreset.trim()) {
      Alert.alert('Thiáº¿u thÃ´ng tin', 'Vui lÃ²ng nháº­p Cloud Name vÃ  Unsigned Upload Preset.');
      return;
    }
    try {
      setSavingCloud(true);
      await saveCloudinaryConfig({
        cloudName: cloudName.trim(),
        uploadPreset: uploadPreset.trim(),
      });
      Alert.alert('ÄÃ£ lÆ°u', 'Cáº¥u hÃ¬nh Cloudinary Unsigned Preset Ä‘Ã£ Ä‘Æ°á»£c lÆ°u.');
    } finally {
      setSavingCloud(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert('ÄÄƒng xuáº¥t', 'Báº¡n cÃ³ muá»‘n Ä‘Äƒng xuáº¥t khá»i tÃ i khoáº£n nÃ y?', [
      { text: 'Há»§y', style: 'cancel' },
      { text: 'ÄÄƒng xuáº¥t', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>CÃ¡ nhÃ¢n & CÃ i Ä‘áº·t</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Há»“ sÆ¡ cÃ¡ nhÃ¢n (Pháº§n C) */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Há»“ sÆ¡ cÃ¡ nhÃ¢n</Text>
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
                {userProfile?.displayName || 'NgÆ°á»i dÃ¹ng'}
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
                  <Text style={styles.changeAvatarText}>Äá»•i áº£nh Ä‘áº¡i diá»‡n</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.fieldLabel}>Há» tÃªn hiá»ƒn thá»‹</Text>
          <View style={styles.inlineRow}>
            <TextInput
              style={styles.input}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Nháº­p há» tÃªn"
              placeholderTextColor="#9CA3AF"
            />
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleSaveName}
              disabled={savingProfile}
            >
              <Text style={styles.primaryBtnText}>
                {savingProfile ? '...' : 'LÆ°u'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Cáº¥u hÃ¬nh Cloudinary Unsigned Upload Preset */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Cloudinary (Unsigned Upload)</Text>
          <Text style={styles.helperText}>
            Chá»‰ dÃ¹ng Cloud Name vÃ  Unsigned Upload Preset. KhÃ´ng nháº­p API Secret.
          </Text>

          <Text style={styles.fieldLabel}>Cloud Name</Text>
          <TextInput
            style={styles.inputFull}
            value={cloudName}
            onChangeText={setCloudName}
            autoCapitalize="none"
            placeholder="VÃ­ dá»¥: dxyz123abc"
            placeholderTextColor="#9CA3AF"
          />

          <Text style={styles.fieldLabel}>Unsigned Upload Preset</Text>
          <TextInput
            style={styles.inputFull}
            value={uploadPreset}
            onChangeText={setUploadPreset}
            autoCapitalize="none"
            placeholder="VÃ­ dá»¥: chat_unsigned"
            placeholderTextColor="#9CA3AF"
          />

          <TouchableOpacity
            style={[styles.primaryBtn, styles.fullBtn]}
            onPress={handleSaveCloudinary}
            disabled={savingCloud}
          >
            <Text style={styles.primaryBtnText}>
              {savingCloud ? 'Äang lÆ°u...' : 'LÆ°u cáº¥u hÃ¬nh Cloudinary'}
            </Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout}>
          <Text style={styles.logoutBtnText}>ÄÄƒng xuáº¥t</Text>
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
