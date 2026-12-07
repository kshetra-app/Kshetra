import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect, useRootNavigationState, useRouter, type Href } from 'expo-router';
import { BackHandler, Platform } from 'react-native';

type BackNavigator = Pick<ReturnType<typeof useRouter>, 'canGoBack' | 'back' | 'replace'>;
type RootEntryState = {
  index: number;
  routes: readonly { key: string; name: string; path?: string }[];
};

let initialLinkedKey: string | undefined;

export function linkedEntryAboveTabAnchor(state: RootEntryState | undefined): string | undefined {
  if (state?.index !== 1 || state.routes[0]?.name !== '(tabs)') return undefined;
  const entry = state.routes[1];
  return entry?.path ? entry.key : undefined;
}

export function useCaptureInitialLink() {
  const root = useRootNavigationState();
  const initialized = useRef(false);
  useEffect(() => {
    if (!root?.key || initialized.current) return;
    initialized.current = true;
    initialLinkedKey = linkedEntryAboveTabAnchor(root);
  }, [root]);
}

/** Preserve a real entry path. A standalone route can supply its owning section. */
export function returnToOrigin(router: BackNavigator, section: Href): void {
  if (router.canGoBack()) router.back();
  else router.replace(section);
}

/** Only handle the standalone fallback here. The navigator owns normal hardware and gesture Back. */
export function useReturnToOrigin(router: BackNavigator & Pick<ReturnType<typeof useRouter>, 'dismissTo'>, section: Href) {
  const root = useRootNavigationState();
  const back = useCallback(() => {
    if (initialLinkedKey && linkedEntryAboveTabAnchor(root) === initialLinkedKey) {
      router.dismissTo(section);
      return;
    }
    returnToOrigin(router, section);
  }, [root, router, section]);
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      const linked = initialLinkedKey && linkedEntryAboveTabAnchor(root) === initialLinkedKey;
      if (!linked && router.canGoBack()) return false;
      back();
      return true;
    });
    return () => subscription.remove();
  }, [back, root, router]));
  return back;
}
