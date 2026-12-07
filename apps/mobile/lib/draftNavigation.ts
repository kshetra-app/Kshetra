import { useCallback, useRef } from 'react';
import { Alert, Keyboard } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';

function useConfirmDiscard() {
  const { t } = useTranslation();
  const prompting = useRef(false);
  return useCallback((discard: () => void) => {
    if (prompting.current) return;
    prompting.current = true;
    const dismiss = () => { prompting.current = false; };
    Keyboard.dismiss();
    Alert.alert(t('draftNavigation.title'), t('draftNavigation.description'), [
      { text: t('draftNavigation.keepEditing'), style: 'cancel', onPress: dismiss },
      { text: t('draftNavigation.discard'), style: 'destructive', onPress: () => {
        dismiss();
        discard();
      } },
    ], { cancelable: true, onDismiss: dismiss });
  }, [t]);
}

export function useDraftDismissal(dirty: boolean, busy: boolean, close: () => void) {
  const confirmDiscard = useConfirmDiscard();
  return useCallback(() => {
    if (busy) return;
    if (dirty) confirmDiscard(close);
    else close();
  }, [busy, close, confirmDiscard, dirty]);
}

export function useUnsavedScreenChanges(dirty: boolean, busy = false) {
  const navigation = useNavigation();
  const confirmDiscard = useConfirmDiscard();
  const saved = useRef(false);
  usePreventRemove(dirty || busy, ({ data }) => {
    if (saved.current) navigation.dispatch(data.action);
    else if (!busy) confirmDiscard(() => navigation.dispatch(data.action));
  });
  return useCallback(() => { saved.current = true; }, []);
}
