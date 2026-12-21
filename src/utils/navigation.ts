import { router } from 'expo-router';

/**
 * Safe back navigation.
 * Falls back to a route when there is no history (deep link, app restart,
 * or first screen in the stack).
 */
export function goBack(fallback: string = '/home') {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback as any);
  }
}
