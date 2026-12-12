import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';
import { API_BASE_URL } from '../lib/constants';

export default function ShortCover({ shortId }: { shortId: string }) {
  return (
    <Image
      accessible={false}
      cachePolicy="memory"
      contentFit="cover"
      recyclingKey={shortId}
      source={`${API_BASE_URL}/api/v1/shorts/${encodeURIComponent(shortId)}/thumbnail`}
      style={StyleSheet.absoluteFill}
    />
  );
}
