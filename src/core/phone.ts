/** Telefonní čísla v textu: české devítimístné (i po dvojicích) nebo mezinárodní s předvolbou. IČO, účty, částky a data ne. */
export function phones(text: string): { show: string; dial: string }[] {
  const out: { show: string; dial: string }[] = [];
  for (const m of text.matchAll(/(?<![\d/.,-])(?:(?:\+|00)\d(?:[ \u00a0-]?\d){8,13}|[2-9]\d{2}(?:[ \u00a0-]?\d{3}){2}|[2-9]\d{2}(?:[ \u00a0-]\d{2}){3})(?!\s*(?:\/\d|kč|eur|,-|%))(?![\d]|[.,]\d)/gi)) {
    const before = text.slice(0, m.index).toLowerCase(); if (/(účet|účtu|konto|iban|ičo?|dič|rodné číslo|č\. ?ú\.|variabilní symbol|vs|faktura|faktury|zásilk\S*)\s*(číslo|č\.)?\s*:?\s*$/.test(before)) continue;
    const dial = m[0].replace(/[^\d+]/g, '').replace(/^00/, '+'), cz = dial.replace(/^\+420(?=\d{9}$)/, ''), show = cz.length === 9 ? (cz === dial ? '' : '+420 ') + cz.replace(/(\d{3})(?=\d)/g, '$1 ') : dial;
    if (!out.some((x) => x.dial.replace(/^\+420/, '') === cz)) out.push({ show, dial });
  }
  return out;
}
