/**
 * Discovery Catalog — Typed, deterministic metadata for user goals, verified
 * feature directory entries, route contracts, and contextual guidance.
 *
 * Invariant: Zero network calls, zero AI requests, zero fabricated dynamic parameters.
 */

import { SCREEN_GUIDES as ALL_SCREEN_GUIDES } from './discoveryGuideContent';

const archivedRoutes = new Set(['/politician-portal']);

export function isArchivedDiscoveryRoute(route: string): boolean {
  return archivedRoutes.has(route);
}

export const SCREEN_GUIDES = Object.fromEntries(
  Object.entries(ALL_SCREEN_GUIDES).filter(([, guide]) => !isArchivedDiscoveryRoute(guide.verifiedRoute)),
);

export interface GoalCard {
  id: string;
  titleKey: string;
  descKey: string;
  icon: string;
  color: string;
  targetRoute?: string;
  stepsCount: number;
  badgeKey?: string;
}

export interface FeatureDirectoryItem {
  id: string;
  titleKey: string;
  descKey: string;
  category: 'civic' | 'media' | 'leadership' | 'tools';
  icon: string;
  color: string;
  route: string;
  isDynamic?: boolean;
  featureFlag?: string;
  /** Where this feature appears in the primary More menu. */
  morePlacement?: 'featured' | 'section';
  status: 'available' | 'auth_required' | 'role_required' | 'compatibility_only';
}

export interface GuideTopic {
  id: string;
  title: string;
  body: string;
  route?: string;
}

export interface ScreenGuideEntry {
  screenKey: string;
  titleKey: string;
  title: string;
  purpose: string;
  verifiedRoute: string;
  entryRoute?: string;
  category: 'primary' | 'civic' | 'media' | 'workflow';
  topics: readonly GuideTopic[];
}

export const DISCOVERY_GOALS: GoalCard[] = [
  {
    id: 'understand_my_area',
    titleKey: 'discovery.goals.understandArea.title',
    descKey: 'discovery.goals.understandArea.desc',
    icon: 'map',
    color: '#3B82F6',
    targetRoute: '/(tabs)',
    stepsCount: 3,
  },
  {
    id: 'find_representatives',
    titleKey: 'discovery.goals.findRepresentatives.title',
    descKey: 'discovery.goals.findRepresentatives.desc',
    icon: 'people',
    color: '#10B981',
    targetRoute: '/parliament',
    stepsCount: 3,
  },
  {
    id: 'stay_informed',
    titleKey: 'discovery.goals.stayInformed.title',
    descKey: 'discovery.goals.stayInformed.desc',
    icon: 'newspaper',
    color: '#F59E0B',
    targetRoute: '/(tabs)/news',
    stepsCount: 3,
  },
  {
    id: 'participate_community',
    titleKey: 'discovery.goals.participate.title',
    descKey: 'discovery.goals.participate.desc',
    icon: 'chatbubbles',
    color: '#8B5CF6',
    targetRoute: '/(tabs)/community',
    stepsCount: 3,
  },
  {
    id: 'understand_elections',
    titleKey: 'discovery.goals.electionsGov.title',
    descKey: 'discovery.goals.electionsGov.desc',
    icon: 'stats-chart',
    color: '#EC4899',
    targetRoute: '/live-election',
    stepsCount: 3,
  },
  {
    id: 'leadership_journey',
    titleKey: 'discovery.goals.leadershipJourney.title',
    descKey: 'discovery.goals.leadershipJourney.desc',
    icon: 'school',
    color: '#6366F1',
    targetRoute: '/leadership-academy',
    stepsCount: 3,
  },
];

