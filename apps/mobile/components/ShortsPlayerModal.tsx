import { DiscoveryGuideHint } from './DiscoveryGuideButton';
import { WritingKeyboardButton } from './WritingTools';
import { useDraftDismissal } from '../lib/draftNavigation';
import ContentTranslation from './ContentTranslation';
import { useTranslation as useScreenTranslation } from 'react-i18next';
import { contributorRoute } from '../lib/contributorRoute';
import { useRouter } from 'expo-router';
import ShortVideoPlayback from './ShortVideoPlayback';
import { useShareCard } from './ShareCardPreview';
import { publicShareUrl, shareDate, shareExcerpt, sharePlace } from '../lib/shareContent';
import { API_BASE_URL } from '../lib/constants';

import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  StatusBar,
  Animated,
  Platform,
  ActivityIndicator,
  KeyboardAvoidingView,
  Alert,
  type LayoutChangeEvent,
  type ViewToken,
} from 'react-native';
import { Pressable, TextInput, Modal } from './ControlTour';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PoliticalShort } from '../data/politicalShortsData';
import { formatCount, formatDuration } from '../data/politicalShortsData';
import { usePoliticalShortsStore } from '../stores/politicalShorts';
import { useActiveStateStore } from '../stores/activeState';
import { resolveConstituencyForState, useMyConstituencyStore } from '../stores/myConstituency';
import { getUnifiedConstituenciesForState } from '../lib/stateDataAdapter';
import { useAuthStore } from '../stores/auth';
import { gateContentAction, logContentAction } from '../lib/contentAccountability';
import { addShortComment, fetchShortComments } from '../lib/supabaseDataService';
import { apiClient } from '../lib/api';
import type { ShortCommentDTO } from '../lib/api/endpoints/shorts';

interface ShortsPlayerModalProps {
  visible: boolean;
  shorts: PoliticalShort[];
  initialIndex: number;
  onClose: () => void;
}

