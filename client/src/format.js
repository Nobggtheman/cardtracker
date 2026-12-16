// Display helpers shared by the React components.

// Formats a number as US dollars, or an em dash when there is no value.
export const money = (n) =>
  n == null ? '—' : n.toLocaleString(undefined, { style: 'currency', currency: 'USD' });

// The card's headline. Missing parts are skipped.
//   sports:  "2023 Bowman Chrome"
//   Pokémon: "Base Set · #4/102"
export function cardTitle(c) {
  if (c.game === 'pokemon') return [c.set_name, c.card_number && `#${c.card_number}`].filter(Boolean).join(' · ');
  return [c.year, c.brand, c.set_name].filter(Boolean).join(' ');
}

// The card's variant line.
//   sports:  "Purple Refractor · /75 · PSA 10" (only the print run of the serial number)
//   Pokémon: "Holo · Rare Holo · Japanese · PSA 9" (language only when not English)
export function cardVariant(c) {
  const parts = c.game === 'pokemon'
    ? [c.parallel, c.rarity, c.language && c.language !== 'English' && c.language, c.grade]
    : [c.parallel, c.serial_number && `/${c.serial_number.split('/').pop()}`, c.grade];
  return parts.filter(Boolean).join(' · ');
}

// Names for the ?game= filter values.
export const GAME_NAMES = { sports: 'Sports', pokemon: 'Pokémon' };

// Percent change between two prices, or null when there is no starting price
// (which would also mean dividing by zero) or no ending price.
export function pctChange(from, to) {
  if (!from || to == null) return null;
  return ((to - from) / from) * 100;
}

// "Sat, Dec 20, 7:00 PM", or '' when there's no date.
export const when = (iso) =>
  iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';

// Shop-facing names for a break's status.
export const BREAK_STATUS = { open: 'Open', closed: 'Closed', done: 'Done', cancelled: 'Cancelled' };
