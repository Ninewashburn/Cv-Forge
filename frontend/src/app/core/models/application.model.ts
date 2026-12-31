import { ApplicationStatus, Timestamped } from './common.model';

/** Statuts proposés à l'écran, dans l'ordre d'une candidature. */
export const APPLICATION_STATUSES: readonly { value: ApplicationStatus; label: string }[] = [
  { value: 'envoyee', label: 'Envoyée' },
  { value: 'reponse', label: 'Réponse reçue' },
  { value: 'entretien', label: 'Entretien obtenu' },
  { value: 'refus', label: 'Refus' },
];

/** Préparation d'entretien : la grille des 5P, et les questions à poser. */
export interface Interview {
  entreprise: string;
  poste: string;
  parcours: string;
  personnalite: string;
  pitch: string;
  questions: string;
}

/** Dossier d'une candidature : statut, relance, message, préparation. */
export interface Application extends Timestamped {
  offer_id: string;
  variant_id: string | null;
  status: ApplicationStatus;
  sent_at: string;
  notes: string;
  /** Date de relance (AAAA-MM-JJ). */
  remind_on: string | null;
  message: string;
  interview: Interview;
}

export interface ApplicationCreate {
  offer_id: string;
  variant_id?: string | null;
  notes?: string;
}

export interface ApplicationUpdate {
  status?: ApplicationStatus;
  /** CV corrigé puis renvoyé : la version précédente reste enregistrée. */
  variant_id?: string;
  notes?: string;
  remind_on?: string | null;
  message?: string;
  interview?: Interview;
}