export const FEATURE_DIRECTORY: FeatureDirectoryItem[] = ([
  // Civic & Representation
  {
    id: 'civic_dashboard',
    titleKey: 'more.tiles.civicDashboard',
    descKey: 'discovery.features.civicDashboard.desc',
    category: 'civic',
    icon: 'pulse',
    color: '#0D9488',
    route: '/dashboard',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'parliament',
    titleKey: 'profileExtended.parliamentMPs',
    descKey: 'parliament.directoryDescription',
    category: 'civic',
    icon: 'business',
    color: '#C5A059',
    route: '/parliament',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'civic_metrics',
    titleKey: 'discovery.features.civicMetrics.title',
    descKey: 'discovery.features.civicMetrics.desc',
    category: 'civic',
    icon: 'bar-chart',
    color: '#059669',
    route: '/civic-metrics',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'local_bodies',
    titleKey: 'discovery.features.localBodies.title',
    descKey: 'localBodies.ruralDirectoryDescription',
    category: 'civic',
    icon: 'git-network',
    color: '#D97706',
    route: '/local-bodies',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'departments',
    titleKey: 'discovery.features.departments.title',
    descKey: 'discovery.features.departments.desc',
    category: 'civic',
    icon: 'shield',
    color: '#4F46E5',
    route: '/departments/dashboard',
    status: 'available',
  },
  {
    id: 'delimitation',
    titleKey: 'more.tiles.delimitation',
    descKey: 'delimitationProposal.title',
    category: 'civic',
    icon: 'git-branch',
    color: '#B45309',
    route: '/delimitation',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'live_election',
    titleKey: 'more.tiles.electionResults',
    descKey: 'electionArchive.menuDescription',
    category: 'civic',
    icon: 'radio',
    color: '#E11D48',
    route: '/live-election',
    morePlacement: 'section',
    status: 'available',
  },

  // Community & Media
  {
    id: 'community_feed',
    titleKey: 'tabs.feed',
    descKey: 'discovery.features.communityFeed.desc',
    category: 'media',
    icon: 'chatbubbles',
    color: '#4F8EF7',
    route: '/(tabs)/community',
    status: 'available',
  },
  {
    id: 'news',
    titleKey: 'tabs.news',
    descKey: 'discovery.features.news.desc',
    category: 'media',
    icon: 'newspaper',
    color: '#F59E0B',
    route: '/(tabs)/news',
    status: 'available',
  },
  {
    id: 'journalist_newsroom',
    titleKey: 'discovery.features.newsroom.title',
    descKey: 'discovery.features.newsroom.desc',
    category: 'media',
    icon: 'mic',
    color: '#0284C7',
    route: '/journalist',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'poligram_live',
    titleKey: 'more.tiles.kshetraLive',
    descKey: 'discovery.features.poligramLive.desc',
    category: 'media',
    icon: 'videocam',
    color: '#DC2626',
    route: '/(tabs)/live',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'shorts',
    titleKey: 'tabs.shorts',
    descKey: 'discovery.features.shorts.desc',
    category: 'media',
    icon: 'play-circle',
    color: '#7C3AED',
    route: '/(tabs)/shorts',
    morePlacement: 'section',
    status: 'available',
  },

  // Leadership & Campaigns
  {
    id: 'pages_leaders',
    titleKey: 'pages.screenTitle',
    descKey: 'discovery.features.pagesLeaders.desc',
    category: 'leadership',
    icon: 'people',
    color: '#2563EB',
    route: '/pages',
    morePlacement: 'featured',
    status: 'available',
  },
  {
    id: 'leadership_academy',
    titleKey: 'more.tiles.leadershipAcademy',
    descKey: 'discovery.features.leadershipAcademy.desc',
    category: 'leadership',
    icon: 'school',
    color: '#D97706',
    route: '/leadership-academy',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'politician_portal',
    titleKey: 'discovery.features.politicianPortal.title',
    descKey: 'discovery.features.politicianPortal.desc',
    category: 'leadership',
    icon: 'briefcase',
    color: '#059669',
    route: '/politician-portal',
    morePlacement: 'section',
    status: 'role_required',
  },
  {
    id: 'campaign_manager',
    titleKey: 'more.tiles.campaignManager',
    descKey: 'discovery.features.campaignManager.desc',
    category: 'leadership',
    icon: 'megaphone',
    color: '#4F8EF7',
    route: '/campaign-manager',
    morePlacement: 'section',
    status: 'available',
  },

  // Tools & Account
  {
    id: 'search',
    titleKey: 'common.search',
    descKey: 'discovery.features.search.desc',
    category: 'tools',
    icon: 'search',
    color: '#4B5563',
    route: '/search',
    status: 'available',
  },
  {
    id: 'ai_assistant',
    titleKey: 'more.tiles.aiAssistant',
    descKey: 'discovery.features.aiAssistant.desc',
    category: 'tools',
    icon: 'sparkles',
    color: '#F59E0B',
    route: '/ai-chat',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'profile',
    titleKey: 'more.tiles.profile',
    descKey: 'discovery.features.profile.desc',
    category: 'tools',
    icon: 'person',
    color: '#4F8EF7',
    route: '/(tabs)/profile',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'messages',
    titleKey: 'discovery.features.messages.title',
    descKey: 'discovery.features.messages.desc',
    category: 'tools',
    icon: 'mail',
    color: '#2563EB',
    route: '/messages',
    morePlacement: 'section',
    status: 'auth_required',
  },
  {
    id: 'invite_friends',
    titleKey: 'invite.title',
    descKey: 'invite.menuDescription',
    category: 'tools',
    icon: 'person-add-outline',
    color: '#145C68',
    route: '/invite',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'notifications',
    titleKey: 'profile.notifications',
    descKey: 'discovery.features.notifications.desc',
    category: 'tools',
    icon: 'notifications',
    color: '#F59E0B',
    route: '/notifications',
    morePlacement: 'section',
    status: 'available',
  },
  {
    id: 'notification_settings',
    titleKey: 'profileExtended.notificationSettings',
    descKey: 'discovery.features.notificationSettings.desc',
    category: 'tools',
    icon: 'settings',
    color: '#8B5CF6',
    route: '/notification-settings',
    status: 'available',
  },
  {
    id: 'moderation_queue',
    titleKey: 'more.tiles.moderation',
    descKey: 'discovery.features.moderation.desc',
    category: 'tools',
    icon: 'shield-half',
    color: '#EC4899',
    route: '/moderation',
    morePlacement: 'section',
    status: 'role_required',
  },
] satisfies FeatureDirectoryItem[]).filter((item) => !isArchivedDiscoveryRoute(item.route));

