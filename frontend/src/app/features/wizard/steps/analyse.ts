import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { ScoreRing } from '../../../shared/score-ring/score-ring';
import { asWritten } from '../text-highlight';
import { AnalysedKeyword, WizardStore } from '../wizard-store';

/** Étape 2 : état des lieux - matching mots-clés (sans IA), tri à 3 cases + double score. */
@Component({
  selector: 'cvforge-analyse',
  imports: [ScoreRing],
  templateUrl: './analyse.html',
  styleUrl: './analyse.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyseStep {
  protected readonly store = inject(WizardStore);
  protected readonly analysis = this.store.analysis;

  protected readonly onCv = computed(() => this.byBucket('cv'));
  protected readonly onLinkedin = computed(() => this.byBucket('linkedin'));
  protected readonly nowhere = computed(() => this.byBucket('none'));

  protected verdict(score: number): string {
    if (score >= 75) return "Bonne couverture : l'adaptation servira surtout à mettre en avant.";
    if (score >= 50) return 'Couverture partielle : regarde les absents un par un.';
    return 'Couverture faible : cette offre est-elle vraiment pour toi ?';
  }

  protected label(k: AnalysedKeyword): string {
    return asWritten(k.keyword, this.store.offerText());
  }

  protected cited(k: AnalysedKeyword): string {
    return `Cité ${k.frequency} fois dans l'annonce`;
  }

  private byBucket(bucket: AnalysedKeyword['bucket']): AnalysedKeyword[] {
    return this.analysis()?.keywords.filter((k) => k.bucket === bucket) ?? [];
  }
}
