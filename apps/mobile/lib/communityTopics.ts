import { useCallback, useEffect, useState } from 'react';
import type { TFunction } from 'i18next';
import { supabase } from './supabase';
import { ISSUE_CATEGORY_CONFIG } from './lmxTypes';

interface CommunityTopic {
  code: string;
  label_key: string | null;
  labels: Record<string, string>;
  enabled: boolean;
  for_live: boolean;
  for_posts: boolean;
  sort_order: number;
}

let cached: { topics: CommunityTopic[]; expiresAt: number } | undefined;
let pending: Promise<CommunityTopic[]> | undefined;

function loadTopics(force: boolean) {
  if (pending) return pending;
  if (!force && cached && Date.now() < cached.expiresAt) return Promise.resolve(cached.topics);
  pending = Promise.resolve().then(() => supabase.from('community_topics')
    .select('code,label_key,labels,enabled,for_live,for_posts,sort_order')
    .order('sort_order').order('code'))
    .then(({ data, error }) => {
      if (error) throw error;
      const topics = (data ?? []) as CommunityTopic[];
      cached = { topics, expiresAt: Date.now() + 60_000 };
      return topics;
    }).finally(() => { pending = undefined; });
  return pending;
}

export function useCommunityTopics(enabled = true) {
  const [topics, setTopics] = useState(cached?.topics ?? []);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(cached ? 'ready' : 'loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setStatus('loading');
    void loadTopics(attempt > 0).then((list) => {
      if (!active) return;
      setTopics(list);
      setStatus('ready');
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [attempt, enabled]);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { topics, status, retry };
}

export function communityTopicLabel(topic: CommunityTopic, language: string, t: TFunction) {
  const fallback = topic.labels.en ?? topic.code;
  return topic.labels[language.split('-')[0]] ?? (topic.label_key ? t(topic.label_key, { defaultValue: fallback }) : fallback);
}

export function useLiveTopic(code: string, language: string, t: TFunction) {
  const { topics } = useCommunityTopics();
  const topic = topics.find((item) => item.code === code);
  const visual = ISSUE_CATEGORY_CONFIG[code] ?? ISSUE_CATEGORY_CONFIG.general;
  return { ...visual, name: topic ? communityTopicLabel(topic, language, t) : t(visual.labelKey) };
}
