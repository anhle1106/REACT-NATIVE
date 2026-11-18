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

// Cáº¥u hÃ¬nh máº·c Ä‘á»‹nh â€” chá»‰ dÃ¹ng Unsigned Upload Preset (tuyá»‡t Ä‘á»‘i KHÃ”NG lÆ°u API Secret)
export const DEFAULT_CLOUDINARY_CONFIG: CloudinaryConfig = {
  cloudName: 'YOUR_CLOUD_NAME',
  uploadPreset: 'YOUR_UNSIGNED_PRESET',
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
 * Xin quyá»n Camera trÃªn Android trÆ°á»›c khi chá»¥p áº£nh
 */
const requestCameraPermission = async (): Promise<boolean> => {
  if (Platform.OS !== 'android') return true;
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.CAMERA,
      {
        title: 'Quyá»n truy cáº­p Camera',
        message: 'á»¨ng dá»¥ng cáº§n quyá»n sá»­ dá»¥ng mÃ¡y áº£nh Ä‘á»ƒ chá»¥p vÃ  gá»­i hÃ¬nh áº£nh.',
        buttonNeutral: 'Há»i láº¡i sau',
        buttonNegative: 'Tá»« chá»‘i',
        buttonPositive: 'Äá»“ng Ã½',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
};

const PICKER_COMMON_OPTIONS: CameraOptions & ImageLibraryOptions = {
  mediaType: 'photo',
  // Thu nhá» áº£nh cáº¡nh dÃ i <= 1024px trÆ°á»›c khi upload theo yÃªu cáº§u Ä‘á» bÃ i
  maxWidth: 1024,
  maxHeight: 1024,
  quality: 0.8,
  selectionLimit: 1,
};

/**
 * Chá»¥p áº£nh báº±ng camera (cÃ³ xin quyá»n, bÃ¡o lá»—i rÃµ náº¿u bá»‹ tá»« chá»‘i)
 */
export const pickImageFromCamera = async (): Promise<Asset | null> => {
  const hasPermission = await requestCameraPermission();
  if (!hasPermission) {
    Alert.alert(
      'KhÃ´ng cÃ³ quyá»n Camera',
      'Báº¡n Ä‘Ã£ tá»« chá»‘i quyá»n sá»­ dá»¥ng mÃ¡y áº£nh. Vui lÃ²ng cáº¥p quyá»n trong CÃ i Ä‘áº·t thiáº¿t bá»‹ Ä‘á»ƒ chá»¥p áº£nh.'
    );
    return null;
  }

  const res = await launchCamera(PICKER_COMMON_OPTIONS);
  if (res.didCancel) return null;
  if (res.errorCode) {
    if (res.errorCode === 'permission') {
      Alert.alert('KhÃ´ng cÃ³ quyá»n Camera', 'Vui lÃ²ng cáº¥p quyá»n camera trong CÃ i Ä‘áº·t.');
    } else if (res.errorCode === 'camera_unavailable') {
      Alert.alert('Lá»—i Camera', 'Thiáº¿t bá»‹ hoáº·c mÃ¡y áº£o hiá»‡n khÃ´ng há»— trá»£ camera.');
    } else {
      Alert.alert('Lá»—i chá»¥p áº£nh', res.errorMessage || 'KhÃ´ng thá»ƒ má»Ÿ camera.');
    }
    return null;
  }
  return res.assets && res.assets.length > 0 ? res.assets[0] : null;
};

/**
 * Chá»n áº£nh tá»« thÆ° viá»‡n áº£nh (tá»± thu nhá» cáº¡nh dÃ i <= 1024px)
 */
export const pickImageFromLibrary = async (): Promise<Asset | null> => {
  const res = await launchImageLibrary(PICKER_COMMON_OPTIONS);
  if (res.didCancel) return null;
  if (res.errorCode) {
    Alert.alert('Lá»—i thÆ° viá»‡n áº£nh', res.errorMessage || 'KhÃ´ng thá»ƒ má»Ÿ thÆ° viá»‡n áº£nh.');
    return null;
  }
  return res.assets && res.assets.length > 0 ? res.assets[0] : null;
};

/**
 * Táº£i áº£nh lÃªn Cloudinary báº±ng Unsigned Upload Preset (KHÃ”NG cÃ³ API secret)
 * Tráº£ vá» secure_url Ä‘á»ƒ lÆ°u vÃ o Firebase Realtime Database
 */
export const uploadImageToCloudinary = async (
  uri: string,
  fileName?: string,
  mimeType?: string
): Promise<string> => {
  const config = await getCloudinaryConfig();
  if (!isCloudinaryConfigured(config)) {
    throw new Error(
      'ChÆ°a cáº¥u hÃ¬nh Cloudinary (Cloud Name & Unsigned Upload Preset) trong tab CÃ i Ä‘áº·t.'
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
      data?.error?.message || `Upload Cloudinary tháº¥t báº¡i (HTTP ${response.status})`
    );
  }

  return data.secure_url as string;
};
