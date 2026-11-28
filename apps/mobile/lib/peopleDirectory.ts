import { isSupabaseConfigured, supabase } from './supabase';

export type DirectoryPerson = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
  isVerified: boolean;
};

export const PEOPLE_QUERY_MAX_LENGTH = 80;
const PAGE_SIZE = 20;

export async function searchPeople(query: string, offset: number, signal: AbortSignal) {
  if (!isSupabaseConfigured) throw new Error('People search is unavailable');
  const { data, error } = await supabase.rpc('search_discoverable_people', {
    p_query: query,
    p_offset: offset,
  }).abortSignal(signal);
  if (error) throw error;
  const rows = (data ?? []) as Array<{
    user_id: string;
    display_name: string;
    avatar_url: string | null;
    role: string;
    verified: boolean;
  }>;
  return {
    people: rows.slice(0, PAGE_SIZE).map((row): DirectoryPerson => ({
      id: row.user_id,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      role: row.role,
      isVerified: row.verified,
    })),
    nextOffset: rows.length > PAGE_SIZE && offset < 500 ? offset + PAGE_SIZE : null,
  };
}

export async function readPeopleDiscoverability(userId: string) {
  if (!isSupabaseConfigured) throw new Error('Profile settings are unavailable');
  const { data, error } = await supabase
    .from('user_profiles')
    .select('people_search_enabled')
    .eq('user_id', userId)
    .single();
  if (error || typeof data?.people_search_enabled !== 'boolean') {
    throw error ?? new Error('Profile settings are unavailable');
  }
  return data.people_search_enabled;
}

export async function savePeopleDiscoverability(userId: string, enabled: boolean) {
  if (!isSupabaseConfigured) throw new Error('Profile settings are unavailable');
  const { data, error } = await supabase.rpc('set_my_people_discoverability', {
    p_owner: userId,
    p_enabled: enabled,
  });
  if (error || data !== enabled) throw error ?? new Error('Profile setting was not saved');
  return data;
}
