import { useState } from 'react';
import { Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { launchImageLibraryAsync, type ImagePickerAsset } from 'expo-image-picker';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { useTheme } from '../../lib/theme';

type Destination = 'WhatsApp chat' | 'WhatsApp Status' | 'Facebook';

const destinations: Destination[] = ['WhatsApp chat', 'WhatsApp Status', 'Facebook'];

export default function CampaignOutreachComposer() {
  const { colors } = useTheme();
  const [destination, setDestination] = useState<Destination>('WhatsApp chat');
  const [message, setMessage] = useState('');
  const [phone, setPhone] = useState('');
  const [creative, setCreative] = useState<ImagePickerAsset | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const text = message.trim();
  const cleanPhone = phone.trim().replace(/[\s()-]/g, '');
  const validPhone = !cleanPhone || /^\+[1-9]\d{7,14}$/.test(cleanPhone);
  const directChat = destination === 'WhatsApp chat' && Boolean(cleanPhone);

  const selectCreative = async () => {
    setFeedback('');
    setBusy(true);
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images', 'videos'] });
      if (!result.canceled) setCreative(result.assets[0]);
    } catch {
      setFeedback('Could not open your media library. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    setFeedback('');
    setBusy(true);
    try {
      if (creative) {
        if (!(await isAvailableAsync())) {
          setFeedback('File sharing is unavailable on this device.');
          return;
        }
        await shareAsync(creative.uri, { mimeType: creative.mimeType });
      } else if (directChat) {
        await Linking.openURL(
          `https://wa.me/${cleanPhone.slice(1)}?text=${encodeURIComponent(text)}`,
        );
      } else {
        await Share.share({ message: text });
      }
    } catch {
      setFeedback('Could not open the destination. Check that the app is installed and try again.');
    } finally {
      setBusy(false);
    }
  };

  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, { borderColor: colors.primary, opacity: disabled ? 0.5 : 1 }]}
    >
      <Text style={{ color: colors.primary, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {reviewing ? 'Review your campaign' : 'Create an outreach campaign'}
      </Text>
      {!reviewing ? (
        <>
          <Text style={{ color: colors.text }}>1. Where do you want to share?</Text>
          {destinations.map((item) => (
            <Pressable
              key={item}
              accessibilityRole="radio"
              accessibilityState={{ checked: item === destination }}
              onPress={() => { setDestination(item); setFeedback(''); }}
              style={[styles.button, { borderColor: item === destination ? colors.primary : colors.border }]}
            >
              <Text style={{ color: colors.text }}>{item === destination ? '✓  ' : ''}{item}</Text>
            </Pressable>
          ))}
          <Text style={{ color: colors.textSecondary }}>
            Voice calls are currently unavailable for live dispatch.
          </Text>
          <Text style={{ color: colors.text }}>2. What do you want to share?</Text>
          <TextInput
            accessibilityLabel="Campaign message"
            placeholder="Write your message"
            placeholderTextColor={colors.textSecondary}
            multiline
            value={message}
            onChangeText={setMessage}
            style={[styles.input, { color: colors.text, borderColor: colors.border }]}
          />
          {button(creative ? 'Replace photo or video' : 'Add photo or video', selectCreative, busy)}
          {creative && button('Remove attachment', () => setCreative(null), busy)}
          {destination === 'WhatsApp chat' && !creative && (
            <>
              <Text style={{ color: colors.text }}>3. Add a mobile number or choose a chat later</Text>
              <TextInput
                accessibilityLabel="Mobile number with country code"
                placeholder="+91 followed by the mobile number"
                placeholderTextColor={colors.textSecondary}
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
                style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              />
              {!validPhone && <Text style={{ color: colors.text }}>Enter a valid number with its country code.</Text>}
            </>
          )}
        </>
      ) : (
        <>
          <Text style={{ color: colors.text }}>{destination}</Text>
          {directChat && !creative && <Text style={{ color: colors.text }}>Recipient {cleanPhone}</Text>}
          {Boolean(text) && <Text selectable style={{ color: colors.text }}>{text}</Text>}
          <Text style={{ color: colors.textSecondary }}>
            {creative && text
              ? 'The share sheet opens with your attachment. Long-press the message above to copy it, then paste it as a caption in the destination app.'
              : 'Complete the share in the destination app.'}
          </Text>
          {!(directChat && !creative) && (
            <Text style={{ color: colors.textSecondary }}>
              {destination === 'WhatsApp Status'
                ? 'Choose WhatsApp, then My Status, if available.'
                : `Choose ${destination === 'Facebook' ? 'Facebook' : 'WhatsApp and the intended chat'} in the share sheet.`}
            </Text>
          )}
        </>
      )}
      {creative && (creative.type === 'image'
        ? <Image accessibilityLabel="Selected campaign image" source={{ uri: creative.uri }} style={styles.preview} resizeMode="contain" />
        : <Text style={{ color: colors.text }}>{creative.fileName || 'Video attached'}</Text>)}
      {Boolean(feedback) && <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>{feedback}</Text>}
      {reviewing ? (
        <>
          {button(directChat && !creative ? 'Open WhatsApp chat' : 'Open share sheet', share, busy)}
          {button('Edit campaign', () => { setReviewing(false); setFeedback(''); }, busy)}
        </>
      ) : button('Review campaign', () => { setFeedback(''); setReviewing(true); },
        busy || (!text && !creative) || (directChat && !creative && !validPhone))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700' },
  button: { minHeight: 48, justifyContent: 'center', padding: 12, borderWidth: 1, borderRadius: 8 },
  input: { padding: 12, borderWidth: 1, borderRadius: 8, minHeight: 48 },
  preview: { width: '100%', height: 200 },
});
