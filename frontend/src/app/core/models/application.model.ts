import { ApplicationStatus, Timestamped } from './common.model';

/** Statuts proposés à l'écran, dans l'ordre d'une candidature. */
export const APPLICATION_STATUSES: readonly { value: ApplicationStatus; label: string }[] = [
  { value: 'envoyee', label: 'Envoyée' },
  { value: 'reponse', label: 'Réponse reçue' },
  { value: 'entretien', label: 'Entretien obtenu' },
  { value: 'refus', label: 'Refus' },
];

/** Micro-suivi : une candidature exportée, son statut en 3 clics max. */
export interface Application extends Timestamped {
  offer_id: string;
  variant_id: string | null;
  status: ApplicationStatus;
  sent_at: string;
  notes: string;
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
}