export const MORE_MENU_CATEGORIES = ['civic', 'leadership', 'media', 'tools'] as const;

export function getMoreMenuSections() {
  return MORE_MENU_CATEGORIES.map((category) => ({
    category,
    items: FEATURE_DIRECTORY.filter(
      (item) => item.morePlacement === 'section' && item.category === category,
    ),
  }));
}

export function getFeaturedMoreItem(): FeatureDirectoryItem | undefined {
  return FEATURE_DIRECTORY.find((item) => item.morePlacement === 'featured');
}

const GUIDE_ALIASES: Record<string, string> = {
  delimitation: 'delimitation_index',
  'delimitation-index': 'delimitation_index',
  'delimitation-impact': 'delimitation_index',
  'delimitation-simulator': 'delimitation_index',
  'delimitation-state': 'delimitation_index',
  live: 'live_feed',
  'live-go-live': 'go_live',
  'live-moderation': 'live_moderation_queue',
  pages: 'pages_leaders',
  issue: 'issue_detail',
  constituency: 'constituency_detail',
  legislator: 'legislator_profile',
  representative: 'representative_profile',
  user: 'user_profile',
  'auth-signin': 'auth_sign_in',
  messages: 'messages_index',
  'message-thread': 'messages_thread',
};

export function getDiscoveryGuide(key: string): ScreenGuideEntry | undefined {
  const id = GUIDE_ALIASES[key] ?? key.replace(/-/g, '_');
  return Object.hasOwn(SCREEN_GUIDES, id) ? SCREEN_GUIDES[id] : undefined;
}

export function guideEntryRoute(guide: ScreenGuideEntry, topic?: GuideTopic): string | undefined {
  const route = topic?.route ?? guide.entryRoute ?? guide.verifiedRoute;
  return route.includes('[') ? undefined : route;
}

export interface GuideMatch {
  guide: ScreenGuideEntry;
  topic?: GuideTopic;
}

function searchWords(text: string): string {
  return text.normalize('NFKC').toLocaleLowerCase().replace(/[_/-]/g, ' ');
}

export function searchDiscoveryCatalog(
  query: string,
  t: (key: string, opts?: { defaultValue: string }) => string,
) {
  const terms = searchWords(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) {
    return { goals: DISCOVERY_GOALS, features: FEATURE_DIRECTORY, guides: [] as GuideMatch[] };
  }
  const matches = (...fields: string[]) => {
    const searchable = searchWords(fields.join(' '));
    return terms.every((word) => searchable.includes(word));
  };
  const goals = DISCOVERY_GOALS.filter((goal) =>
    matches(goal.id, t(goal.titleKey, { defaultValue: '' }), t(goal.descKey, { defaultValue: '' })),
  );
  const features = FEATURE_DIRECTORY.filter((feature) =>
    matches(
      feature.id,
      t(feature.titleKey, { defaultValue: '' }),
      t(feature.descKey, { defaultValue: '' }),
    ),
  );
  const guides: GuideMatch[] = [];
  for (const guide of Object.values(SCREEN_GUIDES)) {
    const title = t(guide.titleKey, { defaultValue: guide.title });
    const hits = guide.topics.filter((topic) =>
      matches(title, guide.title, topic.title, topic.body),
    );
    if (hits.length && !matches(title, guide.title, guide.screenKey)) {
      guides.push(...hits.map((topic) => ({ guide, topic })));
    } else if (
      hits.length ||
      matches(title, guide.title, guide.screenKey, guide.purpose) ||
      features.some((feature) => feature.route === guide.verifiedRoute)
    ) {
      guides.push({ guide });
    }
  }
  return { goals, features, guides };
}
