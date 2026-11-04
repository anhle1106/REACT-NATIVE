import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import {
  getChatId,
  getCurrentCoordinates,
  listenMessages,
  listenUserProfile,
  markConversationAsRead,
  openGoogleMaps,
  sendLocationMessage,
  sendMessage,
} from '../../../services';
import { ChatMessage, UserProfile } from '../types';
import { colors } from '../theme/colors';
import {
  formatLastSeen,
  formatMessageTime,
  getAvatarColor,
  getInitials,
} from '../utils/timeUtils';

interface ChatScreenProps {
  route: {
    params: {
      user: UserProfile;
    };
  };
  navigation: any;
}

export const ChatScreen: React.FC<ChatScreenProps> = ({ route, navigation }) => {
  const { user: initialPartner } = route.params;
  const { currentUser, userProfile } = useAuth();

  const [partner, setPartner] = useState<UserProfile>(initialPartner);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sendingLocation, setSendingLocation] = useState(false);
  const [loading, setLoading] = useState(true);

  const flatListRef = useRef<FlatList>(null);

  // 1. Lắng nghe trạng thái online/offline thời gian thực của người đang chat (hiển thị trên Header)
  useEffect(() => {
    const unsubscribePartner = listenUserProfile(
      initialPartner.uid,
      (updated: UserProfile | null) => {
        if (updated) {
          setPartner(updated);
        }
      }
    );

    return () => {
      unsubscribePartner();
    };
  }, [initialPartner.uid]);

  // 2. Lắng nghe tin nhắn thời gian thực của cuộc trò chuyện 1-1
  // Cleanup trong useEffect để tin nhắn không bị hiện lặp lại
  useEffect(() => {
    if (!currentUser) return;

    const chatId = getChatId(currentUser.uid, partner.uid);

    // Đánh dấu đã đọc khi mở màn hình
    markConversationAsRead(currentUser.uid, partner.uid);

    const unsubscribeMessages = listenMessages(
      chatId,
      (updatedMessages: ChatMessage[]) => {
        setMessages(updatedMessages);
        setLoading(false);
        // Tự động cuộn xuống tin mới nhất
        setTimeout(() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }, 100);
      }
    );

    return () => {
      // HỦY LẮNG NGHE ĐỂ TRÁNH TRÙNG LẶP TIN NHẮN THEO YÊU CẦU MỤC 6
      unsubscribeMessages();
      if (currentUser) {
        markConversationAsRead(currentUser.uid, partner.uid);
      }
    };
  }, [currentUser, partner.uid]);

  // 3. Xử lý gửi tin nhắn văn bản (Không cho gửi tin rỗng)
  const handleSendText = async () => {
    if (!inputText.trim() || !currentUser || !userProfile) return;
    const textToSend = inputText;
    setInputText('');

    try {
      await sendMessage(userProfile, partner, textToSend);
    } catch (e: any) {
      console.warn('Lỗi gửi tin nhắn:', e);
      Alert.alert('Lỗi', 'Không thể gửi tin nhắn. Vui lòng thử lại!');
    }
  };

  // 4. Xử lý gửi tin nhắn vị trí GPS (Nút 📍)
  const handleSendLocation = async () => {
    if (!currentUser || !userProfile) return;

    try {
      setSendingLocation(true);
      const coords = await getCurrentCoordinates();
      await sendLocationMessage(userProfile, partner, coords);
    } catch (err: any) {
      if (err.message !== 'PERMISSION_DENIED') {
        Alert.alert('Lỗi vị trí', 'Không thể lấy tọa độ hiện tại. Vui lòng bật GPS.');
      }
    } finally {
      setSendingLocation(false);
    }
  };

  // 5. Render từng tin nhắn (Phân biệt tin mình bên phải, tin người kia bên trái, tin thường và vị trí)
  const renderMessageItem = ({ item }: { item: ChatMessage }) => {
    const isMe = item.senderId === currentUser?.uid;

    if (item.type === 'location' && item.location) {
      // Tin nhắn Vị trí hiển thị khác tin thường (có nút bấm mở Google Maps)
      return (
        <View
          style={[
            styles.messageRow,
            isMe ? styles.myMessageRow : styles.theirMessageRow,
          ]}
        >
          <View
            style={[
              styles.locationBubble,
              isMe ? styles.myLocationBubble : styles.theirLocationBubble,
            ]}
          >
            <View style={styles.locationHeaderRow}>
              <Text style={styles.locationIcon}>📍</Text>
              <Text
                style={[
                  styles.locationTitle,
                  isMe ? styles.myMessageText : styles.theirMessageText,
                ]}
              >
                Vị trí được chia sẻ
              </Text>
            </View>

            <Text
              style={[
                styles.locationCoordText,
                isMe ? styles.myMessageTextSub : styles.theirMessageTextSub,
              ]}
            >
              Vĩ độ: {item.location.latitude.toFixed(5)}
              {'\n'}Kinh độ: {item.location.longitude.toFixed(5)}
            </Text>

            <TouchableOpacity
              style={[
                styles.openMapBtn,
                isMe ? styles.myOpenMapBtn : styles.theirOpenMapBtn,
              ]}
              onPress={() =>
                openGoogleMaps(
                  item.location!.latitude,
                  item.location!.longitude,
                  `Vị trí của ${isMe ? 'bạn' : partner.displayName}`
                )
              }
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.openMapBtnText,
                  isMe ? styles.myOpenMapBtnText : styles.theirOpenMapBtnText,
                ]}
              >
                🗺️ Mở Google Maps
              </Text>
            </TouchableOpacity>

            <Text
              style={[
                styles.messageTime,
                isMe ? styles.myMessageTime : styles.theirMessageTime,
              ]}
            >
              {formatMessageTime(item.timestamp)}
            </Text>
          </View>
        </View>
      );
    }

    // Tin nhắn văn bản thông thường
    return (
      <View
        style={[
          styles.messageRow,
          isMe ? styles.myMessageRow : styles.theirMessageRow,
        ]}
      >
        <View
          style={[
            styles.messageBubble,
            isMe ? styles.myMessageBubble : styles.theirMessageBubble,
          ]}
        >
          <Text
            style={[
              styles.messageText,
              isMe ? styles.myMessageText : styles.theirMessageText,
            ]}
          >
            {item.text}
          </Text>
          <Text
            style={[
              styles.messageTime,
              isMe ? styles.myMessageTime : styles.theirMessageTime,
            ]}
          >
            {formatMessageTime(item.timestamp)}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header hiển thị tên và trạng thái online của người đang chat */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backBtnText}>‹</Text>
        </TouchableOpacity>

        <View style={styles.headerPartnerInfo}>
          <View style={styles.headerAvatarWrapper}>
            <View
              style={[
                styles.headerAvatar,
                { backgroundColor: getAvatarColor(partner.displayName) },
              ]}
            >
              <Text style={styles.headerAvatarText}>
                {getInitials(partner.displayName)}
              </Text>
            </View>
            <View
              style={[
                styles.headerOnlineDot,
                {
                  backgroundColor: partner.online
                    ? colors.online
                    : colors.offline,
                },
              ]}
            />
          </View>

          <View style={styles.headerTextWrapper}>
            <Text style={styles.partnerName} numberOfLines={1}>
              {partner.displayName}
            </Text>
            <Text
              style={[
                styles.partnerStatus,
                partner.online && styles.partnerStatusOnline,
              ]}
            >
              {formatLastSeen(partner.online, partner.lastSeen)}
            </Text>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        style={styles.container}
      >
        {/* Danh sách tin nhắn */}
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Đang tải tin nhắn...</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessageItem}
            contentContainerStyle={styles.messageList}
            onContentSizeChange={() =>
              flatListRef.current?.scrollToEnd({ animated: true })
            }
            onLayout={() => flatListRef.current?.scrollToEnd({ animated: true })}
            ListEmptyComponent={
              <View style={styles.emptyMessagesContainer}>
                <Text style={styles.emptyMessagesIcon}>👋</Text>
                <Text style={styles.emptyMessagesTitle}>
                  Hãy gửi lời chào đến {partner.displayName}!
                </Text>
                <Text style={styles.emptyMessagesSubtitle}>
                  Tin nhắn sẽ được gửi theo thời gian thực tới đối phương.
                </Text>
              </View>
            }
          />
        )}

        {/* Khung nhập tin nhắn */}
        <View style={styles.inputContainer}>
          {/* Nút 📍 Gửi vị trí GPS */}
          <TouchableOpacity
            style={styles.locationBtn}
            onPress={handleSendLocation}
            disabled={sendingLocation}
            activeOpacity={0.7}
          >
            {sendingLocation ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={styles.locationBtnText}>📍</Text>
            )}
          </TouchableOpacity>

          {/* Ô nhập nội dung */}
          <TextInput
            style={styles.chatInput}
            placeholder="Nhập tin nhắn..."
            placeholderTextColor={colors.textMuted}
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={1000}
          />

          {/* Nút Gửi */}
          <TouchableOpacity
            style={[
              styles.sendBtn,
              !inputText.trim() && styles.sendBtnDisabled,
            ]}
            onPress={handleSendText}
            disabled={!inputText.trim()}
            activeOpacity={0.7}
          >
            <Text style={styles.sendBtnText}>Gửi</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  backBtnText: {
    fontSize: 32,
    color: colors.primary,
    fontWeight: '300',
    marginTop: -4,
  },
  headerPartnerInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 4,
  },
  headerAvatarWrapper: {
    position: 'relative',
    marginRight: 10,
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerAvatarText: {
    color: colors.textWhite,
    fontSize: 14,
    fontWeight: 'bold',
  },
  headerOnlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 2,
    borderColor: colors.background,
  },
  headerTextWrapper: {
    flex: 1,
  },
  partnerName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  partnerStatus: {
    fontSize: 11,
    color: colors.textMuted,
  },
  partnerStatusOnline: {
    color: colors.online,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  messageList: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  emptyMessagesContainer: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyMessagesIcon: {
    fontSize: 48,
    marginBottom: 8,
  },
  emptyMessagesTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginBottom: 4,
    textAlign: 'center',
  },
  emptyMessagesSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  messageRow: {
    marginVertical: 4,
    flexDirection: 'row',
  },
  myMessageRow: {
    justifyContent: 'flex-end',
  },
  theirMessageRow: {
    justifyContent: 'flex-start',
  },
  messageBubble: {
    maxWidth: '75%',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 18,
  },
  myMessageBubble: {
    backgroundColor: colors.myMessageBg,
    borderBottomRightRadius: 3,
  },
  theirMessageBubble: {
    backgroundColor: colors.theirMessageBg,
    borderBottomLeftRadius: 3,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  myMessageText: {
    color: colors.myMessageText,
  },
  theirMessageText: {
    color: colors.theirMessageText,
  },
  myMessageTextSub: {
    color: 'rgba(255, 255, 255, 0.85)',
  },
  theirMessageTextSub: {
    color: colors.textSecondary,
  },
  messageTime: {
    fontSize: 10,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  myMessageTime: {
    color: 'rgba(255, 255, 255, 0.75)',
  },
  theirMessageTime: {
    color: colors.textMuted,
  },
  locationBubble: {
    maxWidth: '82%',
    padding: 12,
    borderRadius: 16,
  },
  myLocationBubble: {
    backgroundColor: colors.myMessageBg,
    borderBottomRightRadius: 3,
  },
  theirLocationBubble: {
    backgroundColor: colors.theirMessageBg,
    borderBottomLeftRadius: 3,
  },
  locationHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  locationIcon: {
    fontSize: 20,
  },
  locationTitle: {
    fontSize: 15,
    fontWeight: 'bold',
  },
  locationCoordText: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 8,
  },
  openMapBtn: {
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  myOpenMapBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  theirOpenMapBtn: {
    backgroundColor: colors.primary,
  },
  openMapBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
  },
  myOpenMapBtnText: {
    color: colors.textWhite,
  },
  theirOpenMapBtnText: {
    color: colors.textWhite,
  },
  inputContainer: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    alignItems: 'flex-end',
    gap: 8,
  },
  locationBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  locationBtnText: {
    fontSize: 22,
  },
  chatInput: {
    flex: 1,
    backgroundColor: colors.inputBg,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 15,
    maxHeight: 100,
    color: colors.textPrimary,
  },
  sendBtn: {
    backgroundColor: colors.primary,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: '#CBD5E1',
  },
  sendBtnText: {
    color: colors.textWhite,
    fontSize: 15,
    fontWeight: 'bold',
  },
});
