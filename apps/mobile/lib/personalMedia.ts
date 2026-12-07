import { apiClient } from './api';
import { API_BASE_URL } from './constants';

export type MediaKind = 'photo' | 'status';
export type MediaAudience = 'everyone' | 'connections' | 'selected' | 'only_me';
export type PersonalMediaItem = {
  version: string;
  image: string | null;
  video?: string | null;
  text: string | null;
  expiresAt: string | null;
  active: boolean;
  audience?: MediaAudience;
  selectedIds?: string[];
};
export type PersonalMedia = { photo: PersonalMediaItem | null; status: PersonalMediaItem | null };
export type AudiencePerson = { id: string; display_name: string };

export async function loadPersonalMedia(id: string, authenticated: boolean) {
  return (await apiClient.get<PersonalMedia>(
    `/api/v1/users/${encodeURIComponent(id)}/personal-media`,
    { authPolicy: authenticated ? 'authenticated' : 'public' },
  )).data;
}

export async function listMediaConnections(q: string, offset: number) {
  return (await apiClient.get<{ people: AudiencePerson[]; next: number | null }>(
    '/api/v1/users/me/personal-media-connections', { query: { q, offset } },
  )).data;
}

export async function savePersonalMedia(kind: MediaKind, data: {
  expectedVersion: string | null;
  path?: string | null;
  text: string | null;
  audience: MediaAudience;
  selectedIds: string[];
}) {
  const timeoutMs = data.path?.endsWith('.mp4') ? 60_000 : 10_000;
  return (await apiClient.put<{ version: string }>(`/api/v1/users/me/personal-media/${kind}`, data,
    { timeoutMs, totalBudgetMs: timeoutMs })).data;
}

export async function removePersonalMedia(kind: MediaKind, version?: string) {
  await apiClient.delete(`/api/v1/users/me/personal-media/${kind}`, version ? { query: { version } } : undefined);
}

export function personalMediaImage(path: string | undefined | null, token?: string) {
  if (!path || !/^\/api\/v1\/users\/[0-9a-f-]{36}\/personal-media\/(photo|status)\/[0-9a-f-]{36}$/i.test(path)) return undefined;
  return { uri: API_BASE_URL + path, ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}) };
}

export function personalMediaVideo(path: string | undefined | null, token?: string) {
  const image = path?.endsWith('.mp4') ? personalMediaImage(path.slice(0, -4), token) : undefined;
  return image ? { ...image, uri: `${image.uri}.mp4`, useCaching: false } : undefined;
}
