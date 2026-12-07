import { DiscoveryGuideHint } from './DiscoveryGuideButton';
import { useDraftDismissal } from '../lib/draftNavigation';
import type { FeedCommentCursor } from '../lib/api/endpoints/feed';
import { CONTENT_LIMITS } from '@kshetra/shared';
import { ContentLanguagePicker, WritingKeyboardButton } from './WritingTools';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  TextInput,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Share,
  Alert,
  StatusBar,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import FeedAttachment from './FeedAttachment';
import ContentTranslation from './ContentTranslation';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../lib/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFeedStore } from '../stores/feed';
import { useAuthStore } from '../stores/auth';
import { selectUserProfileForAccount, useUserProfileStore } from '../stores/userProfile';
import type { Post, Comment } from '../lib/feedTypes';
import PollCard from './PollCard';
import ContentGateActions from './ContentGateActions';
import ReportSheet from './ReportSheet';
import { gateContentAction, logContentAction } from '../lib/contentAccountability';
import { tapLight } from '../lib/haptics';
import {
  getLocalizedPost,
  getLocalizedComments,
  getLocalizedHashtag,
  formatLocalizedTimeAgo,
} from '../lib/seedTranslations';

const EMPTY_COMMENTS: Comment[] = [];

interface PostDetailModalProps {
  visible: boolean;
  post: Post | null;
  autoFocusReply?: boolean;
  onClose: () => void;
  onEditPost?: (post: Post) => void;
  onPostChanged?: (change: 'updated' | 'deleted') => void;
}

