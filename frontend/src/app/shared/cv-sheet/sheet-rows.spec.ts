import { describe, expect, it } from 'vitest';

import { CvBlock } from '../../core/models';
import { sheetRows } from './sheet-rows';

const bullet = (text: string): CvBlock => ({ kind: 'bullet', text, aside: '' });
const blocks = [bullet('Déploiement avec GitLab CI/CD'), bullet('Tests unitaires, Docker')];
const states = (...marks: { claim: string; proof: string | null }[]) =>
  sheetRows(blocks, marks).map((row) => row.state);

describe('sheetRows', () => {
  it('étiquette la ligne qui contient l ajout, malgré la ponctuation', () => {
    expect(states({ claim: '- Déploiement avec GitLab CI/CD', proof: 'Pipeline' })).toEqual([
      'proven',
      null,
    ]);
  });

  it('ne dit prouvée une ligne que si tous ses ajouts le sont', () => {
    expect(
      states({ claim: 'unitaires,', proof: 'Rapport' }, { claim: 'Docker', proof: null }),
    ).toEqual([null, 'unproven']);
  });

  it('retrouve un ajout étalé sur plusieurs lignes', () => {
    const claim = 'Déploiement avec GitLab CI/CD - Tests unitaires, Docker';
    expect(states({ claim, proof: null })).toEqual(['unproven', 'unproven']);
  });

  it('ne confond pas un mot avec le début d un autre', () => {
    expect(states({ claim: 'Dock', proof: null })).toEqual([null, null]);
  });
});
