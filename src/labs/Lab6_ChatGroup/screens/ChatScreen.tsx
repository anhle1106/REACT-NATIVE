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

  // Tin nháº¯n: olderMessages (phÃ¢n trang cÅ© hÆ¡n) + latestMessages (realtime 20 tin má»›i) + pendingUploads (áº£nh Ä‘ang táº£i/lá»—i)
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

  // Action sheet khi nháº¥n giá»¯ tin nháº¯n
  const [selectedMsg, setSelectedMsg] = useState<ChatMessage | null>(null);
  // Xem áº£nh toÃ n mÃ n hÃ¬nh
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Pháº§n C: TÃ¬m kiáº¿m tin nháº¯n trong cuá»™c trÃ² chuyá»‡n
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

  // Gá»™p & khá»­ trÃ¹ng tin nháº¯n theo thá»© tá»± cÅ© -> má»›i
  const allMessages = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    olderMessages.forEach((m) => map.set(m.id, m));
    latestMessages.forEach((m) => map.set(m.id, m));
    const sorted = Array.from(map.values()).sort((a, b) =>
      a.id.localeCompare(b.id)
    );
    return [...sorted, ...pendingUploads];
  }, [olderMessages, latestMessages, pendingUploads]);

  // Káº¿t quáº£ tÃ¬m kiáº¿m (Pháº§n C)
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allMessages.filter(
      (m) => !m.recalled && m.text && m.text.toLowerCase().includes(q)
    );
  }, [allMessages, searchQuery]);

  // 1. ÄÄƒng kÃ½ activeConv + Ä‘Ã¡nh dáº¥u Ä‘Ã£ Ä‘á»c + táº¥t cáº£ listener realtime (há»§y toÃ n bá»™ trong cleanup)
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

  // Láº¯ng nghe profile Ä‘á»‘i phÆ°Æ¡ng cho chat 1-1 (Ä‘á»ƒ cáº­p nháº­t online / "Hoáº¡t Ä‘á»™ng X phÃºt trÆ°á»›c" / avatar)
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

  // Cuá»™n xuá»‘ng cuá»‘i khi vá»«a má»Ÿ cuá»™c trÃ² chuyá»‡n
  useEffect(() => {
    if (latestMessages.length > 0 && !initialScrollDoneRef.current) {
      initialScrollDoneRef.current = true;
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: false });
      }, 80);
    }
  }, [latestMessages.length]);

  // Táº£i thÃªm 20 tin nháº¯n cÅ© hÆ¡n khi kÃ©o lÃªn Ä‘áº§u danh sÃ¡ch (khÃ´ng bá»‹ nháº£y vá»‹ trÃ­)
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

  // Xá»­ lÃ½ gÃµ phÃ­m -> báº­t typing vÃ  tá»± táº¯t sau 3 giÃ¢y khÃ´ng gÃµ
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

  // Gá»­i tin nháº¯n vÄƒn báº£n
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
      Alert.alert('Gá»­i tháº¥t báº¡i', e?.message || 'KhÃ´ng thá»ƒ gá»­i tin nháº¯n.');
    }
  };

  // Gá»­i tin nháº¯n vá»‹ trÃ­ GPS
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
      Alert.alert('Lá»—i vá»‹ trÃ­', e?.message || 'KhÃ´ng thá»ƒ gá»­i vá»‹ trÃ­.');
    } finally {
      setSendingLocation(false);
    }
  };

  // Upload & gá»­i áº£nh (cÃ³ bong bÃ³ng loading vÃ  nÃºt Thá»­ láº¡i náº¿u lá»—i)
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
      Alert.alert('Lá»—i táº£i áº£nh', e?.message || 'KhÃ´ng thá»ƒ táº£i áº£nh lÃªn Cloudinary.');
    }
  };

  const handleOpenImagePicker = () => {
    Alert.alert('Gá»­i hÃ¬nh áº£nh', 'Chá»n nguá»“n áº£nh', [
      {
        text: 'Chá»¥p áº£nh',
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
        text: 'Chá»n tá»« thÆ° viá»‡n',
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
      { text: 'Há»§y', style: 'cancel' },
    ]);
  };

  // Tháº£ cáº£m xÃºc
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
      Alert.alert('Lá»—i', e?.message || 'KhÃ´ng thá»ƒ tháº£ cáº£m xÃºc.');
    }
  };

  // Thu há»“i tin nháº¯n
  const handleRecall = async (msg: ChatMessage) => {
    setSelectedMsg(null);
    try {
      await recallMessage(convId, msg.id, memberUids);
    } catch (e: any) {
      Alert.alert('Lá»—i', e?.message || 'KhÃ´ng thá»ƒ thu há»“i tin nháº¯n.');
    }
  };

  // Sao chÃ©p tin nháº¯n
  const handleCopy = (msg: ChatMessage) => {
    setSelectedMsg(null);
    const text = msg.text || msg.imageUrl || '';
    if (text) {
      Clipboard.setString(text);
    }
  };

  // Tráº£ lá»i tin nháº¯n (Pháº§n C)
  const handleStartReply = (msg: ChatMessage) => {
    setSelectedMsg(null);
    const senderName =
      msg.senderId === myUid
        ? 'Báº¡n'
        : usersMap[msg.senderId]?.displayName || 'NgÆ°á»i dÃ¹ng';
    const preview =
      msg.type === 'image'
        ? 'ðŸ“· HÃ¬nh áº£nh'
        : msg.type === 'location'
          ? 'ðŸ“ Vá»‹ trÃ­'
          : msg.text || '';
    setReplyingTo({
      msgId: msg.id,
      senderId: msg.senderId,
      senderName,
      text: preview,
      type: msg.type,
    });
  };

  // Cuá»™n tá»›i tin gá»‘c khi nháº¥n vÃ o trÃ­ch dáº«n hoáº·c káº¿t quáº£ tÃ¬m kiáº¿m
  const scrollToMessageById = (msgId: string) => {
    const idx = allMessages.findIndex((m) => m.id === msgId);
    if (idx === -1) {
      Alert.alert('ThÃ´ng bÃ¡o', 'Tin nháº¯n gá»‘c náº±m á»Ÿ trang cÅ© hÆ¡n, hÃ£y kÃ©o lÃªn trÃªn Ä‘á»ƒ táº£i thÃªm.');
      return;
    }
    flatListRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.4 });
    setHighlightedMsgId(msgId);
    setTimeout(() => setHighlightedMsgId(null), 1600);
  };

  // TÃ¬m tin nháº¯n cuá»‘i cÃ¹ng cá»§a mÃ¬nh (Ä‘á»ƒ hiá»‡n "ÄÃ£ gá»­i" / "ÄÃ£ xem HH:mm")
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
      return `ÄÃ£ xem ${formatMessageTime(latestSeen)}`;
    }
    return 'ÄÃ£ gá»­i';
  };

  // TiÃªu Ä‘á» phá»¥ trÃªn Header (Ä‘ang soáº¡n tin / online / hoáº¡t Ä‘á»™ng X phÃºt trÆ°á»›c / sá»‘ thÃ nh viÃªn online)
  const headerTitle = isGroup
    ? convMeta?.name || initialTitle || 'NhÃ³m chat'
    : otherUser?.displayName || initialTitle || 'TrÃ² chuyá»‡n';

  const headerSubtitle = useMemo(() => {
    if (typingUids.length > 0) {
      if (isGroup) {
        const firstTyper = usersMap[typingUids[0]]?.displayName || 'Ai Ä‘Ã³';
        return typingUids.length === 1
          ? `${firstTyper} Ä‘ang soáº¡n tinâ€¦`
          : `${typingUids.length} ngÆ°á»i Ä‘ang soáº¡n tinâ€¦`;
      }
      return 'Ä‘ang soáº¡n tinâ€¦';
    }
    if (isGroup) {
      const onlineCount = memberUids.filter((u) => usersMap[u]?.online).length;
      return `${memberUids.length} thÃ nh viÃªn Â· ${onlineCount} Ä‘ang online`;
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
    // Tin há»‡ thá»‘ng (vd: "A Ä‘Ã£ rá»i nhÃ³m")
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
          {/* Trong nhÃ³m: hiá»ƒn thá»‹ tÃªn ngÆ°á»i gá»­i phÃ­a trÃªn bong bÃ³ng */}
          {!isMine && isGroup && (
            <Text style={styles.senderName}>
              {senderProfile?.displayName || 'ThÃ nh viÃªn'}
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
            {/* Pháº§n trÃ­ch dáº«n Reply/Quote (Pháº§n C) */}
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

            {/* Ná»™i dung tin nháº¯n */}
            {item.recalled ? (
              <Text style={styles.recalledText}>Tin nháº¯n Ä‘Ã£ Ä‘Æ°á»£c thu há»“i</Text>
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
                    <Text style={styles.uploadOverlayText}>Äang táº£i lÃªn...</Text>
                  </View>
                )}
                {item.uploadStatus === 'failed' && (
                  <View style={styles.uploadOverlay}>
                    <Text style={styles.uploadOverlayText}>Táº£i áº£nh tháº¥t báº¡i</Text>
                    <TouchableOpacity
                      style={styles.retryBtn}
                      onPress={() =>
                        item.localUri &&
                        uploadAndSendImage(item.id, item.localUri)
                      }
                    >
                      <Text style={styles.retryBtnText}>Thá»­ láº¡i</Text>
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
                  ðŸ“ Vá»‹ trÃ­ Ä‘Ã£ chia sáº»
                </Text>
                <Text
                  style={[styles.locationSub, isMine && styles.locationSubMine]}
                >
                  {item.lat?.toFixed(5)}, {item.lng?.toFixed(5)} Â· Má»Ÿ báº£n Ä‘á»“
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

          {/* Cáº£m xÃºc dÆ°á»›i bong bÃ³ng */}
          {!item.recalled && renderReactions(item.reactions)}

          {/* Tráº¡ng thÃ¡i ÄÃ£ gá»­i / ÄÃ£ xem dÆ°á»›i tin cuá»‘i cÃ¹ng cá»§a mÃ¬nh */}
          {isMyLast && (
            <Text style={styles.seenText}>{getSeenLabel(item)}</Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Thanh tiÃªu Ä‘á» */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Text style={styles.backText}>â†</Text>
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
            <Text style={styles.headerActionText}>TÃ¬m</Text>
          </TouchableOpacity>
          {isGroup && (
            <TouchableOpacity
              onPress={() => navigation.navigate('GroupInfo', { convId })}
              style={styles.headerIconBtn}
            >
              <Text style={styles.headerActionText}>NhÃ³m</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Thanh tÃ¬m kiáº¿m tin nháº¯n (Pháº§n C) */}
      {searchOpen && (
        <View style={styles.searchBar}>
          <TextInput
            style={styles.searchInput}
            placeholder="TÃ¬m ná»™i dung tin nháº¯n..."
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
                  Alert.alert('KhÃ´ng tÃ¬m tháº¥y', 'KhÃ´ng cÃ³ tin nháº¯n khá»›p tá»« khÃ³a.');
                }
              }}
            >
              <Text style={styles.searchJumpText}>
                {searchMatches.length} khá»›p
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Danh sÃ¡ch tin nháº¯n */}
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
                  <Text style={styles.loadMoreText}>Táº£i thÃªm tin nháº¯n cÅ© hÆ¡n</Text>
                )}
              </TouchableOpacity>
            ) : undefined
          }
        />

        {/* Thanh trÃ­ch dáº«n Reply (Pháº§n C) */}
        {replyingTo && (
          <View style={styles.replyBar}>
            <View style={styles.replyBarAccent} />
            <View style={styles.replyBarBody}>
              <Text style={styles.replyBarTitle}>
                Äang tráº£ lá»i {replyingTo.senderName}
              </Text>
              <Text style={styles.replyBarPreview} numberOfLines={1}>
                {replyingTo.text}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setReplyingTo(null)}
              style={styles.replyCloseBtn}
            >
              <Text style={styles.replyCloseText}>âœ•</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Thanh nháº­p tin nháº¯n */}
        <View style={styles.inputBar}>
          <TouchableOpacity
            style={styles.mediaBtn}
            onPress={handleOpenImagePicker}
          >
            <Text style={styles.mediaBtnText}>ðŸ“·</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.mediaBtn}
            onPress={handleSendLocation}
            disabled={sendingLocation}
          >
            {sendingLocation ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={styles.mediaBtnText}>ðŸ“</Text>
            )}
          </TouchableOpacity>

          <TextInput
            style={styles.textInput}
            placeholder="Nháº­p tin nháº¯n..."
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
            <Text style={styles.sendBtnText}>Gá»­i</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Menu nháº¥n giá»¯ tin nháº¯n: Cáº£m xÃºc + Tráº£ lá»i + Sao chÃ©p + Thu há»“i */}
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
                  <Text style={styles.sheetItemText}>Tráº£ lá»i tin nháº¯n</Text>
                </TouchableOpacity>
              )}

              {!selectedMsg.recalled && (selectedMsg.text || selectedMsg.imageUrl) && (
                <TouchableOpacity
                  style={styles.sheetItem}
                  onPress={() => handleCopy(selectedMsg)}
                >
                  <Text style={styles.sheetItemText}>Sao chÃ©p</Text>
                </TouchableOpacity>
              )}

              {selectedMsg.senderId === myUid && !selectedMsg.recalled && (
                <TouchableOpacity
                  style={styles.sheetItem}
                  onPress={() => handleRecall(selectedMsg)}
                >
                  <Text style={[styles.sheetItemText, styles.sheetItemDanger]}>
                    Thu há»“i tin nháº¯n
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.sheetItem, styles.sheetCancel]}
                onPress={() => setSelectedMsg(null)}
              >
                <Text style={styles.sheetCancelText}>ÄÃ³ng</Text>
              </TouchableOpacity>
            </View>
          )}
        </Pressable>
      </Modal>

      {/* Xem áº£nh toÃ n mÃ n hÃ¬nh */}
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
            <Text style={styles.fullscreenCloseText}>ÄÃ³ng</Text>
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
