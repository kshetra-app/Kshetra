import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect, useNavigationContainerRef, useRouter, type Href } from 'expo-router';
import { BackHandler, Platform } from 'react-native';

type BackNavigator = Pick<ReturnType<typeof useRouter>, 'canGoBack' | 'back' | 'replace'>;
type RootEntryState = {
  index?: number;
  routes: readonly { key?: string; name: string; path?: string; state?: RootEntryState }[];
};

let initialLinkedKey: string | undefined;

function appStack(state: RootEntryState | undefined): RootEntryState | undefined {
  const first = state?.routes[0];
  return first?.name === '__root' ? first.state : state;
}

export function linkedEntryAboveTabAnchor(state: RootEntryState | undefined): string | undefined {
  const stack = appStack(state);
  if (stack?.index !== 1 || stack.routes[0]?.name !== '(tabs)') return undefined;
  const entry = stack.routes[1];
  return entry?.path ? entry.key : undefined;
}

export function useCaptureInitialLink() {
  const navigation = useNavigationContainerRef();
  const initialized = useRef(false);
  useEffect(() => {
    const capture = () => {
      if (initialized.current || !navigation.isReady()) return;
      const root = navigation.getRootState();
      if (!appStack(root)?.routes[0]?.key) return;
      initialized.current = true;
      initialLinkedKey = linkedEntryAboveTabAnchor(root);
    };
    const unsubscribe = navigation.addListener('state', capture);
    capture();
    return unsubscribe;
  }, [navigation]);
}

/** Preserve a real entry path. A standalone route can supply its owning section. */
export function returnToOrigin(router: BackNavigator, section: Href): void {
  if (router.canGoBack()) router.back();
  else router.replace(section);
}

/** Only handle the standalone fallback here. The navigator owns normal hardware and gesture Back. */
export function useReturnToOrigin(router: BackNavigator & Pick<ReturnType<typeof useRouter>, 'dismissTo'>, section: Href) {
  const navigation = useNavigationContainerRef();
  const isInitialLinkedEntry = useCallback(
    () => Boolean(initialLinkedKey && linkedEntryAboveTabAnchor(navigation.getRootState()) === initialLinkedKey),
    [navigation],
  );
  const back = useCallback(() => {
    if (isInitialLinkedEntry()) {
      router.dismissTo(section);
      return;
    }
    returnToOrigin(router, section);
  }, [isInitialLinkedEntry, router, section]);
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isInitialLinkedEntry() && router.canGoBack()) return false;
      back();
      return true;
    });
    return () => subscription.remove();
  }, [back, isInitialLinkedEntry, router]));
  return back;
}
