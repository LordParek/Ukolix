import { expect, test } from 'vitest'; import { heard } from '../src/core/parse';
const yes = (t: string) => Object.entries(heard(t, ['Domov'], new Date('2026-12-29T08:00:00'))).filter(([, v]) => v).map(([k]) => k).join();
test('nápověda pozná, co už zaznělo', () => {
  expect(yes('')).toBe(''); expect(yes('zavolat na úřad')).toBe('title');
  expect(yes('zavolat na úřad zítra v devět do skupiny Domov je to důležité připomeň to hodinu předem')).toBe('title,when,group,priority,remind');
  expect(yes('vynést koš každé pondělí, do popisu dej, že bio, a dej to i do kalendáře')).toBe('title,when,note,repeat,calendar');
});
