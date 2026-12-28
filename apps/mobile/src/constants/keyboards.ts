import { Platform } from "react-native";

/** For numbers that can be negative: iOS's number pad has no minus key. */
export const signedKeyboard = Platform.OS === "ios" ? "numbers-and-punctuation" : "numeric";

/**
 * Hides the keyboard when a list is dragged. Not in browsers: there any scrolling
 * counts, even the page moving to show the box being typed in, which would then
 * lose focus after a few letters.
 */
export const dismissKeyboardMode = Platform.OS === "web" ? "none" : "on-drag";
