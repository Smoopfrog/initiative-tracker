import { router } from "expo-router";

/**
 * Closes a modal screen. If it was opened directly (for example a reloaded
 * web page), there's nothing to go back to, so go to the encounter instead.
 */
export function closeModal() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace("/");
  }
}
