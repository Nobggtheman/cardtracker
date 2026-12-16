// Builds a one-line description of a card for notifications, skipping empty fields:
// "2023 Bowman Chrome Joshua Baez Purple Refractor 12/75"
export function describeCard(card) {
  if (card.game === 'pokemon') {
    // "Charizard Base Set #4/102 Holo Japanese PSA 9"
    return [card.player, card.set_name, card.card_number && `#${card.card_number}`, card.parallel, card.language !== 'English' && card.language, card.grade]
      .filter(Boolean)
      .join(' ');
  }
  return [card.year, card.brand, card.set_name, card.player, card.card_number && `#${card.card_number}`, card.parallel, card.serial_number, card.grade]
    .filter(Boolean)
    .join(' ');
}