export default function ShortsPlayerModal({
  visible,
  shorts,
  initialIndex,
  onClose,
}: ShortsPlayerModalProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [pageHeight, setPageHeight] = useState(0);

  const measureViewport = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    setPageHeight(nativeEvent.layout.height);
  }, []);
  
  // State from stores
  const authUser = useAuthStore((s) => s.user);
  const userId = authUser?.id || 'anon-user';
  const activeStateCode = useActiveStateStore((state) => state.stateCode);
  const home = useMyConstituencyStore((state) => state.home);
  const homeSeat = useMemo(() => resolveConstituencyForState(
    activeStateCode, null, home,
    activeStateCode === 'IN' ? [] : getUnifiedConstituenciesForState(activeStateCode),
  ), [activeStateCode, home]);
  const userConstituencyId = homeSeat ? `${activeStateCode}-AC-${homeSeat.acNo}` : undefined;

  const approveShort = usePoliticalShortsStore((s) => s.approveShort);
  const flagShort = usePoliticalShortsStore((s) => s.flagShort);
  const incrementViews = usePoliticalShortsStore((s) => s.incrementViews);
  const userApprovals = usePoliticalShortsStore((s) => s.userApprovals);
  const flaggedShorts = usePoliticalShortsStore((s) => s.flaggedShorts);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (viewableItems.length > 0) {
      const newIndex = viewableItems[0].index ?? 0;
      setCurrentIndex(newIndex);
    }
  }).current;

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  // Render Page
  const renderShort = useCallback(
    ({ item, index }: { item: PoliticalShort; index: number }) => {
      const isActive = index === currentIndex;
      
      const isApproved = (userApprovals[item.id] || []).some((app) => app.userId === userId);
      const isFlagged = (flaggedShorts[item.id] || []).includes(userId);

      return (
        <ShortPageItem
          item={item}
          isActive={isActive}
          pageHeight={pageHeight}
          isApproved={isApproved}
          isFlagged={isFlagged}
          onApprove={() => approveShort(item.id, userId, userConstituencyId || '')}
          onFlag={() => flagShort(item.id, userId)}
          onClose={onClose}
          incrementViews={() => incrementViews(item.id)}
        />
      );
    },
    [currentIndex, pageHeight, userApprovals, flaggedShorts, userId, userConstituencyId, approveShort, flagShort, incrementViews, onClose]
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <View style={styles.container}>
        <View style={[styles.topBar, { paddingTop: insets.top }]}>
          <Pressable style={styles.closeBtn} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.back')}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </Pressable>
          <View style={styles.brandingRow}>
            <Ionicons name="play-circle" size={18} color="#FF4444" />
            <Text style={styles.brandingText}>{t('shortsPlayer.branding')}</Text>
          </View>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.viewport} onLayout={measureViewport}>
          {pageHeight > 0 && (
            <FlatList
              key={pageHeight}
              data={shorts}
              keyExtractor={(item) => item.id}
              renderItem={renderShort}
              pagingEnabled
              showsVerticalScrollIndicator={false}
              snapToAlignment="start"
              decelerationRate="fast"
              initialScrollIndex={currentIndex}
              getItemLayout={(_, index) => ({
                length: pageHeight,
                offset: pageHeight * index,
                index,
              })}
              onViewableItemsChanged={onViewableItemsChanged}
              viewabilityConfig={viewabilityConfig}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

// ─── Individual Page Component ──────────────────────────────────────────────
interface ShortPageItemProps {
  item: PoliticalShort;
  isActive: boolean;
  pageHeight: number;
  isApproved: boolean;
  isFlagged: boolean;
  onApprove: () => void;
  onFlag: () => void;
  onClose: () => void;
  incrementViews: () => void;
}

function ShortPageItem({
  item,
  isActive,
  pageHeight,
  isApproved,
  isFlagged,
  onApprove,
  onFlag,
  onClose,
  incrementViews,
}: ShortPageItemProps) {
  const router = useRouter();
  const publisher = contributorRoute({ userId: item.uploadedBy, pageId: item.publisherPageId, partyId: item.publisherPartyId });
  const { t: translateScreenLabel } = useScreenTranslation();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [commentsVisible, setCommentsVisible] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [saved, setSaved] = useState(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Curation comments list state
  const [commentText, setCommentText] = useState('');
  const [comments, setComments] = useState<ShortCommentDTO[]>([]);
  const [commentsTotal, setCommentsTotal] = useState<number | null>(null);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsLoadingMore, setCommentsLoadingMore] = useState(false);
  const [commentsError, setCommentsError] = useState(false);
  const [commentsLoadMoreError, setCommentsLoadMoreError] = useState(false);
  const [commentsOffset, setCommentsOffset] = useState(0);
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const closeComments = useDraftDismissal(Boolean(commentText.trim()), commentSubmitting, () => {
    setCommentText('');
    setEditingCommentId(null);
    setCommentsVisible(false);
  });
  const viewerId = useAuthStore((state) => state.user?.id);
  const commentRequest = useRef(0);
  const writingComment = useRef(false);

  const refreshComments = useCallback(async () => {
    const request = ++commentRequest.current;
    setCommentsLoading(true);
    setCommentsLoadingMore(false);
    setCommentsError(false);
    setCommentsLoadMoreError(false);
    setComments([]);
    setCommentsTotal(null);
    setCommentsOffset(0);
    const result = await fetchShortComments(item.id, { offset: 0, limit: 50, authenticated: Boolean(viewerId) });
    if (request !== commentRequest.current) return;
    if (result) {
      setComments(result.comments);
      setCommentsTotal(result.total);
      setCommentsOffset(result.comments.length);
    } else {
      setCommentsError(true);
      setCommentsTotal(null);
    }
    setCommentsLoading(false);
  }, [item.id, viewerId]);

  const loadMoreComments = useCallback(async () => {
    if (commentsLoading || commentsLoadingMore || writingComment.current || commentsTotal === null || commentsOffset >= commentsTotal) {
      return;
    }
    const request = ++commentRequest.current;
    setCommentsLoadingMore(true);
    setCommentsLoadMoreError(false);
    const result = await fetchShortComments(item.id, { offset: commentsOffset, limit: 50, authenticated: Boolean(viewerId) });
    if (request !== commentRequest.current) return;
    if (result) {
      setComments((current) => {
        const knownIds = new Set(current.map((comment) => comment.id));
        return [...current, ...result.comments.filter((comment) => !knownIds.has(comment.id))];
      });
      setCommentsTotal(result.total);
      setCommentsOffset((offset) => offset + result.comments.length);
    } else {
      setCommentsLoadMoreError(true);
    }
    setCommentsLoadingMore(false);
  }, [commentsLoading, commentsLoadingMore, commentsOffset, commentsTotal, item.id, viewerId]);

  useEffect(() => {
    if (!commentsVisible) return;
    setEditingCommentId(null);
    setCommentText('');
    void refreshComments();
    return () => { commentRequest.current++; };
  }, [commentsVisible, refreshComments]);

  useEffect(() => {
    if (isActive) incrementViews();
  }, [isActive]);

  const handleApproveAction = useCallback(() => {
    onApprove();
    // Pulse animation
    Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1.4, duration: 150, useNativeDriver: true }),
      Animated.timing(pulseAnim, { toValue: 1, duration: 150, useNativeDriver: true }),
    ]).start();
  }, [onApprove, pulseAnim]);

  const handleFlagAction = useCallback(() => {
    onFlag();
    if (Platform.OS !== 'web') {
      Alert.alert(t('shortsPlayer.alertReportedTitle'), t('shortsPlayer.alertReportedMessage'));
    }
  }, [onFlag]);

  const share = useShareCard();
  const { i18n } = useTranslation();
  const handleNativeShare = () => {
    const url = publicShareUrl('short', item.id);
    share(url ? {
      theme: 'video', label: t('tabs.shorts'), title: item.title, url,
      context: [item.channelName, sharePlace(item.stateCode, i18n.language, item.districtName), shareDate(item.createdAt, i18n.language), item.duration > 0 ? formatDuration(item.duration) : ''].filter(Boolean).join(' · '),
      summary: shareExcerpt(item.description, 460),
      facts: item.hashtags.length ? [{ label: t('feed.hashtags', { defaultValue: 'Tags' }), value: item.hashtags.slice(0, 5).map((tag) => '#' + tag.replace(/^#/, '')).join('  ') }] : undefined,
      image: `${API_BASE_URL}/api/v1/shorts/${encodeURIComponent(item.id)}/thumbnail`,
    } : undefined);
  };

  const handlePostComment = useCallback(async () => {
    const commentBody = commentText.trim();
    if (!commentBody || writingComment.current || commentsLoading || commentsLoadingMore) return;
    if (!gateContentAction('create_comment')) return;

    writingComment.current = true;
    setCommentSubmitting(true);

    try {
      if (editingCommentId) {
        const saved = await apiClient.shorts.editComment(item.id, editingCommentId, commentBody);
        if (!saved.success || saved.comment.id !== editingCommentId) throw new Error(t('postDetail.editCommentFailed'));
        setComments((current) => current.map((comment) => comment.id === editingCommentId ? saved.comment : comment));
        setEditingCommentId(null);
        setCommentText('');
        return;
      }
      await addShortComment(item.id, commentBody);
      setCommentText('');
      await refreshComments();
      try {
        logContentAction('create_comment', {
          type: 'political_short_comment',
          id: item.id,
          body: commentBody,
          screenName: 'shorts_player',
        });
      } catch (error) {
        console.warn('[Shorts] Saved comment could not be recorded in the local accountability log:', error);
      }
    } catch (err) {
      console.warn('[Shorts] Failed to persist comment to database:', err);
      Alert.alert(
        editingCommentId ? t('postDetail.editCommentFailed') : t('postDetail.commentFailed', { defaultValue: 'Comment not sent' }),
        err instanceof Error ? err.message : translateScreenLabel("screenLabels.ShortsPlayerModal.couldNotSaveYourCommentPleaseTry"),
      );
    } finally {
      writingComment.current = false;
      setCommentSubmitting(false);
    }
  }, [commentText, commentsLoading, commentsLoadingMore, editingCommentId, item.id, refreshComments, t]);

  function confirmRemoveComment(commentId: string) {
    Alert.alert(t('postDetail.deleteComment'), t('postDetail.deleteCommentConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'), style: 'destructive', onPress: async () => {
          if (writingComment.current) return;
          writingComment.current = true;
          setCommentSubmitting(true);
          try {
            const removed = await apiClient.shorts.deleteComment(item.id, commentId);
            if (!removed.success || removed.id !== commentId) throw new Error(t('postDetail.deleteCommentFailed'));
            if (editingCommentId === commentId) { setEditingCommentId(null); setCommentText(''); }
            await refreshComments();
          } catch {
            Alert.alert(t('postDetail.deleteCommentFailed', { defaultValue: 'The comment could not be removed.' }));
          } finally {
            writingComment.current = false;
            setCommentSubmitting(false);
          }
        },
      },
    ]);
  }

  return (
    <View style={[styles.shortPage, { height: pageHeight }]}>
      <View style={styles.playbackStage}>
        {isActive && <ShortVideoPlayback key={item.id} path={item.videoUrl} title={item.title} />}
      </View>
      <View style={styles.engagementBar}>
        <Pressable style={styles.engagementButton} onPress={handleApproveAction} disabled={isApproved}
          accessibilityRole="button" accessibilityLabel={isApproved ? t('partyRegistry.claim.approved') : t('shortsPlayer.approve')}>
          <Animated.View style={{ transform: [{ scale: isApproved ? pulseAnim : 1 }] }}>
            <Ionicons
              name={isApproved ? 'checkmark-circle' : 'checkmark-circle-outline'}
              size={24}
              color={isApproved ? '#10B981' : '#FFFFFF'}
            />
          </Animated.View>
        </Pressable>

        {/* Comments Button */}
        <Pressable style={styles.engagementButton} onPress={() => setCommentsVisible(true)}
          accessibilityRole="button" accessibilityLabel={t('shortsPlayer.comments')}
          accessibilityValue={commentsTotal === null ? undefined : { text: formatCount(commentsTotal) }}>
          <Ionicons name="chatbubble-outline" size={22} color="#FFFFFF" />
        </Pressable>

        {/* Share Button */}
        <Pressable style={styles.engagementButton} onPress={handleNativeShare}
          accessibilityRole="button" accessibilityLabel={t('shortsPlayer.share')}>
          <Ionicons name="share-social-outline" size={22} color="#FFFFFF" />
        </Pressable>

        {/* Flag Button */}
        <Pressable style={styles.engagementButton} onPress={handleFlagAction} disabled={isFlagged}
          accessibilityRole="button" accessibilityLabel={isFlagged ? t('contentGate.flagged') : t('common.report')}>
          <Ionicons
            name={isFlagged ? 'flag' : 'flag-outline'}
            size={22}
            color={isFlagged ? '#EF4444' : '#FFFFFF'}
          />
        </Pressable>

        {/* Bookmark Button */}
        <Pressable style={styles.engagementButton} onPress={() => setSaved(!saved)} accessibilityRole="button"
          accessibilityLabel={saved ? t('screenLabels.ShortsPlayerModal.saved') : t('common.save')}
          accessibilityState={{ selected: saved }}>
          <Ionicons
            name={saved ? 'bookmark' : 'bookmark-outline'}
            size={22}
            color={saved ? '#FFD700' : '#FFFFFF'}
          />
        </Pressable>
      </View>

      <View style={[styles.metadata, { paddingBottom: insets.bottom + 6 }]}>
        <View style={styles.metaContent}>
          {/* Channel + State */}
          <View style={styles.channelRow}>
            <Pressable
              accessibilityRole={publisher ? 'link' : undefined}
              accessibilityLabel={item.channelName}
              disabled={!publisher}
              hitSlop={8}
              style={styles.publisher}
              onPress={() => {
                if (publisher) {
                  onClose();
                  router.push(publisher);
                }
              }}
            >
            <View style={[styles.channelAvatar, { backgroundColor: item.stateAccent }]}>
              <Text style={styles.channelAvatarText}>
                {item.channelName.charAt(0)}
              </Text>
            </View>
            <Text style={styles.channelName} numberOfLines={1}>{item.channelName}</Text>
            {item.channelVerified && (
              <Ionicons name="checkmark-circle" size={14} color="#4F8EF7" />
            )}
            </Pressable>
            <View style={[styles.stateBadge, { backgroundColor: item.stateAccent + '30', marginLeft: 8 }]}>
              <Text style={[styles.stateBadgeText, { color: item.stateAccent }]}>
                {item.stateName}
              </Text>
            </View>
          </View>

          <Text style={styles.shortTitle} numberOfLines={1}>
            {item.title}
          </Text>
          {!!item.title?.trim() && (
            <View style={styles.descriptionPanel}>
              {descriptionExpanded && (
                <ScrollView nestedScrollEnabled style={{ maxHeight: pageHeight * 0.28 }}>
                  <Text selectable style={styles.shortDesc}>{item.description || item.title}</Text>
                  <ContentTranslation
                    text={[item.title, item.description].filter(Boolean).join('\n\n')}
                    sourceHint={item.language}
                    onDark
                  />
                </ScrollView>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={descriptionExpanded ? t('common.showLess') : t('uploadShort.inputDescription')}
                accessibilityState={{ expanded: descriptionExpanded }}
                onPress={() => setDescriptionExpanded((expanded) => !expanded)}
                style={styles.descriptionToggle}
              >
                <Text style={styles.shortDesc} numberOfLines={1}>
                  {descriptionExpanded ? t('common.showLess') : item.description || t('common.more')}
                </Text>
                <Ionicons name={descriptionExpanded ? 'chevron-down' : 'chevron-up'} size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          )}

          {descriptionExpanded && item.hashtags.length > 0 && <View style={styles.tagsRow}>
            {item.hashtags.slice(0, 3).map((tag) => (
              <Text key={tag} style={styles.hashtagText}>
                #{tag}
              </Text>
            ))}
          </View>}
        </View>
      </View>

      {/* Persisted comments modal */}
      <Modal
        visible={commentsVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={closeComments}
      >
        <KeyboardAvoidingView
          style={styles.commentsKeyboardContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.commentsSheet}>
            <View style={styles.commentsHeader}>
              <Text style={styles.commentsTitle}>
                {t('shortsPlayer.comments')}{commentsTotal === null ? '' : ` (${formatCount(commentsTotal)})`}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={closeComments} hitSlop={12}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </Pressable>
            </View>

            <DiscoveryGuideHint sourceScreen="shorts" topic="comments" />
            <FlatList
              style={styles.commentsList}
              keyboardShouldPersistTaps="handled"
              data={comments}
              keyExtractor={(c) => c.id}
              renderItem={({ item: c }) => (
                <View style={styles.commentItem}>
                  <View style={styles.commentMeta}>
                    <Text style={styles.commentAuthor}>{c.authorName}</Text>
                    <Text style={styles.commentTime}>{new Date(c.createdAt).toLocaleString()}</Text>
                  </View>
                  <Text style={styles.commentText}>{c.text}</Text>
                  <ContentTranslation text={c.text} onDark />
                  {viewerId && c.canEdit && (
                    <View style={styles.commentActions}>
                      <Pressable accessibilityRole="button" disabled={commentSubmitting}
                        onPress={() => { setEditingCommentId(c.id); setCommentText(c.text); }}>
                        <Text style={styles.commentsRetry}>{t('common.edit')}</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" disabled={commentSubmitting}
                        onPress={() => confirmRemoveComment(c.id)}>
                        <Text style={styles.commentsRetry}>{t('common.delete')}</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              )}
              ListEmptyComponent={
                commentsLoading ? (
                  <ActivityIndicator color="#FFFFFF" style={{ marginTop: 28 }} />
                ) : commentsError ? (
                  <View style={styles.commentsEmpty}>
                    <Text style={styles.commentText}>{translateScreenLabel("screenLabels.ShortsPlayerModal.commentsCouldNotBeLoaded")}</Text>
                    <Pressable onPress={() => void refreshComments()}>
                      <Text style={styles.commentsRetry}>{t('shortsPlayer.retry')}</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Text style={styles.commentsEmpty}>{t('shortsPlayer.noComments')}</Text>
                )
              }
              ListFooterComponent={
                commentsLoadMoreError || commentsLoadingMore || (commentsTotal !== null && commentsOffset < commentsTotal) ? (
                  <Pressable
                    style={styles.commentsLoadMore}
                    onPress={() => void loadMoreComments()}
                    disabled={commentsLoading || commentsLoadingMore}
                  >
                    {commentsLoadingMore ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.commentsRetry}>
                        {commentsLoadMoreError ? t('shortsPlayer.retry') : t('common.more')}
                      </Text>
                    )}
                  </Pressable>
                ) : null
              }
              contentContainerStyle={{ paddingBottom: 20 }}
            />

            {/* Comment Input */}
            {editingCommentId && (
              <View style={[styles.commentActions, { paddingHorizontal: 16 }]}>
                <Text style={styles.commentText}>{t('postDetail.editingComment')}</Text>
                <Pressable accessibilityRole="button" disabled={commentSubmitting}
                  onPress={() => { setEditingCommentId(null); setCommentText(''); }}>
                  <Text style={styles.commentsRetry}>{t('common.cancel')}</Text>
                </Pressable>
              </View>
            )}
            <View style={[styles.commentInputRow, { paddingBottom: Math.max(insets.bottom, 12) }]}>
              <WritingKeyboardButton compact />
              <TextInput
                style={styles.commentInput}
                placeholder={t('shortsPlayer.addComment')}
                placeholderTextColor="#6B7280"
                value={commentText}
                onChangeText={setCommentText}
                maxLength={500}
                multiline
              />
              <Pressable style={styles.commentPostBtn} accessibilityRole="button"
                accessibilityLabel={editingCommentId ? t('common.save') : t('common.send')}
                onPress={() => void handlePostComment()}
                disabled={commentSubmitting || commentsLoading || commentsLoadingMore || !commentText.trim()}>
                {commentSubmitting ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="send" size={16} color="#FFFFFF" />}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  commentActions: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', marginVertical: 6 },
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  shortPage: {
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  viewport: { flex: 1 },
  playbackStage: { flex: 1, minHeight: 0 },

  // ── Top bar ──────────────────────────────────────────────────
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  closeBtn: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerSpacer: { width: 48 },
  brandingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  brandingText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  engagementBar: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#303030',
  },
  engagementButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  metadata: { paddingTop: 4 },
  metaContent: {
    paddingHorizontal: 16,
    gap: 2,
  },
  publisher: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minHeight: 44 },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  channelAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  channelAvatarText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  channelName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  shortTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 20,
  },
  shortDesc: {
    fontSize: 13,
    color: '#FFFFFF',
    flexShrink: 1,
  },
  descriptionPanel: {
    paddingBottom: 2,
  },
  descriptionToggle: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  stateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 4,
  },
  stateBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  hashtagText: {
    fontSize: 11,
    color: '#93C5FD',
    fontWeight: '600',
  },
  viewsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  viewsText: {
    fontSize: 10,
    color: '#9CA3AF',
    fontWeight: '600',
  },

  // ── Comments Sheet UI ────────────────────────────────────────
  commentsKeyboardContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  commentsSheet: {
    height: '60%',
    backgroundColor: '#0F0F1A',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 1,
    borderTopColor: '#1F2937',
  },
  commentsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: '#1F2937',
  },
  commentsTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  commentsList: {
    flex: 1,
    paddingHorizontal: 16,
  },
  commentItem: {
    paddingVertical: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#1F2937',
    gap: 4,
  },
  commentMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  commentAuthor: {
    fontSize: 12,
    flexShrink: 1,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  commentTime: {
    fontSize: 10,
    color: '#4B5563',
  },
  commentText: {
    fontSize: 13,
    color: '#E5E7EB',
    lineHeight: 18,
  },
  commentsEmpty: {
    marginTop: 28,
    paddingHorizontal: 16,
    textAlign: 'center',
    fontSize: 13,
    color: '#9CA3AF',
  },
  commentsRetry: {
    marginTop: 10,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: '#4F8EF7',
  },
  commentsLoadMore: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  commentInputRow: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: '#111827',
    borderTopWidth: 0.5,
    borderTopColor: '#1F2937',
    gap: 12,
    alignItems: 'center',
  },
  commentInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: '#1F2937',
    borderRadius: 20,
    paddingHorizontal: 16,
    color: '#FFFFFF',
    fontSize: 13,
  },
  commentPostBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#4F8EF7',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
