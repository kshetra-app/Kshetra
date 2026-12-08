import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { CONTENT_LIMITS } from '@kshetra/shared';
import { supabase } from '../lib/supabase';

const run = promisify(execFile);
export const PERSONAL_MEDIA_BUCKET = 'personal-media';
const PERSONAL_VIDEO_BYTES = CONTENT_LIMITS.personalMedia.videoBytes;
const PERSONAL_VIDEO_SECONDS = CONTENT_LIMITS.personalMedia.videoSeconds;
let activeJobs = 0;

export class PersonalVideoUnavailable extends Error {}

export function personalVideoCover(playback: string) {
  return playback.replace(/\.play\.mp4$/, '.cover.jpg');
}

/** Create predictable playback and a still cover using the API's existing FFmpeg runtime. */
export async function preparePersonalVideo(
  source: string,
  kind: keyof typeof PERSONAL_VIDEO_SECONDS,
) {
  if (activeJobs >= 2) throw new PersonalVideoUnavailable();
  activeJobs++;
  let folder: string | undefined;
  try {
    const storage = supabase.storage.from(PERSONAL_MEDIA_BUCKET);
    const download = await storage.download(source);
    if (download.error) {
      if (/not found|does not exist/i.test(download.error.message)) return null;
      throw new PersonalVideoUnavailable();
    }
    if (!download.data?.size || download.data.size > PERSONAL_VIDEO_BYTES) return null;
    folder = await mkdtemp(join(tmpdir(), 'poligram-personal-video-'));
    const input = join(folder, 'source.mp4');
    const video = join(folder, 'video.mp4');
    const cover = join(folder, 'cover.jpg');
    await writeFile(input, new Uint8Array(await download.data.arrayBuffer()));
    try {
      const { stdout } = await run(
        'ffprobe',
        [
          '-v',
          'error',
          '-protocol_whitelist',
          'file',
          '-f',
          'mov',
          '-show_entries',
          'format=duration:stream=codec_type,width,height:stream_disposition=attached_pic',
          '-of',
          'json',
          input,
        ],
        { timeout: 6000, maxBuffer: 64 * 1024, windowsHide: true },
      );
      const inspected = JSON.parse(stdout) as {
        format?: { duration?: string };
        streams?: {
          codec_type?: string;
          width?: number;
          height?: number;
          disposition?: { attached_pic?: number };
        }[];
      };
      const duration = Number(inspected.format?.duration);
      const index = Array.isArray(inspected.streams)
        ? inspected.streams.findIndex(
            (stream) => stream.codec_type === 'video' && !stream.disposition?.attached_pic,
          )
        : -1;
      const stream = inspected.streams?.[index];
      if (
        !Number.isFinite(duration) ||
        duration <= 0 ||
        duration > PERSONAL_VIDEO_SECONDS[kind] + 0.25 ||
        !stream?.width ||
        !stream?.height ||
        stream.width > 4096 ||
        stream.height > 4096
      )
        return null;

      await run(
        'ffmpeg',
        [
          '-nostdin',
          '-v',
          'error',
          '-threads',
          '2',
          '-protocol_whitelist',
          'file',
          '-f',
          'mov',
          '-i',
          input,
          '-map',
          `0:${index}`,
          '-map',
          '0:a:0?',
          '-map_metadata',
          '-1',
          '-map_chapters',
          '-1',
          '-t',
          String(PERSONAL_VIDEO_SECONDS[kind]),
          '-filter_threads',
          '1',
          '-vf',
          'scale=720:720:force_original_aspect_ratio=decrease:force_divisible_by=2,fps=30',
          '-c:v',
          'libx264',
          '-threads',
          '2',
          '-preset',
          'veryfast',
          '-crf',
          '24',
          '-maxrate',
          '1500k',
          '-bufsize',
          '3000k',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '80k',
          '-movflags',
          '+faststart',
          video,
        ],
        { timeout: 55_000, maxBuffer: 64 * 1024, windowsHide: true },
      );
      await run(
        'ffmpeg',
        [
          '-nostdin',
          '-v',
          'error',
          '-protocol_whitelist',
          'file',
          '-i',
          video,
          '-frames:v',
          '1',
          '-threads',
          '1',
          '-q:v',
          '4',
          cover,
        ],
        { timeout: 6000, maxBuffer: 64 * 1024, windowsHide: true },
      );
    } catch (error) {
      const failure = error as NodeJS.ErrnoException & { killed?: boolean };
      if (failure.code === 'ENOENT' || failure.killed) throw new PersonalVideoUnavailable();
      return null;
    }
    const playback = source.replace(/\.mp4$/, '.play.mp4');
    const objects = await Promise.all([
      storage.upload(playback, await readFile(video), { contentType: 'video/mp4', upsert: false }),
      storage.upload(personalVideoCover(playback), await readFile(cover), {
        contentType: 'image/jpeg',
        upsert: false,
      }),
    ]);
    if (
      objects.some(
        (result) => result.error && !/already exists|duplicate/i.test(result.error.message),
      )
    ) {
      throw new PersonalVideoUnavailable();
    }
    return playback;
  } finally {
    activeJobs--;
    if (folder) await rm(folder, { recursive: true, force: true }).catch(() => {});
  }
}
