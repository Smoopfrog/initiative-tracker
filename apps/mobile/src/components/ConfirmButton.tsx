import { useEffect, useState } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Button } from "@/components/Button";

/** How long the "tap again" state lasts before it quietly resets. */
const CONFIRM_TIMEOUT_MS = 4000;

interface ConfirmButtonProps {
  label: string;
  /** Shown after the first tap, e.g. "Tap again to remove Pip". */
  confirmLabel: string;
  onConfirm: () => void;
  /** How it looks before the first tap. */
  variant?: "secondary" | "text";
  style?: StyleProp<ViewStyle>;
}

/**
 * A button for destructive actions that needs two taps. Used instead of a
 * pop-up because React Native's Alert does nothing on web.
 */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  variant = "secondary",
  style,
}: ConfirmButtonProps) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) {
      return;
    }

    const timer = setTimeout(() => setConfirming(false), CONFIRM_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [confirming]);

  return (
    <Button
      label={confirming ? confirmLabel : label}
      variant={confirming ? "danger" : variant}
      style={style}
      onPress={() => {
        if (confirming) {
          setConfirming(false);
          onConfirm();
        } else {
          setConfirming(true);
        }
      }}
    />
  );
}
