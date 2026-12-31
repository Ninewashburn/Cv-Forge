import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

import { CvBlock } from '../../core/models';
import { SheetMark, sheetRows } from './sheet-rows';

/**
 * Le CV tel qu'il sortira, sur sa feuille. Les passages ajoutés portent une
 * étiquette sur le bord : « Prouvé » ou « Sans preuve ». Une étiquette prouvée
 * s'ouvre et montre la preuve. Les étiquettes ne sont jamais dans le PDF.
 */
@Component({
  selector: 'cvforge-cv-sheet',
  templateUrl: './cv-sheet.html',
  styleUrl: './cv-sheet.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CvSheet {
  readonly blocks = input.required<readonly CvBlock[]>();
  readonly marks = input<readonly SheetMark[]>([]);
  /** Ligne dont la preuve est ouverte à l'affichage (accueil). */
  readonly initiallyOpen = input<number | null>(null);

  protected readonly rows = computed(() => sheetRows(this.blocks(), this.marks()));

  private readonly toggled = signal<number | null | undefined>(undefined);
  private readonly open = computed(() => {
    const chosen = this.toggled();
    return chosen === undefined ? this.initiallyOpen() : chosen;
  });

  protected isOpen(index: number): boolean {
    return this.open() === index;
  }

  protected toggle(index: number): void {
    this.toggled.set(this.isOpen(index) ? null : index);
  }
}
