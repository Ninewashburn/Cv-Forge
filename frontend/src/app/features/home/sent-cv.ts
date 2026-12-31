import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, map, of, switchMap } from 'rxjs';

import { CvService, OfferService, ProofService, VariantService } from '../../core/api';
import { describeError } from '../../core/api/errors';
import { downloadBlob } from '../../core/download';
import { Application, CvBlock, CvVariant } from '../../core/models';
import { CvSheet } from '../../shared/cv-sheet/cv-sheet';
import { SheetMark } from '../../shared/cv-sheet/sheet-rows';

interface SentVersion {
  readonly variant: CvVariant;
  readonly blocks: readonly CvBlock[];
  readonly marks: readonly SheetMark[];
}

/** Le CV exactement tel qu'il a été envoyé, avec ses preuves, et les versions
 *  précédentes s'il a été corrigé puis renvoyé. */
@Component({
  selector: 'cvforge-sent-cv',
  imports: [CvSheet, DatePipe],
  template: `
    @if (error()) {
      <p class="notice notice-err">{{ error() }}</p>
    } @else if (versions().length === 0) {
      <p class="hint">
        {{ loaded() ? 'Aucun CV enregistré avec cette candidature.' : 'Lecture...' }}
      </p>
    }
    @for (v of versions(); track v.variant.id) {
      <details [open]="$first">
        <summary>
          Version du {{ v.variant.created_at | date: "dd/MM/yyyy 'à' HH:mm" }}
          @if (v.variant.match_score !== null) {
            <span class="hint">{{ v.variant.match_score }} % des mots importants</span>
          }
        </summary>
        <cvforge-cv-sheet [blocks]="v.blocks" [marks]="v.marks" />
        <button type="button" class="btn btn-ghost" (click)="download(v.variant)">
          Télécharger ce PDF
        </button>
      </details>
    }
  `,
  styles: `
    :host {
      display: block;
      border-top: 1px solid var(--line);
      padding: 6px 14px 14px 0;
    }
    summary {
      cursor: pointer;
      padding: 10px 0;
      font-weight: 600;
    }
    cvforge-cv-sheet {
      border: 1px solid var(--line);
      box-shadow: none;
      max-width: 760px;
      margin-bottom: 14px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SentCv implements OnInit {
  readonly application = input.required<Application>();

  private readonly offers = inject(OfferService);
  private readonly variants = inject(VariantService);
  private readonly proofs = inject(ProofService);
  private readonly cv = inject(CvService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly versions = signal<readonly SentVersion[]>([]);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');

  ngOnInit(): void {
    forkJoin({
      variants: this.offers.listVariants(this.application().offer_id),
      proofs: this.proofs.list(),
    })
      .pipe(
        switchMap(({ variants, proofs }) => {
          const proofText = new Map(proofs.map((p) => [p.id, p.content || p.title]));
          if (variants.length === 0) return of([]);
          return forkJoin(
            [...variants].reverse().map((variant) =>
              this.cv.preview(variant.adapted_text).pipe(
                map(({ blocks }) => ({
                  variant,
                  blocks,
                  marks: variant.sentences.map((s) => ({
                    claim: s.text,
                    // Preuve supprimée depuis : l'ajout était prouvé, on le dit.
                    proof: s.source_proof_ids.length
                      ? (proofText.get(s.source_proof_ids[0]) ?? 'Preuve retirée depuis.')
                      : null,
                  })),
                })),
              ),
            ),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (versions) => {
          this.versions.set(versions);
          this.loaded.set(true);
        },
        error: (err: unknown) =>
          this.error.set(describeError(err, "Le CV envoyé n'a pas pu être relu. Réessaie.")),
      });
  }

  protected download(variant: CvVariant): void {
    this.error.set('');
    this.variants
      .pdf(variant.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => downloadBlob(blob, `cv-envoye-${variant.created_at.slice(0, 10)}.pdf`),
        error: (err: unknown) =>
          this.error.set(describeError(err, "Le PDF n'a pas pu être créé. Réessaie.")),
      });
  }
}
