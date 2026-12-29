export const colors = {
  background: "#F2F2F7",
  surface: "#FFFFFF",
  text: "#1C1C1E",
  textMuted: "#6B6B70",
  border: "#E1E1E6",

  primary: "#5B4BDB",
  primaryText: "#FFFFFF",
  /** Darker than hpHealthy, so white text on it is easy to read. */
  save: "#1F7A45",
  /** Tint behind the combatant whose turn it is. */
  activeBackground: "#EEEBFF",
  warningBackground: "#FFF1CC",

  pc: "#2F7DD1",
  npc: "#B5462F",

  hpHealthy: "#2E9D5B",
  hpBloodied: "#E0A100",
  hpDown: "#C0392B",
  hpTrack: "#E5E5EA",
  tempHp: "#3AA0C8",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const radius = {
  sm: 6,
  md: 12,
  pill: 999,
} as const;
