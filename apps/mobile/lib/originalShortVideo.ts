import { Directory, File, Paths } from 'expo-file-system';
import { CONTENT_LIMITS } from '@kshetra/shared';
import { supabase } from './supabase';

const BUCKET = 'short-videos';
const PATH = /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.mp4$/;

export async function uploadOriginalShortVideo(uri: string, userId: string, shortId: string) {
  const file = new File(uri);
  if (!file.exists || !file.size || file.size > CONTENT_LIMITS.short.maxBytes) {
    throw new Error('Choose an MP4 video up to 25 MB.');
  }
  const path = `${userId}/${shortId}.mp4`;
  if (!PATH.test(path)) throw new Error('Sign in again to upload this video.');
  const { error } = await supabase.storage.from(BUCKET).upload(path, await file.arrayBuffer(), {
    contentType: 'video/mp4',
    upsert: false,
  });
  if (error && !/already exists|duplicate/i.test(error.message)) {
    throw new Error('Could not upload the video. Check your connection and try again.');
  }
  return path;
}

export async function resolveOriginalShortVideo(path: string) {
  if (!PATH.test(path)) return null;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
  return error ? null : data?.signedUrl ?? null;
}

export async function downloadOriginalShortVideo(path: string, title: string): Promise<string | null> {
  if (!PATH.test(path)) throw new Error('Invalid Short media path');
  let folder: Directory;
  try {
    // The SDK wraps its picked directory in the public Directory class at runtime.
    folder = await Directory.pickDirectoryAsync() as Directory;
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ERR_PICKER_CANCELLED') {
      return null;
    }
    throw error;
  }

  const url = await resolveOriginalShortVideo(path);
  if (!url) throw new Error('Short media is unavailable');
  const id = path.split('/')[1].slice(0, -4);
  const fileTitle = Array.from(title.trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')).slice(0, 60).join('');
  const filename = `${fileTitle || 'Poligram'}-${id.slice(0, 8)}.mp4`;
  const temporary = new File(Paths.cache, `short-${id}-${Date.now()}.mp4`);
  let saved: File | undefined;
  try {
    const downloaded = await File.downloadFileAsync(url, temporary);
    if (downloaded.size <= 0 || downloaded.size > CONTENT_LIMITS.short.maxBytes) {
      throw new Error('Invalid downloaded Short size');
    }
    saved = folder.createFile(filename, 'video/mp4');
    saved.write(await downloaded.bytes());
    if (saved.size !== downloaded.size) throw new Error('The Short could not be saved completely');
    return saved.name;
  } catch (error) {
    if (saved?.exists) saved.delete();
    throw error;
  } finally {
    if (temporary.exists) temporary.delete();
  }
}
