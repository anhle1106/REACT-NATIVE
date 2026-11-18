import { Alert, PermissionsAndroid, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Asset,
  ImageLibraryOptions,
  CameraOptions,
  launchCamera,
  launchImageLibrary,
} from 'react-native-image-picker';
import { CloudinaryConfig } from '../labs/Lab6_ChatGroup/types';

const CLOUDINARY_CONFIG_KEY = '@lab6_cloudinary_config';

// Cấu hình mặc định — chỉ dùng Unsigned Upload Preset (tuyệt đối KHÔNG lưu API Secret)
export const DEFAULT_CLOUDINARY_CONFIG: CloudinaryConfig = {
  cloudName: 'ttpxj0hb',
  uploadPreset: 'lab6_unsigned',
};

export const getCloudinaryConfig = async (): Promise<CloudinaryConfig> => {
  try {
    const raw = await AsyncStorage.getItem(CLOUDINARY_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.cloudName && parsed?.uploadPreset) {
        return parsed;
      }
    }
  } catch {
    // fallback default
  }
  return DEFAULT_CLOUDINARY_CONFIG;
};

export const saveCloudinaryConfig = async (
  config: CloudinaryConfig
): Promise<void> => {
  await AsyncStorage.setItem(
    CLOUDINARY_CONFIG_KEY,
    JSON.stringify({
      cloudName: config.cloudName.trim(),
      uploadPreset: config.uploadPreset.trim(),
    })
  );
};

export const isCloudinaryConfigured = (config: CloudinaryConfig): boolean => {
  return (
    Boolean(config.cloudName) &&
    Boolean(config.uploadPreset) &&
    config.cloudName !== 'YOUR_CLOUD_NAME' &&
    config.uploadPreset !== 'YOUR_UNSIGNED_PRESET'
  );
};

/**
 * Xin quyền Camera trên Android trước khi chụp ảnh
 */
const requestCameraPermission = async (): Promise<boolean> => {
  if (Platform.OS !== 'android') return true;
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.CAMERA,
      {
        title: 'Quyền truy cập Camera',
        message: 'Ứng dụng cần quyền sử dụng máy ảnh để chụp và gửi hình ảnh.',
        buttonNeutral: 'Hỏi lại sau',
        buttonNegative: 'Từ chối',
        buttonPositive: 'Đồng ý',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
};

const PICKER_COMMON_OPTIONS: CameraOptions & ImageLibraryOptions = {
  mediaType: 'photo',
  // Thu nhỏ ảnh cạnh dài <= 1024px trước khi upload theo yêu cầu đề bài
  maxWidth: 1024,
  maxHeight: 1024,
  quality: 0.8,
  selectionLimit: 1,
};

/**
 * Chụp ảnh bằng camera (có xin quyền, báo lỗi rõ nếu bị từ chối)
 */
export const pickImageFromCamera = async (): Promise<Asset | null> => {
  const hasPermission = await requestCameraPermission();
  if (!hasPermission) {
    Alert.alert(
      'Không có quyền Camera',
      'Bạn đã từ chối quyền sử dụng máy ảnh. Vui lòng cấp quyền trong Cài đặt thiết bị để chụp ảnh.'
    );
    return null;
  }

  const res = await launchCamera(PICKER_COMMON_OPTIONS);
  if (res.didCancel) return null;
  if (res.errorCode) {
    if (res.errorCode === 'permission') {
      Alert.alert('Không có quyền Camera', 'Vui lòng cấp quyền camera trong Cài đặt.');
    } else if (res.errorCode === 'camera_unavailable') {
      Alert.alert('Lỗi Camera', 'Thiết bị hoặc máy ảo hiện không hỗ trợ camera.');
    } else {
      Alert.alert('Lỗi chụp ảnh', res.errorMessage || 'Không thể mở camera.');
    }
    return null;
  }
  return res.assets && res.assets.length > 0 ? res.assets[0] : null;
};

/**
 * Chọn ảnh từ thư viện ảnh (tự thu nhỏ cạnh dài <= 1024px)
 */
export const pickImageFromLibrary = async (): Promise<Asset | null> => {
  const res = await launchImageLibrary(PICKER_COMMON_OPTIONS);
  if (res.didCancel) return null;
  if (res.errorCode) {
    Alert.alert('Lỗi thư viện ảnh', res.errorMessage || 'Không thể mở thư viện ảnh.');
    return null;
  }
  return res.assets && res.assets.length > 0 ? res.assets[0] : null;
};

/**
 * Tải ảnh lên Cloudinary bằng Unsigned Upload Preset (KHÔNG có API secret)
 * Trả về secure_url để lưu vào Firebase Realtime Database
 */
export const uploadImageToCloudinary = async (
  uri: string,
  fileName?: string,
  mimeType?: string
): Promise<string> => {
  const config = await getCloudinaryConfig();
  if (!isCloudinaryConfigured(config)) {
    throw new Error(
      'Chưa cấu hình Cloudinary (Cloud Name & Unsigned Upload Preset) trong tab Cài đặt.'
    );
  }

  const formData = new FormData();
  formData.append('file', {
    uri,
    type: mimeType || 'image/jpeg',
    name: fileName || `chat_${Date.now()}.jpg`,
  } as any);
  formData.append('upload_preset', config.uploadPreset);

  const endpoint = `https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`;
  const response = await fetch(endpoint, {
    method: 'POST',
    body: formData,
  });

  const data = await response.json();
  if (!response.ok || !data?.secure_url) {
    throw new Error(
      data?.error?.message || `Upload Cloudinary thất bại (HTTP ${response.status})`
    );
  }

  return data.secure_url as string;
};
