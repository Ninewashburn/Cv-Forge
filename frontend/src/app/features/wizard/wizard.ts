import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { Icon } from '../../shared/icon/icon';
import { AdaptationStep } from './steps/adaptation';
import { AnalyseStep } from './steps/analyse';
import { AvantApresStep } from './steps/avant-apres';
import { ExportStep } from './steps/export';
import { SourcesStep } from './steps/sources';
import { WizardStore } from './wizard-store';

/**
 * Atelier (parcours guidé) - le core loop V1 complet :
 * Offre et CV > Comparaison > Adaptation > Avant/Après > PDF et suivi.
 */
@Component({
  selector: 'cvforge-wizard',
  imports: [Icon, SourcesStep, AnalyseStep, AdaptationStep, AvantApresStep, ExportStep],
  templateUrl: './wizard.html',
  styleUrl: './wizard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class Wizard {
  protected readonly store = inject(WizardStore);

  /** Explication affichée quand on clique sur une étape encore fermée. */
  protected readonly lockNote = signal('');

  protected readonly steps = [
    { n: 1, label: 'Offre et CV' },
    { n: 2, label: 'Comparaison' },
    { n: 3, label: 'Adaptation' },
    { n: 4, label: 'Avant / Après' },
    { n: 5, label: 'PDF' },
  ] as const;

  protected locked(n: number): boolean {
    return this.store.lockedReason(n) !== null;
  }

  /** Une étape fermée reste cliquable : le clic explique pourquoi elle l'est,
   *  au lieu d'un bouton grisé muet. */
  protected select(n: number): void {
    const reason = this.store.lockedReason(n);
    this.lockNote.set(reason ?? '');
    if (reason === null) this.store.goTo(n);
  }

  /** Le brouillon s'enregistre tout seul : on ne retient l'onglet que si la
   *  dernière frappe n'est pas encore enregistrée. */
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.store.draftPending()) event.preventDefault();
  }

  protected restart(): void {
    if (!this.store.hasUnsavedWork() || window.confirm('Tout effacer et repartir de zéro ?')) {
      this.lockNote.set('');
      this.store.reset();
    }
  }
}
