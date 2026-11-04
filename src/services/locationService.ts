import { Alert, Linking, PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { LocationData } from '../labs/Lab5_ChatRealtime/types';

/**
 * Xin quyền vị trí (Location Permission)
 */
export const requestLocationPermission = async (): Promise<boolean> => {
  if (Platform.OS === 'ios') {
    Geolocation.requestAuthorization();
    return true;
  }

  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      {
        title: 'Cấp quyền Vị trí',
        message: 'Ứng dụng cần quyền vị trí để gửi tọa độ GPS hiện tại của bạn.',
        buttonNeutral: 'Hỏi lại sau',
        buttonNegative: 'Từ chối',
        buttonPositive: 'Đồng ý',
      }
    );

    if (granted === PermissionsAndroid.RESULTS.GRANTED) {
      return true;
    } else {
      Alert.alert(
        'Từ chối quyền vị trí',
        'Bạn đã từ chối quyền truy cập vị trí. Không thể lấy tọa độ hiện tại.'
      );
      return false;
    }
  } catch (err) {
    console.warn('Lỗi xin quyền vị trí:', err);
    Alert.alert('Lỗi', 'Không thể xin quyền vị trí.');
    return false;
  }
};

/**
 * Lấy tọa độ GPS hiện tại
 */
export const getCurrentCoordinates = async (): Promise<LocationData> => {
  const hasPermission = await requestLocationPermission();
  if (!hasPermission) {
    throw new Error('PERMISSION_DENIED');
  }

  return new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          addressName: `Tọa độ: ${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`,
        });
      },
      (error) => {
        console.warn('Lỗi Geolocation:', error);
        Alert.alert(
          'Không thể lấy vị trí',
          'Vui lòng bật GPS (Định vị) trên thiết bị và thử lại.'
        );
        reject(error);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000,
      }
    );
  });
};

/**
 * Mở Google Maps đúng tọa độ khi nhấn vào tin nhắn vị trí
 */
export const openGoogleMaps = (latitude: number, longitude: number, label?: string) => {
  const queryLabel = encodeURIComponent(label || 'Vị trí được chia sẻ');
  const latLng = `${latitude},${longitude}`;

  const nativeUrl = Platform.select({
    ios: `maps:0,0?q=${queryLabel}@${latLng}`,
    android: `geo:${latLng}?q=${latLng}(${queryLabel})`,
  });

  const webUrl = `https://www.google.com/maps/search/?api=1&query=${latLng}`;

  if (nativeUrl) {
    Linking.canOpenURL(nativeUrl)
      .then((supported) => {
        if (supported) {
          return Linking.openURL(nativeUrl);
        } else {
          return Linking.openURL(webUrl);
        }
      })
      .catch(() => Linking.openURL(webUrl));
  } else {
    Linking.openURL(webUrl);
  }
};

