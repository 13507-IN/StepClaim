export const SELF_HEX_COLOR = '#2dd4bf';

/**
 * Curated high-contrast palette for distinct friends/rivals on dark, street, and
 * satellite maps. Intentionally excludes teal (#2dd4bf) reserved for "You".
 */
export const RIVAL_HEX_PALETTE = [
  '#fb7185', // Coral rose
  '#f97316', // Tangy orange
  '#a855f7', // Violet
  '#eab308', // Gold
  '#38bdf8', // Sky blue
  '#ec4899', // Hot pink
  '#dcfa79', // Volt lime
  '#60a5fa', // Cobalt blue
  '#f43f5e', // Crimson
  '#c084fc', // Lavender
  '#fbbf24', // Amber
  '#4ade80', // Mint green
  '#f472b6', // Bubblegum
  '#818cf8', // Indigo
  '#fb923c', // Tangerine
  '#a3e635', // Chartreuse
  '#e879f9', // Fuchsia
  '#93c5fd', // Periwinkle
  '#ff6b6b', // Warm red
  '#fde047', // Lemon
  '#86efac', // Seafoam
  '#d8b4fe', // Orchid
  '#fdba74', // Apricot
  '#fca5a5', // Salmon
] as const;

function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function goldenAngleColor(index: number): string {
  // Golden-angle hue progression avoiding the 160-190 deg teal band reserved for self
  let hue = Math.round((index * 137.508) % 360);
  if (hue >= 160 && hue <= 190) {
    hue = (hue + 35) % 360;
  }
  const lightness = index % 2 === 0 ? 64 : 56;
  return `hsl(${hue}, 85%, ${lightness}%)`;
}

/**
 * Deterministically assigns a unique color to every distinct rival/friend ID so
 * two friends on the map never share the same hex color.
 */
export function buildPlayerColorMap(rivalIds: Iterable<string>): Map<string, string> {
  const uniqueIds = Array.from(new Set(rivalIds)).filter(Boolean).sort();
  const colorMap = new Map<string, string>();
  const usedColors = new Set<string>([SELF_HEX_COLOR]);
  let overflowIndex = 0;

  for (const id of uniqueIds) {
    const startIdx = fnv1a32(id) % RIVAL_HEX_PALETTE.length;
    let assigned: string | null = null;

    for (let offset = 0; offset < RIVAL_HEX_PALETTE.length; offset++) {
      const candidate = RIVAL_HEX_PALETTE[(startIdx + offset) % RIVAL_HEX_PALETTE.length];
      if (!usedColors.has(candidate)) {
        assigned = candidate;
        break;
      }
    }

    while (!assigned) {
      const candidate = goldenAngleColor(overflowIndex++);
      if (!usedColors.has(candidate)) {
        assigned = candidate;
      }
    }

    usedColors.add(assigned);
    colorMap.set(id, assigned);
  }

  return colorMap;
}
