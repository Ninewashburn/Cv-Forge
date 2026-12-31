/** Aperçu du CV : structure repérée dans le texte, et relecture sans IA. */

export type CvBlockKind = 'name' | 'headline' | 'contact' | 'section' | 'entry' | 'bullet' | 'text';

export interface CvBlock {
  readonly kind: CvBlockKind;
  readonly text: string;
  /** Période d'une expérience, affichée à droite. */
  readonly aside: string;
}

export type CvRemarkKind = 'niveau' | 'chiffre' | 'cliche' | 'adjectifs' | 'lisibilite';

/** Une question posée au candidat, jamais une correction. */
export interface CvRemark {
  readonly kind: CvRemarkKind;
  readonly excerpt: string;
  readonly message: string;
}

export interface CvPreview {
  readonly blocks: CvBlock[];
  readonly remarks: CvRemark[];
}

/** Contrôle du PDF final, relu comme par un logiciel de tri. */
export interface ReadabilityCheck {
  readonly label: string;
  readonly passed: boolean;
  readonly detail: string;
}

/** Parcours en cours, enregistré au fil de la frappe. */
export interface Draft {
  offer_text: string;
  cv_text: string;
  linkedin_text: string;
  adapted_text: string;
}
