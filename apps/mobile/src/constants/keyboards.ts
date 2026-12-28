import { Platform } from "react-native";

/** For numbers that can be negative: iOS's number pad has no minus key. */
export const signedKeyboard = Platform.OS === "ios" ? "numbers-and-punctuation" : "numeric";
