import { expect, test } from 'vitest'; import { phones } from '../src/core/phone';
test('telefon se pozná v popisu', () => {
  const d = (t: string) => phones(t).map((p) => p.dial).join();
  expect(phones('Vyřídit telefon s Petrem Novotným, tel. 601 234 567.')).toEqual([{ show: '601 234 567', dial: '601234567' }]);
  expect(d('601234567')).toBe('601234567'); expect(d('zavolat na +420 601 234 567 nebo 601 234 567')).toBe('+420601234567'); expect(d('00421 905 123 456')).toBe('+421905123456'); expect(d('601 23 45 67, 777-888-999')).toBe('601234567,777888999');
  for (const no of ['IČO 27082440', 'účet 234567890/0800', 'částka 250 000 000 Kč', '4. 1. 2027 v 10:15', 'číslo účtu: 601234567', 'Dlouhá 15, 266 01 Beroun', 'faktura 2026123456']) expect(d(no), no).toBe('');
});
