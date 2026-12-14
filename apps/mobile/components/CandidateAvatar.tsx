/**
 * CandidateAvatar — Smart avatar component for Indian politicians.
 *
 * Renders professional initials immediately, then overlays real photo
 * from Wikipedia when available. Photos are fetched asynchronously and
 * cached in-memory for the session.
 *
 * Usage:
 *   <CandidateAvatar name="Narendra Modi" party="BJP" size={64} />
 */
import React, { useState, useEffect, memo, useMemo } from 'react';
import { View, Image, Text, StyleSheet } from 'react-native';
import { Pressable } from './ControlTour';
import { getPartyColor } from '../lib/constants';
import { fetchWikipediaPhoto, getCachedPhoto, getStaticPhoto, hasKnownPhoto, getSmartInitials } from '../lib/candidatePhotos';

interface CandidateAvatarProps {
  name: string;
  party: string;
  size: number;
  /** Record-associated photo URL supplied by the caller, when available. */
  photoUrl?: string;
  /** Disable name-based/cache/Wikipedia photos when identity is not verified for this record. */
  allowUnverifiedFallback?: boolean;
  /** Border width (default: 2) */
  borderWidth?: number;
  /** Called when the avatar is tapped — receives the resolved image URI */
  onPress?: (imageUri: string | null) => void;
}

function getInitials(name: string): string {
  return getSmartInitials(name);
}

function sanitizePhotoUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed.startsWith('http')) return null;
  if (trimmed.includes('.svg') || trimmed.includes('LokSabha2024/photos/')) return null;
  // Upgrade http:// to https://
  return trimmed.replace(/^http:\/\//i, 'https://');
}

export default memo(function CandidateAvatar({
  name,
  party,
  size,
  photoUrl,
  allowUnverifiedFallback = true,
  borderWidth = 2,
  onPress,
}: CandidateAvatarProps) {
  // 1. Instant static resolution (e.g. Chief Ministers, PM, seed photos, MMKV cache, static map)
  const staticPhoto = useMemo(() => {
    const raw = photoUrl || (allowUnverifiedFallback ? getStaticPhoto(name) || getCachedPhoto(name) : null);
    return sanitizePhotoUrl(raw);
  }, [name, photoUrl, allowUnverifiedFallback]);

  const [remoteUrl, setRemoteUrl] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  // Clear previous remoteUrl and errors when name or static photo changes
  useEffect(() => {
    setRemoteUrl(null);
    setImgError(false);
  }, [name, staticPhoto]);

  // 2. Fallback to Wikipedia API only if static photo is absent and politician is known
  useEffect(() => {
    if (staticPhoto || !allowUnverifiedFallback) return;
    if (!hasKnownPhoto(name)) return;

    let mounted = true;
    fetchWikipediaPhoto(name).then((url) => {
      if (mounted && url) {
        setRemoteUrl(url);
        setImgError(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, [name, staticPhoto, allowUnverifiedFallback]);

  const partyColor = getPartyColor(party);
  const initials = getInitials(name);
  const innerSize = size - borderWidth * 2;

  const resolvedUri = staticPhoto || remoteUrl;
  const imageUri = !imgError && resolvedUri ? resolvedUri : null;

  const containerStyle = [
    styles.container,
    {
      width: size,
      height: size,
      borderRadius: size / 2,
      borderWidth,
      borderColor: partyColor,
      backgroundColor: '#1F2937',
    },
  ];

  const content = (
    <>
      {/* Initials background (always visible behind image) */}
      <View
        style={[
          styles.initialsContainer,
          {
            width: innerSize,
            height: innerSize,
            borderRadius: innerSize / 2,
            backgroundColor: partyColor + '25',
          },
        ]}
      >
        <Text
          style={[
            styles.initials,
            { fontSize: innerSize * 0.35, color: partyColor },
          ]}
        >
          {initials}
        </Text>
      </View>

      {/* Real photo overlay */}
      {imageUri && (
        <Image
          key={imageUri}
          testID="candidate-avatar-photo"
          source={{
            uri: imageUri,
            headers: {
              'User-Agent': 'PoligramApp/1.0 (https://kshetra.app; contact@kshetra.app)',
            },
          }}
          style={{
            position: 'absolute',
            top: borderWidth,
            left: borderWidth,
            width: innerSize,
            height: innerSize,
            borderRadius: innerSize / 2,
          }}
          resizeMode="cover"
          fadeDuration={0}
          onError={() => setImgError(true)}
        />
      )}
    </>
  );

  if (onPress) {
    return (
      <Pressable onPress={() => onPress(imageUri || resolvedUri)} style={containerStyle}>
        {content}
      </Pressable>
    );
  }

  return <View style={containerStyle}>{content}</View>;
});

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  initialsContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  initials: {
    fontWeight: '800',
    letterSpacing: 1,
  },
  photo: {
    position: 'absolute',
  },
});
