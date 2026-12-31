import { CvBlock } from '../../core/models';
import { SheetMark } from '../../shared/cv-sheet/sheet-rows';

/** CV fictif de l'accueil. Écrit en dur : visible avant même que Python soit prêt. */
export const SHOWCASE_BLOCKS: readonly CvBlock[] = [
  { kind: 'name', text: 'Lina Carvalho', aside: '' },
  { kind: 'headline', text: 'Développeuse fullstack', aside: '' },
  { kind: 'contact', text: 'Caen, lina.carvalho@mail.fr', aside: '' },
  { kind: 'section', text: 'Expérience', aside: '' },
  { kind: 'entry', text: 'Développeuse fullstack, Atelier Numérique', aside: '2023-2026' },
  { kind: 'bullet', text: 'API REST en Spring Boot, base PostgreSQL', aside: '' },
  { kind: 'bullet', text: 'Déploiement continu avec GitLab CI', aside: '' },
  { kind: 'bullet', text: 'Conteneurs orchestrés sous Kubernetes', aside: '' },
  { kind: 'entry', text: 'Développeuse junior, WebFabrik', aside: '2022-2023' },
  { kind: 'bullet', text: 'Sites e-commerce, intégration responsive', aside: '' },
];

export const SHOWCASE_MARKS: readonly SheetMark[] = [
  {
    claim: 'Déploiement continu avec GitLab CI',
    proof:
      "J'ai écrit le pipeline de l'équipe (build, tests, livraison) et rédigé sa documentation.",
  },
  { claim: 'Conteneurs orchestrés sous Kubernetes', proof: null },
];

/** Ligne dont la preuve est ouverte d'emblée. */
export const SHOWCASE_OPEN = 6;
