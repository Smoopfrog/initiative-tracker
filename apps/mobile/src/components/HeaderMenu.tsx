import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Stack, type NativeStackHeaderItemMenu } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SFSymbol } from "expo-symbols";
import { colors, radius, spacing } from "@/constants/theme";

export interface MenuAction {
  label: string;
  /** A second, smaller line. */
  details?: string;
  icon?: SFSymbol;
  destructive?: boolean;
  onPress: () => void;
}

/** Opens to show more items. Also how a menu asks "are you sure?": the second tap is inside. */
export interface MenuGroup {
  label: string;
  icon?: SFSymbol;
  destructive?: boolean;
  items: MenuAction[];
}

export type MenuItem = MenuAction | MenuGroup;

interface HeaderMenuProps {
  /** Each section is set apart from the next by a line. */
  sections: MenuItem[][];
}

/**
 * Puts a menu button at the top right of the screen it's used in. On iOS it's
 * the system's own menu; other platforms get the drop-down below.
 */
export function HeaderMenu({ sections }: HeaderMenuProps) {
  const shown = sections.filter((section) => section.length > 0);

  return (
    <Stack.Screen
      options={{
        headerLeft: undefined,
        headerRight: () => <DropDownMenu sections={shown} />,
        unstable_headerRightItems: () => [
          {
            type: "menu",
            label: "Menu",
            icon: { type: "sfSymbol", name: "line.3.horizontal" },
            tintColor: colors.primary,
            accessibilityLabel: "Menu",
            menu: {
              items: shown.map((section) => ({
                type: "submenu",
                label: "",
                inline: true,
                items: section.map(toNativeItem),
              })),
            },
          },
        ],
      }}
    />
  );
}

type NativeMenuItem = NativeStackHeaderItemMenu["menu"]["items"][number];

function toNativeItem(item: MenuItem): NativeMenuItem {
  const shared = {
    label: item.label,
    icon: item.icon && ({ type: "sfSymbol", name: item.icon } as const),
    destructive: item.destructive,
  };

  return "items" in item
    ? { ...shared, type: "submenu", items: item.items.map(toNativeItem) }
    : { ...shared, type: "action", description: item.details, onPress: item.onPress };
}

function DropDownMenu({ sections }: HeaderMenuProps) {
  const insets = useSafeAreaInsets();
  const [isOpen, setIsOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const close = () => {
    setIsOpen(false);
    setOpenGroup(null);
  };

  const choose = (action: MenuAction) => {
    close();
    action.onPress();
  };

  return (
    <>
      <Pressable
        onPress={() => setIsOpen(true)}
        accessibilityRole="button"
        accessibilityLabel="Menu"
        aria-expanded={isOpen}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <MaterialIcons name="menu" size={26} color={colors.primary} />
      </Pressable>

      <Modal visible={isOpen} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close menu" />
        <View style={[styles.menu, { top: insets.top + HEADER_HEIGHT }]} role="menu">
          {sections.map((section, index) => (
            <View key={section[0].label} style={index > 0 && styles.divided}>
              {section.map((item) =>
                "items" in item ? (
                  <View key={item.label}>
                    <Row
                      item={item}
                      isOpen={openGroup === item.label}
                      onPress={() => setOpenGroup(openGroup === item.label ? null : item.label)}
                    />
                    {openGroup === item.label
                      ? item.items.map((action) => (
                          <Row
                            key={action.label}
                            item={action}
                            isNested
                            onPress={() => choose(action)}
                          />
                        ))
                      : null}
                  </View>
                ) : (
                  <Row key={item.label} item={item} onPress={() => choose(item)} />
                )
              )}
            </View>
          ))}
        </View>
      </Modal>
    </>
  );
}

interface RowProps {
  item: MenuItem;
  onPress: () => void;
  /** For a group: whether its items are showing. */
  isOpen?: boolean;
  isNested?: boolean;
}

function Row({ item, onPress, isOpen, isNested = false }: RowProps) {
  const color = item.destructive ? colors.hpDown : colors.text;

  return (
    <Pressable
      onPress={onPress}
      role="menuitem"
      aria-expanded={isOpen}
      style={({ pressed }) => [styles.row, isNested && styles.nested, pressed && styles.pressed]}
    >
      <View style={styles.rowText}>
        <Text style={[styles.label, { color }]}>{item.label}</Text>
        {"details" in item && item.details ? (
          <Text style={styles.details}>{item.details}</Text>
        ) : null}
      </View>
      {"items" in item ? (
        <MaterialIcons name={isOpen ? "expand-less" : "expand-more"} size={22} color={color} />
      ) : null}
    </Pressable>
  );
}

const HEADER_HEIGHT = 56;

const styles = StyleSheet.create({
  button: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0, 0, 0, 0.25)" },
  menu: {
    position: "absolute",
    right: spacing.sm,
    width: 280,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  divided: { borderTopWidth: 1, borderTopColor: colors.border },
  row: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  nested: { paddingLeft: spacing.xl + spacing.md, backgroundColor: colors.background },
  rowText: { flex: 1 },
  label: { fontSize: 16 },
  details: { fontSize: 13, color: colors.textMuted },
});
