import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, EMPTY } from 'rxjs';

import { APPLICATION_STATUSES, CvBlock } from '../../../core/models';
import { CvSheet } from '../../../shared/cv-sheet/cv-sheet';
import { Icon } from '../../../shared/icon/icon';
import { WizardStore } from '../wizard-store';

/** Étape 5 : export PDF + micro-suivi (réponse ? entretien ? - 3 clics max). */
@Component({
  selector: 'cvforge-export',
  imports: [CvSheet, Icon, RouterLink],
  templateUrl: './export.html',
  styleUrl: './export.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExportStep {
  protected readonly store = inject(WizardStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = APPLICATION_STATUSES;
  protected readonly blocks = signal<readonly CvBlock[]>([]);

  constructor() {
    // L'aperçu est un confort : s'il échoue, le téléchargement reste possible.
    this.store
      .preview(this.store.adaptedText())
      .pipe(
        catchError(() => EMPTY),
        takeUntilDestroyed(),
      )
      .subscribe(({ blocks }) => this.blocks.set(blocks));
  }

  /** Changement de statut : la valeur est validée contre la liste (pas de cast),
   *  et en cas d'échec le sélecteur revient à la valeur précédente. */
  protected onStatusChange(select: HTMLSelectElement): void {
    const previous = this.store.application()?.status;
    const next = this.statuses.find((s) => s.value === select.value)?.value;
    if (!next || next === previous) return;
    this.store
      .setApplicationStatus(next)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => {
          if (previous) select.value = previous; // le message d'erreur est dans le store
        },
      });
  }
}
