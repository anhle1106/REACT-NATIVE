import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import {
  getCurrentCoordinates,
  listenConversationMeta,
  listenLatestMessages,
  listenReadStatus,
  listenTypingUsers,
  listenUserProfile,
  listenUsersMap,
  loadOlderMessages,
  markConversationAsRead,
  pickImageFromCamera,
  pickImageFromLibrary,
  recallMessage,
  sendChatMessage,
  setActiveConversationId,
  setTypingStatus,
  setUserActiveConversation,
  toggleMessageReaction,
  uploadImageToCloudinary,
} from '../services';
import {
  ChatMessage,
  ConversationMeta,
  REACTION_EMOJIS,
  ReplyPreview,
  RootStackParamList,
  UserProfile,
} from '../types';
import { Avatar } from '../components/Avatar';
import { colors } from '../theme/colors';
import { formatLastSeen, formatMessageTime } from '../utils/timeUtils';

type ChatRouteProp = RouteProp<RootStackParamList, 'Chat'>;
type NavProp = NativeStackNavigationProp<RootStackParamList>;

const PAGE_SIZE = 20;

export const ChatScreen: React.FC = () => {
  const route = useRoute<ChatRouteProp>();
  const navigation = useNavigation<NavProp>();
  const { convId, type: initialType, title: initialTitle, otherUser: initialOther } =
    route.params;

  const { currentUser, userProfile } = useAuth();
  const myUid = currentUser?.uid || '';

  const [convMeta, setConvMeta] = useState<ConversationMeta | null>(null);
  const [otherUser, setOtherUser] = useState<UserProfile | null>(initialOther || null);
  const [usersMap, setUsersMap] = useState<Record<string, UserProfile>>({});

  // Tin nhắn: olderMessages (phân trang cũ hơn) + latestMessages (realtime 20 tin mới) + pendingUploads (ảnh đang tải/lỗi)
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [latestMessages, setLatestMessages] = useState<ChatMessage[]>([]);
  const [pendingUploads, setPendingUploads] = useState<ChatMessage[]>([]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);

  const [typingUids, setTypingUids] = useState<string[]>([]);
  const [readStatusMap, setReadStatusMap] = useState<Record<string, number>>({});

  const [inputText, setInputText] = useState('');
  const [sendingLocation, setSendingLocation] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ReplyPreview | null>(null);

  // Action sheet khi nhấn giữ tin nhắn
  const [selectedMsg, setSelectedMsg] = useState<ChatMessage | null>(null);
  // Xem ảnh toàn màn hình
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Phần C: Tìm kiếm tin nhắn trong cuộc trò chuyện
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  const flatListRef = useRef<FlatList<ChatMessage>>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const initialScrollDoneRef = useRef(false);

  const convType = convMeta?.type || initialType;
  const isGroup = convType === 'group';

  const memberUids = useMemo(() => {
    if (convMeta?.members && Object.keys(convMeta.members).length > 0) {
      return Object.keys(convMeta.members);
    }
    if (otherUser?.uid && myUid) {
      return [myUid, otherUser.uid];
    }
    return myUid ? [myUid] : [];
  }, [convMeta?.members, otherUser?.uid, myUid]);

  // Gộp & khử trùng tin nhắn theo thứ tự cũ -> mới
  const allMessages = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    olderMessages.forEach((m) => map.set(m.id, m));
    latestMessages.forEach((m) => map.set(m.id, m));
    const sorted = Array.from(map.values()).sort((a, b) =>
      a.id.localeCompare(b.id)
    );
    return [...sorted, ...pendingUploads];
  }, [olderMessages, latestMessages, pendingUploads]);

  // Kết quả tìm kiếm (Phần C)
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allMessages.filter(
      (m) => !m.recalled && m.text && m.text.toLowerCase().includes(q)
    );
  }, [allMessages, searchQuery]);

  // 1. Đăng ký activeConv + đánh dấu đã đọc + tất cả listener realtime (hủy toàn bộ trong cleanup)
  useEffect(() => {
    if (!myUid || !convId) return;

    setActiveConversationId(convId);
    setUserActiveConversation(myUid, convId).catch(() => {});
    markConversationAsRead(convId, myUid).catch(() => {});

    const unsubMeta = listenConversationMeta(convId, (meta) => {
      setConvMeta(meta);
    });

    const unsubUsers = listenUsersMap(setUsersMap);

    const unsubMessages = listenLatestMessages(convId, PAGE_SIZE, (msgs) => {
      setLatestMessages(msgs);
      if (msgs.length < PAGE_SIZE) {
        setHasMoreOlder(false);
      }
      markConversationAsRead(convId, myUid).catch(() => {});
    });

    const unsubTyping = listenTypingUsers(convId, myUid, setTypingUids);
    const unsubRead = listenReadStatus(convId, setReadStatusMap);

    return () => {
      setActiveConversationId(null);
      setUserActiveConversation(myUid, null).catch(() => {});
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
      if (isTypingRef.current) {
        isTypingRef.current = false;
        setTypingStatus(convId, myUid, false).catch(() => {});
      }
      unsubMeta();
      unsubUsers();
      unsubMessages();
      unsubTyping();
      unsubRead();
    };
  }, [convId, myUid]);

  // Lắng nghe profile đối phương cho chat 1-1 (để cập nhật online / "Hoạt động X phút trước" / avatar)
  const directOtherUid = useMemo(() => {
    if (isGroup) return '';
    if (initialOther?.uid) return initialOther.uid;
    return memberUids.find((u) => u !== myUid) || '';
  }, [isGroup, initialOther?.uid, memberUids, myUid]);

  useEffect(() => {
    if (!directOtherUid || isGroup) return;
    const unsub = listenUserProfile(directOtherUid, (profile) => {
      if (profile) setOtherUser(profile);
    });
    return () => {
      unsub();
    };
  }, [directOtherUid, isGroup]);

  // Cuộn xuống cuối khi vừa mở cuộc trò chuyện
  useEffect(() => {
    if (latestMessages.length > 0 && !initialScrollDoneRef.current) {
      initialScrollDoneRef.current = true;
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: false });
      }, 80);
    }
  }, [latestMessages.length]);

  // Tải thêm 20 tin nhắn cũ hơn khi kéo lên đầu danh sách (không bị nhảy vị trí)
  const handleLoadOlder = useCallback(async () => {
    if (loadingOlder || !hasMoreOlder || allMessages.length === 0) return;
    const oldest = allMessages[0];
    if (!oldest || oldest.uploadStatus) return;

    try {
      setLoadingOlder(true);
      const older = await loadOlderMessages(convId, oldest.id, PAGE_SIZE);
      if (older.length < PAGE_SIZE) {
        setHasMoreOlder(false);
      }
      if (older.length > 0) {
        setOlderMessages((prev) => [...older, ...prev]);
      }
    } finally {
      setLoadingOlder(false);
    }
  }, [loadingOlder, hasMoreOlder, allMessages, convId]);

  // Xử lý gõ phím -> bật typing và tự tắt sau 3 giây không gõ
  const handleInputChange = (val: string) => {
    setInputText(val);
    if (!myUid) return;

    if (val.trim().length > 0) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        setTypingStatus(convId, myUid, true).catch(() => {});
      }
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
      typingTimerRef.current = setTimeout(() => {
        isTypingRef.current = false;
        setTypingStatus(convId, myUid, false).catch(() => {});
      }, 3000);
    } else if (isTypingRef.current) {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      isTypingRef.current = false;
      setTypingStatus(convId, myUid, false).catch(() => {});
    }
  };

  const stopTypingImmediately = () => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (isTypingRef.current && myUid) {
      isTypingRef.current = false;
      setTypingStatus(convId, myUid, false).catch(() => {});
    }
  };

  // Gửi tin nhắn văn bản
  const handleSendText = async () => {
    if (!userProfile || !inputText.trim()) return;
    const textToSend = inputText.trim();
    const replyData = replyingTo || undefined;

    setInputText('');
    setReplyingTo(null);
    stopTypingImmediately();

    try {
      await sendChatMessage({
        convId,
        sender: userProfile,
        memberUids,
        convType,
        convName: convMeta?.name || initialTitle,
        type: 'text',
        text: textToSend,
        replyTo: replyData,
      });
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (e: any) {
      Alert.alert('Gửi thất bại', e?.message || 'Không thể gửi tin nhắn.');
    }
  };

  // Gửi tin nhắn vị trí GPS
  const handleSendLocation = async () => {
    if (!userProfile || sendingLocation) return;
    try {
      setSendingLocation(true);
      const loc = await getCurrentCoordinates();
      if (!loc) return;
      await sendChatMessage({
        convId,
        sender: userProfile,
        memberUids,
        convType,
        convName: convMeta?.name || initialTitle,
        type: 'location',
        location: loc,
      });
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (e: any) {
      Alert.alert('Lỗi vị trí', e?.message || 'Không thể gửi vị trí.');
    } finally {
      setSendingLocation(false);
    }
  };

  // Upload & gửi ảnh (có bong bóng loading và nút Thử lại nếu lỗi)
  const uploadAndSendImage = async (
    tempId: string,
    uri: string,
    fileName?: string,
    mimeType?: string
  ) => {
    if (!userProfile) return;

    setPendingUploads((prev) => {
      const exists = prev.some((m) => m.id === tempId);
      if (exists) {
        return prev.map((m) =>
          m.id === tempId ? { ...m, uploadStatus: 'uploading' } : m
        );
      }
      return [
        ...prev,
        {
          id: tempId,
          senderId: userProfile.uid,
          type: 'image',
          localUri: uri,
          createdAt: Date.now(),
          uploadStatus: 'uploading',
        },
      ];
    });
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);

    try {
      const secureUrl = await uploadImageToCloudinary(uri, fileName, mimeType);
      await sendChatMessage({
        convId,
        sender: userProfile,
        memberUids,
        convType,
        convName: convMeta?.name || initialTitle,
        type: 'image',
        imageUrl: secureUrl,
      });
      setPendingUploads((prev) => prev.filter((m) => m.id !== tempId));
    } catch (e: any) {
      setPendingUploads((prev) =>
        prev.map((m) =>
          m.id === tempId ? { ...m, uploadStatus: 'failed' } : m
        )
      );
      Alert.alert('Lỗi tải ảnh', e?.message || 'Không thể tải ảnh lên Cloudinary.');
    }
  };

  const handleOpenImagePicker = () => {
    Alert.alert('Gửi hình ảnh', 'Chọn nguồn ảnh', [
      {
        text: 'Chụp ảnh',
        onPress: async () => {
          const asset = await pickImageFromCamera();
          if (asset?.uri) {
            uploadAndSendImage(
              `temp_${Date.now()}`,
              asset.uri,
              asset.fileName,
              asset.type
            );
          }
        },
      },
      {
        text: 'Chọn từ thư viện',
        onPress: async () => {
          const asset = await pickImageFromLibrary();
          if (asset?.uri) {
            uploadAndSendImage(
              `temp_${Date.now()}`,
              asset.uri,
              asset.fileName,
              asset.type
            );
          }
        },
      },
      { text: 'Hủy', style: 'cancel' },
    ]);
  };

  // Thả cảm xúc
  const handleReaction = async (msg: ChatMessage, emoji: string) => {
    if (!userProfile || msg.recalled || msg.uploadStatus) return;
    setSelectedMsg(null);
    const currentEmoji = msg.reactions?.[userProfile.uid];
    try {
      await toggleMessageReaction(
        convId,
        msg.id,
        emoji,
        currentEmoji,
        userProfile,
        msg.senderId
      );
    } catch (e: any) {
      Alert.alert('Lỗi', e?.message || 'Không thể thả cảm xúc.');
    }
  };

  // Thu hồi tin nhắn
  const handleRecall = async (msg: ChatMessage) => {
    setSelectedMsg(null);
    try {
      await recallMessage(convId, msg.id, memberUids);
    } catch (e: any) {
      Alert.alert('Lỗi', e?.message || 'Không thể thu hồi tin nhắn.');
    }
  };

  // Sao chép tin nhắn
  const handleCopy = (msg: ChatMessage) => {
    setSelectedMsg(null);
    const text = msg.text || msg.imageUrl || '';
    if (text) {
      Clipboard.setString(text);
    }
  };

  // Trả lời tin nhắn (Phần C)
  const handleStartReply = (msg: ChatMessage) => {
    setSelectedMsg(null);
    const senderName =
      msg.senderId === myUid
        ? 'Bạn'
        : usersMap[msg.senderId]?.displayName || 'Người dùng';
    const preview =
      msg.type === 'image'
        ? '📷 Hình ảnh'
        : msg.type === 'location'
          ? '📍 Vị trí'
          : msg.text || '';
    setReplyingTo({
      msgId: msg.id,
      senderId: msg.senderId,
      senderName,
      text: preview,
      type: msg.type,
    });
  };

  // Cuộn tới tin gốc khi nhấn vào trích dẫn hoặc kết quả tìm kiếm
  const scrollToMessageById = (msgId: string) => {
    const idx = allMessages.findIndex((m) => m.id === msgId);
    if (idx === -1) {
      Alert.alert('Thông báo', 'Tin nhắn gốc nằm ở trang cũ hơn, hãy kéo lên trên để tải thêm.');
      return;
    }
    flatListRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.4 });
    setHighlightedMsgId(msgId);
    setTimeout(() => setHighlightedMsgId(null), 1600);
  };

  // Tìm tin nhắn cuối cùng của mình (để hiện "Đã gửi" / "Đã xem HH:mm")
  const myLastMessageId = useMemo(() => {
    for (let i = allMessages.length - 1; i >= 0; i--) {
      const m = allMessages[i];
      if (m.senderId === myUid && m.type !== 'system' && !m.uploadStatus) {
        return m.id;
      }
    }
    return null;
  }, [allMessages, myUid]);

  const getSeenLabel = (msg: ChatMessage): string => {
    const otherReadTimes = memberUids
      .filter((u) => u !== myUid)
      .map((u) => readStatusMap[u] || 0)
      .filter((t) => t >= msg.createdAt);

    if (otherReadTimes.length > 0) {
      const latestSeen = Math.max(...otherReadTimes);
      return `Đã xem ${formatMessageTime(latestSeen)}`;
    }
    return 'Đã gửi';
  };

  // Tiêu đề phụ trên Header (đang soạn tin / online / hoạt động X phút trước / số thành viên online)
  const headerTitle = isGroup
    ? convMeta?.name || initialTitle || 'Nhóm chat'
    : otherUser?.displayName || initialTitle || 'Trò chuyện';

  const headerSubtitle = useMemo(() => {
    if (typingUids.length > 0) {
      if (isGroup) {
        const firstTyper = usersMap[typingUids[0]]?.displayName || 'Ai đó';
        return typingUids.length === 1
          ? `${firstTyper} đang soạn tin…`
          : `${typingUids.length} người đang soạn tin…`;
      }
      return 'đang soạn tin…';
    }
    if (isGroup) {
      const onlineCount = memberUids.filter((u) => usersMap[u]?.online).length;
      return `${memberUids.length} thành viên · ${onlineCount} đang online`;
    }
    return formatLastSeen(Boolean(otherUser?.online), otherUser?.lastSeen);
  }, [typingUids, isGroup, usersMap, memberUids, otherUser]);

  const renderReactions = (reactions?: Record<string, string>) => {
    if (!reactions) return null;
    const counts: Record<string, number> = {};
    Object.values(reactions).forEach((emoji) => {
      if (emoji) counts[emoji] = (counts[emoji] || 0) + 1;
    });
    const entries = Object.entries(counts);
    if (entries.length === 0) return null;

    return (
      <View style={styles.reactionRow}>
        {entries.map(([emoji, count]) => (
          <View key={emoji} style={styles.reactionPill}>
            <Text style={styles.reactionEmoji}>{emoji}</Text>
            {count > 1 && <Text style={styles.reactionCount}>{count}</Text>}
          </View>
        ))}
      </View>
    );
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    // Tin hệ thống (vd: "A đã rời nhóm")
    if (item.type === 'system') {
      return (
        <View style={styles.systemRow}>
          <Text style={styles.systemText}>{item.text}</Text>
        </View>
      );
    }

    const isMine = item.senderId === myUid;
    const senderProfile = usersMap[item.senderId];
    const isHighlighted = highlightedMsgId === item.id;
    const isMyLast = item.id === myLastMessageId;

    return (
      <View
        style={[
          styles.msgRow,
          isMine ? styles.msgRowMine : styles.msgRowOther,
          isHighlighted && styles.msgRowHighlight,
        ]}
      >
        {!isMine && isGroup && (
          <View style={styles.msgAvatar}>
            <Avatar
              name={senderProfile?.displayName}
              uri={senderProfile?.avatar}
              size={28}
            />
          </View>
        )}

        <View style={[styles.msgCol, isMine ? styles.msgColMine : styles.msgColOther]}>
          {/* Trong nhóm: hiển thị tên người gửi phía trên bong bóng */}
          {!isMine && isGroup && (
            <Text style={styles.senderName}>
              {senderProfile?.displayName || 'Thành viên'}
            </Text>
          )}

          <Pressable
            onLongPress={() => {
              if (!item.uploadStatus) setSelectedMsg(item);
            }}
            delayLongPress={260}
            style={[
              styles.bubble,
              isMine ? styles.bubbleMine : styles.bubbleOther,
              item.type === 'image' && !item.recalled && styles.bubbleImage,
              item.recalled && styles.bubbleRecalled,
            ]}
          >
            {/* Phần trích dẫn Reply/Quote (Phần C) */}
            {!item.recalled && item.replyTo && (
              <TouchableOpacity
                style={[
                  styles.quoteBox,
                  isMine ? styles.quoteBoxMine : styles.quoteBoxOther,
                ]}
                onPress={() => scrollToMessageById(item.replyTo!.msgId)}
              >
                <Text
                  style={[
                    styles.quoteSender,
                    isMine && styles.quoteSenderMine,
                  ]}
                  numberOfLines={1}
                >
                  {item.replyTo.senderName}
                </Text>
                <Text
                  style={[styles.quoteText, isMine && styles.quoteTextMine]}
                  numberOfLines={1}
                >
                  {item.replyTo.text}
                </Text>
              </TouchableOpacity>
            )}

            {/* Nội dung tin nhắn */}
            {item.recalled ? (
              <Text style={styles.recalledText}>Tin nhắn đã được thu hồi</Text>
            ) : item.type === 'image' ? (
              <View>
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={!item.imageUrl}
                  onPress={() => item.imageUrl && setPreviewImageUrl(item.imageUrl)}
                >
                  <Image
                    source={{ uri: item.imageUrl || item.localUri }}
                    style={styles.chatImage}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
                {item.uploadStatus === 'uploading' && (
                  <View style={styles.uploadOverlay}>
                    <ActivityIndicator color="#FFFFFF" size="small" />
                    <Text style={styles.uploadOverlayText}>Đang tải lên...</Text>
                  </View>
                )}
                {item.uploadStatus === 'failed' && (
                  <View style={styles.uploadOverlay}>
                    <Text style={styles.uploadOverlayText}>Tải ảnh thất bại</Text>
                    <TouchableOpacity
                      style={styles.retryBtn}
                      onPress={() =>
                        item.localUri &&
                        uploadAndSendImage(item.id, item.localUri)
                      }
                    >
                      <Text style={styles.retryBtnText}>Thử lại</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ) : item.type === 'location' ? (
              <TouchableOpacity
                onPress={() => {
                  if (item.lat !== undefined && item.lng !== undefined) {
                    Linking.openURL(
                      `https://www.google.com/maps/search/?api=1&query=${item.lat},${item.lng}`
                    );
                  }
                }}
              >
                <Text style={[styles.msgText, isMine && styles.msgTextMine]}>
                  📍 Vị trí đã chia sẻ
                </Text>
                <Text
                  style={[styles.locationSub, isMine && styles.locationSubMine]}
                >
                  {item.lat?.toFixed(5)}, {item.lng?.toFixed(5)} · Mở bản đồ
                </Text>
              </TouchableOpacity>
            ) : (
              <Text style={[styles.msgText, isMine && styles.msgTextMine]}>
                {item.text}
              </Text>
            )}

            <Text
              style={[
                styles.msgTime,
                isMine ? styles.msgTimeMine : styles.msgTimeOther,
                item.recalled && styles.msgTimeOther,
              ]}
            >
              {formatMessageTime(item.createdAt)}
            </Text>
          </Pressable>

          {/* Cảm xúc dưới bong bóng */}
          {!item.recalled && renderReactions(item.reactions)}

          {/* Trạng thái Đã gửi / Đã xem dưới tin cuối cùng của mình */}
          {isMyLast && (
            <Text style={styles.seenText}>{getSeenLabel(item)}</Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Thanh tiêu đề */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Text style={styles.backText}>←</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerCenter}
          activeOpacity={isGroup ? 0.65 : 1}
          onPress={() => {
            if (isGroup) navigation.navigate('GroupInfo', { convId });
          }}
        >
          <Avatar
            name={headerTitle}
            uri={isGroup ? undefined : otherUser?.avatar}
            size={36}
            isGroup={isGroup}
            showOnlineDot={!isGroup}
            online={Boolean(otherUser?.online)}
          />
          <View style={styles.headerTitleCol}>
            <Text style={styles.headerName} numberOfLines={1}>
              {headerTitle}
            </Text>
            <Text
              style={[
                styles.headerSub,
                typingUids.length > 0 && styles.headerSubTyping,
              ]}
              numberOfLines={1}
            >
              {headerSubtitle}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => {
              setSearchOpen((v) => !v);
              setSearchQuery('');
            }}
            style={styles.headerIconBtn}
          >
            <Text style={styles.headerActionText}>Tìm</Text>
          </TouchableOpacity>
          {isGroup && (
            <TouchableOpacity
              onPress={() => navigation.navigate('GroupInfo', { convId })}
              style={styles.headerIconBtn}
            >
              <Text style={styles.headerActionText}>Nhóm</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Thanh tìm kiếm tin nhắn (Phần C) */}
      {searchOpen && (
        <View style={styles.searchBar}>
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm nội dung tin nhắn..."
            placeholderTextColor="#9CA3AF"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
          {searchQuery.trim().length > 0 && (
            <TouchableOpacity
              style={styles.searchJumpBtn}
              onPress={() => {
                if (searchMatches.length > 0) {
                  scrollToMessageById(
                    searchMatches[searchMatches.length - 1].id
                  );
                } else {
                  Alert.alert('Không tìm thấy', 'Không có tin nhắn khớp từ khóa.');
                }
              }}
            >
              <Text style={styles.searchJumpText}>
                {searchMatches.length} khớp
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Danh sách tin nhắn */}
      <KeyboardAvoidingView
        style={styles.chatArea}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <FlatList
          ref={flatListRef}
          data={allMessages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.listContent}
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          onScroll={(e) => {
            if (e.nativeEvent.contentOffset.y <= 20 && hasMoreOlder && !loadingOlder) {
              handleLoadOlder();
            }
          }}
          scrollEventThrottle={200}
          onScrollToIndexFailed={() => {}}
          ListHeaderComponent={
            hasMoreOlder ? (
              <TouchableOpacity
                style={styles.loadMoreBtn}
                onPress={handleLoadOlder}
                disabled={loadingOlder}
              >
                {loadingOlder ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Text style={styles.loadMoreText}>Tải thêm tin nhắn cũ hơn</Text>
                )}
              </TouchableOpacity>
            ) : undefined
          }
        />

        {/* Thanh trích dẫn Reply (Phần C) */}
        {replyingTo && (
          <View style={styles.replyBar}>
            <View style={styles.replyBarAccent} />
            <View style={styles.replyBarBody}>
              <Text style={styles.replyBarTitle}>
                Đang trả lời {replyingTo.senderName}
              </Text>
              <Text style={styles.replyBarPreview} numberOfLines={1}>
                {replyingTo.text}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setReplyingTo(null)}
              style={styles.replyCloseBtn}
            >
              <Text style={styles.replyCloseText}>✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Thanh nhập tin nhắn */}
        <View style={styles.inputBar}>
          <TouchableOpacity
            style={styles.mediaBtn}
            onPress={handleOpenImagePicker}
          >
            <Text style={styles.mediaBtnText}>📷</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.mediaBtn}
            onPress={handleSendLocation}
            disabled={sendingLocation}
          >
            {sendingLocation ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={styles.mediaBtnText}>📍</Text>
            )}
          </TouchableOpacity>

          <TextInput
            style={styles.textInput}
            placeholder="Nhập tin nhắn..."
            placeholderTextColor="#9CA3AF"
            value={inputText}
            onChangeText={handleInputChange}
            multiline
          />

          <TouchableOpacity
            style={[
              styles.sendBtn,
              !inputText.trim() && styles.sendBtnDisabled,
            ]}
            onPress={handleSendText}
            disabled={!inputText.trim()}
          >
            <Text style={styles.sendBtnText}>Gửi</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Menu nhấn giữ tin nhắn: Cảm xúc + Trả lời + Sao chép + Thu hồi */}
      <Modal
        visible={Boolean(selectedMsg)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedMsg(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSelectedMsg(null)}
        >
          {selectedMsg && (
            <View style={styles.actionSheet}>
              {!selectedMsg.recalled && (
                <View style={styles.emojiBar}>
                  {REACTION_EMOJIS.map((emoji) => {
                    const active = selectedMsg.reactions?.[myUid] === emoji;
                    return (
                      <TouchableOpacity
                        key={emoji}
                        style={[
                          styles.emojiBtn,
                          active && styles.emojiBtnActive,
                        ]}
                        onPress={() => handleReaction(selectedMsg, emoji)}
                      >
                        <Text style={styles.emojiBtnText}>{emoji}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {!selectedMsg.recalled && (
                <TouchableOpacity
                  style={styles.sheetItem}
                  onPress={() => handleStartReply(selectedMsg)}
                >
                  <Text style={styles.sheetItemText}>Trả lời tin nhắn</Text>
                </TouchableOpacity>
              )}

              {!selectedMsg.recalled && (selectedMsg.text || selectedMsg.imageUrl) && (
                <TouchableOpacity
                  style={styles.sheetItem}
                  onPress={() => handleCopy(selectedMsg)}
                >
                  <Text style={styles.sheetItemText}>Sao chép</Text>
                </TouchableOpacity>
              )}

              {selectedMsg.senderId === myUid && !selectedMsg.recalled && (
                <TouchableOpacity
                  style={styles.sheetItem}
                  onPress={() => handleRecall(selectedMsg)}
                >
                  <Text style={[styles.sheetItemText, styles.sheetItemDanger]}>
                    Thu hồi tin nhắn
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.sheetItem, styles.sheetCancel]}
                onPress={() => setSelectedMsg(null)}
              >
                <Text style={styles.sheetCancelText}>Đóng</Text>
              </TouchableOpacity>
            </View>
          )}
        </Pressable>
      </Modal>

      {/* Xem ảnh toàn màn hình */}
      <Modal
        visible={Boolean(previewImageUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImageUrl(null)}
      >
        <View style={styles.fullscreenWrap}>
          <TouchableOpacity
            style={styles.fullscreenClose}
            onPress={() => setPreviewImageUrl(null)}
          >
            <Text style={styles.fullscreenCloseText}>Đóng</Text>
          </TouchableOpacity>
          {previewImageUrl && (
            <Image
              source={{ uri: previewImageUrl }}
              style={styles.fullscreenImage}
              resizeMode="contain"
            />
          )}
        </View>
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
    height: 56,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  backBtn: {
    width: 34,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backText: {
    fontSize: 22,
    color: '#111827',
  },
  headerCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 4,
    gap: 10,
  },
  headerTitleCol: {
    flex: 1,
  },
  headerName: {
    fontSize: 15.5,
    fontWeight: '600',
    color: '#111827',
  },
  headerSub: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 1,
  },
  headerSubTyping: {
    color: colors.primary,
    fontStyle: 'italic',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#F3F4F6',
  },
  headerActionText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#374151',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F9FAFB',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    height: 36,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 10,
    fontSize: 13.5,
    color: '#111827',
  },
  searchJumpBtn: {
    paddingHorizontal: 10,
    height: 36,
    borderRadius: 6,
    backgroundColor: colors.primary,
    justifyContent: 'center',
  },
  searchJumpText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  chatArea: {
    flex: 1,
    backgroundColor: '#F2F3F5',
  },
  listContent: {
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  loadMoreBtn: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 12,
    borderRadius: 14,
    backgroundColor: '#E5E7EB',
  },
  loadMoreText: {
    fontSize: 12,
    color: '#374151',
    fontWeight: '500',
  },
  systemRow: {
    alignItems: 'center',
    marginVertical: 8,
  },
  systemText: {
    fontSize: 12,
    color: '#6B7280',
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  msgRow: {
    flexDirection: 'row',
    marginBottom: 10,
    alignItems: 'flex-end',
  },
  msgRowMine: {
    justifyContent: 'flex-end',
  },
  msgRowOther: {
    justifyContent: 'flex-start',
  },
  msgRowHighlight: {
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    padding: 4,
  },
  msgAvatar: {
    marginRight: 6,
    marginBottom: 2,
  },
  msgCol: {
    maxWidth: '78%',
  },
  msgColMine: {
    alignItems: 'flex-end',
  },
  msgColOther: {
    alignItems: 'flex-start',
  },
  senderName: {
    fontSize: 11.5,
    color: '#6B7280',
    marginBottom: 3,
    marginLeft: 4,
  },
  bubble: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
  },
  bubbleMine: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E5E7EB',
  },
  bubbleImage: {
    padding: 4,
  },
  bubbleRecalled: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  quoteBox: {
    borderLeftWidth: 3,
    paddingLeft: 8,
    paddingVertical: 4,
    marginBottom: 6,
    borderRadius: 4,
  },
  quoteBoxMine: {
    borderLeftColor: 'rgba(255,255,255,0.8)',
    backgroundColor: 'rgba(0,0,0,0.12)',
  },
  quoteBoxOther: {
    borderLeftColor: colors.primary,
    backgroundColor: '#F3F4F6',
  },
  quoteSender: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#374151',
  },
  quoteSenderMine: {
    color: '#FFFFFF',
  },
  quoteText: {
    fontSize: 12,
    color: '#6B7280',
  },
  quoteTextMine: {
    color: 'rgba(255,255,255,0.9)',
  },
  msgText: {
    fontSize: 14.5,
    color: '#111827',
    lineHeight: 20,
  },
  msgTextMine: {
    color: '#FFFFFF',
  },
  recalledText: {
    fontSize: 13.5,
    fontStyle: 'italic',
    color: '#6B7280',
  },
  locationSub: {
    fontSize: 12,
    color: colors.primary,
    marginTop: 3,
  },
  locationSubMine: {
    color: '#DBEAFE',
  },
  chatImage: {
    width: 210,
    height: 210,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
  },
  uploadOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  uploadOverlayText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  retryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#EF4444',
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  msgTime: {
    fontSize: 10.5,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  msgTimeMine: {
    color: 'rgba(255,255,255,0.78)',
  },
  msgTimeOther: {
    color: '#9CA3AF',
  },
  reactionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 3,
  },
  reactionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    gap: 3,
  },
  reactionEmoji: {
    fontSize: 12,
  },
  reactionCount: {
    fontSize: 11,
    color: '#374151',
    fontWeight: '600',
  },
  seenText: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 3,
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E7EB',
  },
  replyBarAccent: {
    width: 3,
    height: 30,
    backgroundColor: colors.primary,
    borderRadius: 2,
    marginRight: 10,
  },
  replyBarBody: {
    flex: 1,
  },
  replyBarTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
  },
  replyBarPreview: {
    fontSize: 12.5,
    color: '#4B5563',
  },
  replyCloseBtn: {
    padding: 6,
  },
  replyCloseText: {
    fontSize: 15,
    color: '#6B7280',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E7EB',
    gap: 6,
  },
  mediaBtn: {
    width: 36,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mediaBtnText: {
    fontSize: 20,
  },
  textInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 100,
    backgroundColor: '#F3F4F6',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 14.5,
    color: '#111827',
  },
  sendBtn: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: '#CBD5E1',
  },
  sendBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  actionSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 24,
  },
  emojiBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingBottom: 14,
    marginBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  emojiBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emojiBtnActive: {
    backgroundColor: '#E7F3FF',
  },
  emojiBtnText: {
    fontSize: 24,
  },
  sheetItem: {
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F3F4F6',
  },
  sheetItemText: {
    fontSize: 15,
    color: '#111827',
    textAlign: 'center',
    fontWeight: '500',
  },
  sheetItemDanger: {
    color: '#DC2626',
  },
  sheetCancel: {
    borderBottomWidth: 0,
    marginTop: 6,
  },
  sheetCancelText: {
    fontSize: 15,
    color: '#6B7280',
    textAlign: 'center',
  },
  fullscreenWrap: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenClose: {
    position: 'absolute',
    top: 44,
    right: 18,
    zIndex: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  fullscreenCloseText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  fullscreenImage: {
    width: '100%',
    height: '82%',
  },
});
