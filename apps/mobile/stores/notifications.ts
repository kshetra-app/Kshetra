import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AlertCategory } from '../lib/notifications';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { markNotificationRead, markAllNotificationsRead } from '../lib/supabaseDataService';
import {
  isNotificationInboxOwnedBy,
  migrateNotificationInboxPersistence,
  scopeNotificationInbox,
} from '../lib/notificationInboxOwnership';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: AlertCategory;
  timestamp: number;
  read: boolean;
  data?: Record<string, unknown>;
}

interface NotificationsState {
  /** In-app notification inbox */
  items: NotificationItem[];
  /** Account that owns the persisted inbox rows; null represents a signed-out session. */
  ownerUserId: string | null;
  /** Per-category enable/disable */
  categories: Record<AlertCategory, boolean>;
  /** Global notifications enabled */
  enabled: boolean;
  /** Unread count */
  unreadCount: number;
  /** Fetching state */
  loading: boolean;

  toggleEnabled: () => void;
  toggleCategory: (cat: AlertCategory) => void;
  setOwnerUserId: (userId: string | null) => void;
  addNotification: (item: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => void;
  fetchNotifications: (userId: string) => Promise<void>;
  markRead: (id: string, userId?: string) => Promise<void>;
  markAllRead: (userId?: string, clear?: boolean) => Promise<boolean>;
  clearAll: (userId?: string) => Promise<boolean>;
  subscribeToUserNotifications: (userId: string) => () => void;
}

function mapTriggerToCategory(trigger: string): AlertCategory {
  switch (trigger) {
    case 'issue_status_change':
    case 'issue_upvote_milestone':
      return 'civic_issue';
    case 'new_headline':
      return 'constituency_updates';
    case 'post_reply':
    case 'comment_reply':
    case 'reaction':
      return 'community_activity';
    case 'poll_closed':
      return 'election_results';
    case 'constituency_alert':
      return 'constituency_updates';
    default:
      return 'app_updates';
  }
}

let inboxRevision = 0;

export const useNotificationsStore = create<NotificationsState>()(
  persist(
    (set, get) => ({
      items: [],
      ownerUserId: null,
      categories: {
        election_results: true,
        constituency_updates: true,
        new_state_added: true,
        app_updates: true,
        civic_issue: true,
        promise_update: true,
        delimitation_alert: true,
        analytics_insight: true,
        community_activity: true,
      },
      enabled: true,
      unreadCount: 0,
      loading: false,

      toggleEnabled: () =>
        set((s) => ({ enabled: !s.enabled })),

      toggleCategory: (cat) =>
        set((s) => ({
          categories: {
            ...s.categories,
            [cat]: !s.categories[cat],
          },
        })),

      setOwnerUserId: (userId) =>
        set((state) => scopeNotificationInbox(state, userId)),

      addNotification: (item) =>
        set((s) => {
          const newItem: NotificationItem = {
            ...item,
            id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: Date.now(),
            read: false,
          };
          const items = [newItem, ...s.items].slice(0, 50);
          return {
            items,
            unreadCount: items.filter((n) => !n.read).length,
          };
        }),

      fetchNotifications: async (userId: string) => {
        if (
          !isSupabaseConfigured ||
          !userId ||
          !isNotificationInboxOwnedBy(get(), userId)
        ) return;
        const revision = ++inboxRevision;
        set({ loading: true });
        try {
          const { data, error } = await supabase
            .from('notification_log')
            .select('*')
            .eq('user_id', userId)
            .is('cleared_at', null)
            .order('created_at', { ascending: false })
            .limit(50);

          if (error) throw error;
          if (data && revision === inboxRevision) {
            const mapped: NotificationItem[] = data.map((row) => ({
              id: row.id,
              title: row.title,
              body: row.body,
              category: mapTriggerToCategory(row.trigger_type),
              timestamp: new Date(row.created_at).getTime(),
              read: Boolean(row.read),
              data: row.source_post_id
                ? { postId: row.source_post_id, ...(row.data as Record<string, unknown>) }
                : (row.data as Record<string, unknown>) || undefined,
            }));
            if (!isNotificationInboxOwnedBy(get(), userId)) return;
            set({ items: mapped, unreadCount: mapped.filter((n) => !n.read).length });
          }
          if (isNotificationInboxOwnedBy(get(), userId)) set({ loading: false });
        } catch (err) {
          console.warn('[NotificationsStore] Failed to fetch notification_log:', err);
          if (isNotificationInboxOwnedBy(get(), userId)) set({ loading: false });
        }
      },

      markRead: async (id: string, userId?: string) => {
        const effectiveUserId = userId ?? get().ownerUserId ?? undefined;
        if (effectiveUserId && !isNotificationInboxOwnedBy(get(), effectiveUserId)) return;
        if (!id.startsWith('notif-') && !effectiveUserId) return;
        if (!id.startsWith('notif-') && effectiveUserId) {
          try {
            const success = await markNotificationRead(id, effectiveUserId);
            if (!success) {
              console.warn('[NotificationsStore] markNotificationRead returned false');
              return;
            }
          } catch (err) {
            console.error('[NotificationsStore] Error calling markNotificationRead:', err);
            return;
          }
        }

        // Only update local state after backend succeeds
        set((s) => {
          if (effectiveUserId && !isNotificationInboxOwnedBy(s, effectiveUserId)) return s;
          const items = s.items.map((n) =>
            n.id === id ? { ...n, read: true } : n,
          );
          return {
            items,
            unreadCount: items.filter((n) => !n.read).length,
          };
        });
      },

      markAllRead: async (userId, clear = false) => {
        const owner = userId ?? get().ownerUserId;
        if (!owner || !isNotificationInboxOwnedBy(get(), owner)) return false;
        const snapshot = new Set(get().items.map(item => item.id));
        if (!(await markAllNotificationsRead(owner, clear))) return false;
        if (!isNotificationInboxOwnedBy(get(), owner)) return false;
        ++inboxRevision;
        set(s => {
          const items = clear
            ? s.items.filter(item => !snapshot.has(item.id))
            : s.items.map(item => snapshot.has(item.id) ? { ...item, read: true } : item);
          return { items, unreadCount: items.filter(item => !item.read).length };
        });
        await get().fetchNotifications(owner);
        return true;
      },

      clearAll: (userId) => get().markAllRead(userId, true),

      subscribeToUserNotifications: (userId: string) => {
        if (!isSupabaseConfigured || !userId) return () => {};

        const channel = supabase
          .channel(`user-notif-${userId}`)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'notification_log',
              filter: `user_id=eq.${userId}`,
            },
            (payload) => {
              const row = payload.new as any;
              const newItem: NotificationItem = {
                id: row.id,
                title: row.title,
                body: row.body,
                category: mapTriggerToCategory(row.trigger_type),
                timestamp: new Date(row.created_at).getTime(),
                read: Boolean(row.read),
                data: row.source_post_id
                  ? { postId: row.source_post_id, ...row.data }
                  : row.data || undefined,
              };

              set((s) => {
                if (!isNotificationInboxOwnedBy(s, userId)) return s;
                const existing = s.items.find((i) => i.id === newItem.id);
                if (existing) return s;
                const items = [newItem, ...s.items].slice(0, 50);
                return {
                  items,
                  unreadCount: items.filter((n) => !n.read).length,
                };
              });
            },
          )
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'notification_log', filter: `user_id=eq.${userId}` },
            ({ new: row }) => {
              if (!row.read && !row.cleared_at) return;
              set(s => {
                if (!isNotificationInboxOwnedBy(s, userId)) return s;
                const items = row.cleared_at
                  ? s.items.filter(item => item.id !== row.id)
                  : s.items.map(item => item.id === row.id ? { ...item, read: true } : item);
                return { items, unreadCount: items.filter(item => !item.read).length };
              });
            },
          )
          .subscribe();

        return () => {
          supabase.removeChannel(channel);
        };
      },
    }),
    {
      name: 'kshetra-notifications',
      storage: createJSONStorage(() => AsyncStorage),
      version: 2,
      migrate: (persistedState, version) =>
        migrateNotificationInboxPersistence(persistedState, version) as unknown as NotificationsState,
    },
  ),
);
