import { describe, expect, it } from 'vitest';

import { spokenSeconds } from './pitch-timer';

describe('spokenSeconds', () => {
  it('estime un pitch de 180 mots à 75 secondes', () => {
    expect(spokenSeconds(Array(180).fill('mot').join(' '))).toBe(75);
  });

  it('ne compte pas la ponctuation', () => {
    expect(spokenSeconds(' - , ... ')).toBe(0);
  });
});
