import { requireOptionalNativeModule } from 'expo';
import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './ControlTour';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../lib/theme';

type Translator = {
  supportsLanguage(language: string): boolean;
  translate(text: string, sourceHint: string | null, target: string): Promise<string | null>;
};

const translator = requireOptionalNativeModule<Translator>('PoligramContentTranslation');

const attributionLight = require('../assets/translation/greyscale-short.png');
const attributionDark = require('../assets/translation/white-short.png');
const translationInfo = 'https://cloud.google.com/translate/attribution#disclaimer';

type Props = { text: string; sourceHint?: string | null; onDark?: boolean };

export default function ContentTranslation({ text, sourceHint, onDark }: Props) {
  const { i18n } = useTranslation();
  const target = i18n?.language?.split('-')[0].toLowerCase();
  if (!text.trim() || !target || !translator?.supportsLanguage(target)) return null;

  return (
    <TranslationAction
      key={JSON.stringify([text, sourceHint, target])}
      translator={translator}
      text={text}
      sourceHint={sourceHint}
      target={target}
      onDark={onDark}
    />
  );
}

function TranslationAction({
  translator,
  text,
  sourceHint,
  target,
  onDark = false,
}: Props & { translator: Translator; target: string }) {
  const { t } = useTranslation();
  const { colors, isDark } = useTheme();
  const textColor = onDark ? '#FFFFFF' : colors.text;
  const [translated, setTranslated] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<'sameLanguage' | 'unavailable' | null>(null);
  const inFlight = useRef(false);

  async function toggleTranslation() {
    if (inFlight.current) return;
    if (translated) {
      setVisible(!visible);
      return;
    }

    inFlight.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await translator.translate(text, sourceHint ?? null, target);
      if (result === null) {
        setNotice('sameLanguage');
      } else if (result.trim() && result.trim() !== text.trim()) {
        setTranslated(result);
        setVisible(true);
      } else {
        setNotice('unavailable');
      }
    } catch {
      setNotice('unavailable');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      {visible && translated && (
        <View style={styles.result} accessibilityLiveRegion="polite">
          <Text selectable style={[styles.translation, { color: textColor }]}>
            {translated}
          </Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t('contentTranslation.attribution')}
            onPress={() => void Linking.openURL(translationInfo).catch(() => undefined)}
            hitSlop={6}
          >
            <Image
              source={onDark || isDark ? attributionDark : attributionLight}
              style={styles.attribution}
              resizeMode="contain"
            />
          </Pressable>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: visible, busy, disabled: busy }}
        disabled={busy}
        onPress={() => void toggleTranslation()}
        style={styles.action}
        hitSlop={6}
      >
        {busy && <ActivityIndicator size="small" color={textColor} />}
        <Text style={[styles.actionText, { color: textColor }]}>
          {t(visible ? 'contentTranslation.showOriginal' : busy ? 'contentTranslation.preparing' : 'contentTranslation.translate')}
        </Text>
      </Pressable>
      {notice && (
        <Text style={[styles.notice, { color: textColor }]} accessibilityLiveRegion="polite">
          {t(`contentTranslation.${notice}`)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignSelf: 'stretch' },
  result: { alignItems: 'flex-start', gap: 4, paddingTop: 6 },
  translation: { fontSize: 15, lineHeight: 22, alignSelf: 'stretch' },
  attribution: { width: 122, height: 16 },
  action: { minHeight: 32, alignSelf: 'flex-start', flexDirection: 'row', gap: 6, alignItems: 'center', maxWidth: '100%' },
  actionText: { fontSize: 12, fontWeight: '600', flexShrink: 1, textDecorationLine: 'underline' },
  notice: { fontSize: 12, marginBottom: 4 },
});