export default function PostDetailModal({
  visible,
  post: initialPost,
  autoFocusReply = false,
  onClose,
  onEditPost,
  onPostChanged,
}: PostDetailModalProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const feedPost = useFeedStore((state) => state.posts.find((entry) => entry.id === initialPost?.id));
  const post = onPostChanged ? initialPost : feedPost ?? initialPost;
  const [commentText, setCommentText] = useState('');
  const [commentLanguage, setCommentLanguage] = useState<string | null>(null);
  const [isSendingComment, setIsSendingComment] = useState(false);
  const hasCommentDraft = Boolean(commentText.trim());
  const closeWithDraft = useDraftDismissal(hasCommentDraft, isSendingComment, onClose);
  const editPostAfterDraft = useDraftDismissal(hasCommentDraft, isSendingComment, () => {
    if (!post) return;
    onClose();
    onEditPost?.(post);
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nextComment, setNextComment] = useState<FeedCommentCursor | null>(null);
  const [commentLoading, setCommentLoading] = useState(false);
  const [commentError, setCommentError] = useState(false);
  const [reportVisible, setReportVisible] = useState(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const commentListRef = useRef<FlatList<Comment>>(null);
  const commentsHeadingOffset = useRef<number | null>(null);
  const pageRequest = useRef(0);
  const loadPage = useFeedStore((state) => state.loadCommentPage);
  const editComment = useFeedStore((state) => state.editComment);
  const postId = post?.id;
  const load = useCallback(async (cursor: FeedCommentCursor | null) => {
    if (!postId) return;
    const request = ++pageRequest.current;
    setCommentLoading(true);
    setCommentError(false);
    try {
      const next = await loadPage(postId, cursor);
      if (request === pageRequest.current) setNextComment(next);
    } catch {
      if (request === pageRequest.current) setCommentError(true);
    } finally {
      if (request === pageRequest.current) setCommentLoading(false);
    }
  }, [postId, loadPage]);

  useEffect(() => {
    if (!visible || !postId) return;
    setEditingId(null);
    setCommentText('');
    setCommentLanguage(null);
    setNextComment(null);
    void load(null);
    return () => { pageRequest.current++; };
  }, [visible, postId, load]);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setIsKeyboardVisible(true),
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setIsKeyboardVisible(false),
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const rawComments = useFeedStore((s) => (postId ? s.comments[postId] : undefined) ?? EMPTY_COMMENTS);
  const addComment = useFeedStore((s) => s.addComment);
  const deleteComment = useFeedStore((s) => s.deleteComment);
  const retryComment = useFeedStore((s) => s.retryComment);
  const toggleCommentReaction = useFeedStore((s) => s.toggleCommentReaction);
  const toggleReaction = useFeedStore((s) => s.toggleReaction);
  const votePoll = useFeedStore((s) => s.votePoll);
  const deletePost = useFeedStore((s) => s.deletePost);
  const userId = useAuthStore((s) => s.user?.id) ?? 'anon';
  const ownProfile = useUserProfileStore((s) => selectUserProfileForAccount(s.profile, userId));
  const displayPost = post ? getLocalizedPost(post, i18n.language) : null;
  const comments = getLocalizedComments(
    rawComments.filter((c) => !c.isDeleted),
    i18n.language,
  );

  useEffect(() => {
    if (visible && autoFocusReply) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 350);
    }
  }, [visible, autoFocusReply]);

  const handleSendComment = useCallback(async () => {
    if (!post || !commentText.trim() || isSendingComment || commentLoading) return;
    if (!gateContentAction('create_comment')) return;
    tapLight();
    setIsSendingComment(true);
    const language = commentLanguage ?? (i18n.resolvedLanguage ?? i18n.language ?? 'en');
    if (editingId) {
      try {
        const previousLanguage = rawComments.find((comment) => comment.id === editingId)?.language;
        const newLanguage = commentLanguage === previousLanguage ? undefined : commentLanguage ?? undefined;
        if (!await editComment(post.id, editingId, commentText.trim(), newLanguage)) {
          Alert.alert(t('postDetail.editCommentFailed', { defaultValue: 'The edit could not be saved.' }));
          return;
        }
        setEditingId(null);
        setCommentText('');
      } finally {
        setIsSendingComment(false);
      }
      return;
    }

    const authorName = ownProfile?.displayName?.trim() || t('verification.citizen');
    const clientToken = `client_cmt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const newComment: Comment = {
      id: clientToken,
      clientToken,
      syncStatus: 'SYNCING',
      postId: post.id,
      author: {
        id: userId,
        displayName: authorName,
      },
      content: commentText.trim(),
      reactionCount: 0,
      isDeleted: false,
      language,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    try {
      const outcome = await addComment(post.id, newComment);
      if (outcome === 'failed') {
        Alert.alert(
          t('postDetail.commentFailed', { defaultValue: 'Comment not sent' }),
          useFeedStore.getState().lastError || t('postDetail.commentRetry', { defaultValue: 'Please check your connection and try again.' }),
        );
        return;
      }
      setCommentText('');
      requestAnimationFrame(() => {
        const offset = commentsHeadingOffset.current;
        if (offset !== null) commentListRef.current?.scrollToOffset({ offset, animated: true });
      });
      if (outcome === 'queued') {
        Alert.alert(
          t('postDetail.commentQueued', { defaultValue: 'Comment queued' }),
          t('postDetail.commentQueuedBody', { defaultValue: 'It will be sent when your connection returns.' }),
        );
      }
    } finally {
      setIsSendingComment(false);
    }
  }, [post, commentText, commentLanguage, rawComments, ownProfile, userId, i18n.language, i18n.resolvedLanguage, isSendingComment, commentLoading, addComment, editComment, editingId, t]);

  const handleShare = useCallback(async () => {
    if (!post) return;
    try {
      await Share.share({
        message: `${post.content.slice(0, 200)}${post.content.length > 200 ? '...' : ''}\n\n— via Poligram App`,
      });
    } catch (_) {}
  }, [post]);

  const handleDeleteSelfPost = useCallback(() => {
    if (!post) return;
    if (!gateContentAction('delete_post')) return;
    Alert.alert(
      t('postCard.deleteConfirm'),
      t('postCard.deleteConfirmBody'),
      [
        { text: t('postCard.cancel'), style: 'cancel' },
        {
          text: t('postCard.delete'),
          style: 'destructive',
          onPress: async () => {
            const deleted = await deletePost(post.id, onPostChanged ? post : undefined);
            if (!deleted) {
              Alert.alert(t('feed.deleteFailed', { defaultValue: 'Could not delete this post. Check your connection and try again.' }));
              return;
            }
            logContentAction('delete_post', {
              type: 'post',
              id: post.id,
              screenName: 'post_detail',
            });
            onClose();
            onPostChanged?.('deleted');
          },
        },
      ],
    );
  }, [post, deletePost, t, onClose]);

  const handleDeleteComment = useCallback(
    (commentId: string) => {
      if (!post) return;
      Alert.alert(
        t('postDetail.deleteComment'),
        t('postDetail.deleteCommentConfirm'),
        [
          { text: t('postCard.cancel'), style: 'cancel' },
          {
            text: t('postCard.delete'),
            style: 'destructive',
            onPress: async () => {
              const deleted = await deleteComment(post.id, commentId);
              if (!deleted) {
                Alert.alert(
                  t('postDetail.deleteCommentFailed', { defaultValue: 'Could not delete this comment. Please try again.' }),
                  useFeedStore.getState().lastError || undefined,
                );
                return;
              }
              logContentAction('delete_comment', { type: 'comment', id: commentId, screenName: 'post_detail' });
            },
          },
        ],
      );
    },
    [post, deleteComment, t],
  );

  if (!post || !displayPost) return null;

  const isOwner = post.author.id === userId;
  const isPostReacted = !!post.userReaction;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={closeWithDraft}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={[
          styles.container,
          { backgroundColor: colors.background },
          Platform.OS === 'android' && { paddingTop: StatusBar.currentHeight || 20 },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 25}
      >
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={closeWithDraft}
            style={styles.closeButton}
          >
            <Ionicons name="chevron-down" size={24} color={colors.text} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            {t('postDetail.title')}
          </Text>
          <View style={styles.headerRight}>
            <Pressable onPress={handleShare} hitSlop={8}>
              <Ionicons name="share-outline" size={20} color={colors.text} />
            </Pressable>
            {isOwner ? (
              <Pressable
                onPress={editPostAfterDraft}
                hitSlop={8}
              >
                <Ionicons name="create-outline" size={20} color={colors.primary} />
              </Pressable>
            ) : (
              <Pressable onPress={() => setReportVisible(true)} hitSlop={8}>
                <Ionicons name="flag-outline" size={19} color={colors.textMuted} />
              </Pressable>
            )}
            {isOwner && (
              <Pressable onPress={handleDeleteSelfPost} hitSlop={8}>
                <Ionicons name="trash-outline" size={19} color="#EF4444" />
              </Pressable>
            )}
          </View>
        </View>

        {/* List: Header component is the full post, rows are comments */}
        <FlatList
          ref={commentListRef}
          data={comments}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator
          ListFooterComponent={commentLoading ? <ActivityIndicator color={colors.primary} /> : (
            nextComment || commentError ? (
              <Pressable accessibilityRole="button" onPress={() => void load(nextComment)}
                style={{ alignItems: 'center', padding: 14 }}>
                <Text style={{ color: colors.primary }}>
                  {commentError ? t('postDetail.retryComments', { defaultValue: 'Retry loading comments' })
                    : t('postDetail.olderComments', { defaultValue: 'Load older comments' })}
                </Text>
              </Pressable>
            ) : null
          )}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={styles.postBodyContainer}>
            <DiscoveryGuideHint sourceScreen="feed" topic="comments" />
              {/* Author & Meta */}
              <View style={styles.authorRow}>
                <View style={[styles.avatar, { backgroundColor: colors.primaryLight }]}>
                  <Text style={[styles.avatarText, { color: colors.primary }]}>
                    {(displayPost.author.displayName || 'A').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.authorInfo}>
                  <View style={styles.authorNameRow}>
                    <Text style={[styles.authorName, { color: colors.text }]}>
                      {displayPost.author.displayName}
                    </Text>
                    {displayPost.author.isVerified && (
                      <Ionicons name="checkmark-circle" size={15} color="#10B981" />
                    )}
                  </View>
                  <Text style={[styles.postMeta, { color: colors.textMuted }]}>
                    {formatLocalizedTimeAgo(displayPost.createdAt, t)}
                    {displayPost.constituencyName ? ` · ${displayPost.constituencyName}` : ''}
                    {displayPost.stateCode ? ` (${displayPost.stateCode})` : ''}
                  </Text>
                </View>
                <View style={[styles.typePill, { backgroundColor: colors.primaryLight }]}>
                  <Text style={[styles.typePillText, { color: colors.primary }]}>
                    {t('feed.filters.' + displayPost.type, displayPost.type).toUpperCase()}
                  </Text>
                </View>
              </View>

              {/* Main Content */}
              <Text style={[styles.postText, { color: colors.text }]}>{displayPost.content}</Text>
              {displayPost.content !== displayPost.poll?.question && (
                <ContentTranslation text={displayPost.content} sourceHint={displayPost.language} />
              )}

              {/* Hashtags */}
              {displayPost.hashtags && displayPost.hashtags.length > 0 && (
                <View style={styles.hashtagRow}>
                  {displayPost.hashtags.map((tag) => (
                    <Text key={tag} style={[styles.hashtag, { color: colors.primary }]}>
                      #{getLocalizedHashtag(tag, i18n.language)}
                    </Text>
                  ))}
                </View>
              )}

              {/* Poll Card if present */}
              {displayPost.poll && (
                <View style={styles.pollWrapper}>
                  <PollCard
                    poll={displayPost.poll}
                    onVote={async (optId) => {
                      if (!gateContentAction('vote_poll')) return;
                      const saved = await votePoll(displayPost.id, optId, onPostChanged ? post : undefined);
                      if (!saved) {
                        Alert.alert(t('feed.voteFailed', { defaultValue: 'Could not record your vote. Check your connection and try again.' }));
                        return;
                      }
                      logContentAction('vote_poll', {
                        type: 'poll',
                        id: displayPost.id,
                        body: optId ?? '',
                        screenName: 'post_detail',
                      });
                      onPostChanged?.('updated');
                    }}
                  />
                </View>
              )}

              {/* Media attachments */}
              {post.media && post.media.length > 0 && (
                <View style={styles.mediaContainer}>
                  {post.media.map((item) => <FeedAttachment key={item.id} item={item} />)}
                </View>
              )}

              {/* Post Action Metrics Bar */}
              <View style={[styles.metricsBar, { borderTopColor: colors.border, borderBottomColor: colors.border }]}>
                <Pressable
                  style={styles.metricItem}
                  accessibilityRole="button"
                  accessibilityLabel={t('postCard.like')}
                  accessibilityState={{ selected: post.userReaction === 'like' }}
                  onPress={async () => {
                    if (!gateContentAction('react_post')) return;
                    const saved = await toggleReaction(post.id, 'like', onPostChanged ? post : undefined);
                    if (!saved) {
                      Alert.alert(t('feed.reactionFailed', { defaultValue: 'Could not update your reaction. Check your connection and try again.' }));
                      return;
                    }
                    logContentAction('react_post', {
                      type: 'post',
                      id: post.id,
                      body: 'like',
                      screenName: 'post_detail',
                    });
                    onPostChanged?.('updated');
                  }}
                  hitSlop={8}
                >
                  <Ionicons
                    name={isPostReacted ? 'heart' : 'heart-outline'}
                    size={20}
                    color={isPostReacted ? '#EF4444' : colors.textMuted}
                  />
                  <Text style={[styles.metricCount, { color: isPostReacted ? '#EF4444' : colors.textSecondary }]}>
                    {post.reactionCount}
                  </Text>
                </Pressable>

                <View style={styles.metricItem}>
                  <Ionicons name="chatbubble-outline" size={18} color={colors.textMuted} />
                  <Text style={[styles.metricCount, { color: colors.textSecondary }]}>
                    {t('postCard.comment', { defaultValue: 'Comments' })}
                  </Text>
                </View>

                <View style={{ marginLeft: 'auto' }}>
                  <ContentGateActions contentType="post" contentId={post.id} compact />
                </View>
              </View>

              {/* Comments Section Title */}
              <View
                style={styles.commentsHeader}
                onLayout={({ nativeEvent }) => {
                  commentsHeadingOffset.current = nativeEvent.layout.y;
                }}
              >
                <Text style={[styles.commentsTitle, { color: colors.text }]}>
                  {t('postDetail.comments')}
                </Text>
              </View>
            </View>
          }
          renderItem={({ item }) => {
            const isCommentOwner = item.author.id === userId;
            const isCommentLiked = item.userReaction === 'like';

            return (
              <View style={[styles.commentCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.commentHeader}>
                  <View style={[styles.commentAvatar, { backgroundColor: colors.primaryLight }]}>
                    <Text style={[styles.commentAvatarText, { color: colors.primary }]}>
                      {(item.author.displayName || 'U').charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.commentAuthorInfo}>
                    <View style={styles.commentAuthorRow}>
                      <Text style={[styles.commentAuthorName, { color: colors.text }]}>
                        {item.author.displayName}
                      </Text>
                      {item.author.isVerified && (
                        <Ionicons name="checkmark-circle" size={12} color="#10B981" />
                      )}
                    </View>
                    <Text style={[styles.commentTime, { color: colors.textMuted }]}>
                      {formatLocalizedTimeAgo(item.createdAt, t)}
                    </Text>
                  </View>

                  <View style={styles.commentActions}>
                    <Pressable
                      style={styles.commentLikeButton}
                      onPress={async () => {
                        if (!gateContentAction('react_post')) return;
                        const saved = await toggleCommentReaction(post.id, item.id, 'like');
                        if (!saved) {
                          Alert.alert(t('feed.reactionFailed', { defaultValue: 'Could not update your reaction. Check your connection and try again.' }));
                          return;
                        }
                        logContentAction('react_post', {
                          type: 'comment',
                          id: item.id,
                          body: 'like',
                          screenName: 'post_detail',
                        });
                      }}
                      hitSlop={6}
                    >
                      <Ionicons
                        name={isCommentLiked ? 'heart' : 'heart-outline'}
                        size={15}
                        color={isCommentLiked ? '#EF4444' : colors.textMuted}
                      />
                      {item.reactionCount > 0 && (
                        <Text
                          style={[
                            styles.commentLikeCount,
                            { color: isCommentLiked ? '#EF4444' : colors.textMuted },
                          ]}
                        >
                          {item.reactionCount}
                        </Text>
                      )}
                    </Pressable>
                    {isCommentOwner && (!item.syncStatus || item.syncStatus === 'SYNCED') && (
                      <Pressable accessibilityRole="button"
                        accessibilityLabel={t('postDetail.editComment', { defaultValue: 'Edit comment' })}
                        disabled={isSendingComment || commentLoading}
                        onPress={() => { setEditingId(item.id); setCommentText(item.content); setCommentLanguage(item.language ?? null); inputRef.current?.focus(); }}
                        hitSlop={6} style={{ marginLeft: 8 }}>
                        <Ionicons name="create-outline" size={16} color={colors.primary} />
                      </Pressable>
                    )}
                    {isCommentOwner && (!item.syncStatus || item.syncStatus === 'SYNCED') && (
                      <Pressable
                        accessibilityRole="button" accessibilityLabel={t('postDetail.deleteComment')}
                        disabled={isSendingComment || commentLoading}
                        onPress={() => handleDeleteComment(item.id)}
                        hitSlop={6}
                        style={{ marginLeft: 6 }}
                      >
                        <Ionicons name="trash-outline" size={14} color="#EF4444" />
                      </Pressable>
                    )}
                  </View>
                </View>

                <Text style={[styles.commentContent, { color: colors.text }]}>
                  {item.content}
                </Text>
                <ContentTranslation text={item.content} sourceHint={item.language} />
                {item.syncStatus && item.syncStatus !== 'SYNCED' && (
                  <Pressable
                    disabled={item.syncStatus !== 'FAILED'}
                    onPress={async () => {
                      if (item.syncStatus !== 'FAILED') return;
                      const retried = await retryComment(post.id, item.clientToken ?? item.id);
                      if (!retried) {
                        Alert.alert(
                          t('sync.retryFailed', { defaultValue: 'Could not retry this comment.' }),
                          useFeedStore.getState().lastError || undefined,
                        );
                      }
                    }}
                    style={{ alignSelf: 'flex-start', marginTop: 6 }}
                    accessibilityRole={item.syncStatus === 'FAILED' ? 'button' : undefined}
                  >
                    <Text style={{ color: item.syncStatus === 'FAILED' ? '#EF4444' : colors.textMuted, fontSize: 11 }}>
                      {item.syncStatus === 'SYNCING'
                        ? t('sync.syncing', { defaultValue: 'Syncing…' })
                        : item.syncStatus === 'QUEUED'
                          ? t('sync.queued', { defaultValue: 'Queued' })
                          : t('sync.failedRetry', { defaultValue: 'Failed · Tap to retry' })}
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          }}
          ListEmptyComponent={!commentLoading && !commentError ? (
            <View style={styles.emptyComments}>
              <Ionicons name="chatbubbles-outline" size={32} color={colors.textMuted} />
              <Text style={[styles.emptyCommentsText, { color: colors.textSecondary }]}>
                {t('postDetail.noComments')}
              </Text>
            </View>
          ) : null}
        />

        {/* Bottom Reply Bar */}
        {editingId && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 16, gap: 8 }}>
            <Text style={{ color: colors.text }}>{t('postDetail.editingComment', { defaultValue: 'Editing your comment' })}</Text>
            <Pressable accessibilityRole="button" disabled={isSendingComment} onPress={() => { setEditingId(null); setCommentText(''); }}>
              <Text style={{ color: colors.primary }}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
        )}
        <View style={{ paddingHorizontal: 16 }}>
          <ContentLanguagePicker value={commentLanguage ?? (i18n.resolvedLanguage ?? i18n.language ?? 'en')} onChange={setCommentLanguage} />
        </View>
        <View
          style={[
            styles.replyBar,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingBottom: isKeyboardVisible ? 12 : Math.max(insets.bottom, 12),
            },
          ]}
        >
          <WritingKeyboardButton compact />
          <TextInput
            ref={inputRef}
            style={[styles.replyInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
            placeholder={t('postDetail.replyPlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={commentText}
            onChangeText={setCommentText}
            multiline
            maxLength={CONTENT_LIMITS.comment}
          />
          <Pressable
            style={[
              styles.sendButton,
              { backgroundColor: colors.primary },
              (!commentText.trim() || commentLoading || isSendingComment) && styles.sendDisabled,
            ]}
            onPress={handleSendComment}
            disabled={!commentText.trim() || isSendingComment || commentLoading}
            accessibilityRole="button"
            accessibilityLabel={editingId ? t('common.save') : t('common.send', { defaultValue: 'Send' })}
          >
            <Ionicons name="send" size={16} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* Moderation Report Sheet */}
        <ReportSheet
          visible={reportVisible}
          onClose={() => setReportVisible(false)}
          targetType="post"
          targetId={post.id}
          targetLabel={post.content.slice(0, 50)}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 3,
    borderBottomWidth: 0.5,
  },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    flexShrink: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  listContent: {
    paddingBottom: 30,
  },
  postBodyContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '800',
  },
  authorInfo: {
    flex: 1,
  },
  authorNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  authorName: {
    fontSize: 16,
    fontWeight: '700',
  },
  postMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  typePill: {
    maxWidth: '40%',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typePillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  postText: {
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 12,
  },
  hashtagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 14,
  },
  hashtag: {
    fontSize: 14,
    fontWeight: '600',
  },
  pollWrapper: {
    marginBottom: 14,
  },
  mediaContainer: {
    marginBottom: 14,
    gap: 8,
  },
  mediaPreviewWrap: {
    width: '100%',
    height: 220,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#00000010',
  },
  mediaPreviewImage: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  videoPlayOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mediaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  mediaUrl: {
    flex: 1,
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  metricsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 0.5,
    borderBottomWidth: 0.5,
    gap: 20,
    marginBottom: 16,
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricCount: {
    fontSize: 13,
    fontWeight: '600',
  },
  commentsHeader: {
    marginBottom: 10,
  },
  commentsTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  commentCard: {
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  commentAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  commentAvatarText: {
    fontSize: 13,
    fontWeight: '800',
  },
  commentAuthorInfo: {
    flex: 1,
  },
  commentAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  commentAuthorName: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  commentTime: {
    fontSize: 11,
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  commentLikeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    padding: 4,
  },
  commentLikeCount: {
    fontSize: 11,
    fontWeight: '600',
  },
  commentContent: {
    fontSize: 14,
    lineHeight: 20,
    marginLeft: 36,
  },
  emptyComments: {
    alignItems: 'center',
    paddingVertical: 36,
    gap: 8,
  },
  emptyCommentsText: {
    fontSize: 13,
    fontWeight: '600',
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 0.5,
    gap: 10,
  },
  replyInput: {
    flex: 1,
    minHeight: 38,
    maxHeight: 100,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 14,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendDisabled: {
    opacity: 0.4,
  },
});
