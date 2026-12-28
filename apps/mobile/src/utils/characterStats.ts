import type { CharacterDetails } from "@initiative/shared";

const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

/** "AC 15 · 7 HP · +2 init" */
export const characterStats = ({ ac, maxHp, initiativeBonus }: CharacterDetails) =>
  `AC ${ac} · ${maxHp} HP · ${signed(initiativeBonus)} init`;

/** The same, spelled out for screen readers. */
export const spokenCharacterStats = ({ name, ac, maxHp, initiativeBonus }: CharacterDetails) =>
  `${name}, AC ${ac}, ${maxHp} HP, initiative bonus ${initiativeBonus}`;
