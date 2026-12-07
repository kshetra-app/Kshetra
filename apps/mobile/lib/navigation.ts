import { useCallback } from 'react';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { BackHandler, Platform } from 'react-native';

type BackNavigator = Pick<ReturnType<typeof useRouter>, 'canGoBack' | 'back' | 'replace'>;

/** Preserve a real entry path. A standalone route can supply its owning section. */
export function returnToOrigin(router: BackNavigator, section: Href): void {
  if (router.canGoBack()) router.back();
  else router.replace(section);
}

/** Only handle the standalone fallback here. The navigator owns normal hardware and gesture Back. */
export function useReturnToOrigin(router: BackNavigator, section: Href) {
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) return false;
      router.replace(section);
      return true;
    });
    return () => subscription.remove();
  }, [router, section]));
  return useCallback(() => returnToOrigin(router, section), [router, section]);
}
