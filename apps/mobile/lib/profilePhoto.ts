import { File } from 'expo-file-system';
import { uuid } from 'expo-modules-core';
import { supabase } from './supabase';

export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PERSONAL_VIDEO_MAX_BYTES = 12 * 1024 * 1024;
export const PERSONAL_VIDEO_SECONDS = { photo: 15, status: 30 } as const;
const PROFILE_PHOTO_TYPES: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function uploadPersonalMediaAsset(
  userId: string, kind: 'photo' | 'status', uri: string, mimeType?: string | null, video = false,
): Promise<string> {
  const file = new File(uri);
  const mime = video ? 'video/mp4' : mimeType || file.type;
  const extension = video ? 'mp4' : PROFILE_PHOTO_TYPES[mime];
  if (!file.exists || !file.size || file.size > (video ? PERSONAL_VIDEO_MAX_BYTES : PROFILE_PHOTO_MAX_BYTES) || !extension) {
    throw new Error('Invalid personal media');
  }

  const bucket = supabase.storage.from('personal-media');
  const path = `${userId}/${kind}/${uuid.v4()}.${extension}`;
  const { error } = await bucket.upload(path, await file.arrayBuffer(), { contentType: mime, upsert: false });
  if (error) throw error;
  return path;
}
