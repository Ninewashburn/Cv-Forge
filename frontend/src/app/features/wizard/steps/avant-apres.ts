import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';

import { ProofService } from '../../../core/api';
import { Proof } from '../../../core/models';
import {
  Addition,
  additionsToConfirm,
  diffStats,
  diffText,
  paneSegments,
  PaneSegment,
} from '../diff';
import { LinkedProof, WizardStore } from '../wizard-store';

/**
 * Étape 4 - Avant / Après ⭐ (nom interne : Diff Viewer).
 * Chaque passage ajouté doit être confirmé « vrai et prouvable » avant l'export.
 * Rendu par interpolation uniquement : le texte collé ne peut pas injecter de HTML.
 *
 * Chaque ajout peut porter une preuve : écrite sur place (elle rejoint alors la
 * banque au clic « je confirme ») ou choisie dans la banque. Jamais forcée,
 * jamais bloquante : un ajout sans preuve sera simplement affiché comme tel.
 */
@Component({
  selector: 'cvforge-avant-apres',
  templateUrl: './avant-apres.html',
  styleUrl: './avant-apres.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvantApresStep {
  protected readonly store = inject(WizardStore);
  private readonly proofs = inject(ProofService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly left: PaneSegment[];
  protected readonly right: PaneSegment[];
  protected readonly additions: Addition[];
  protected readonly stats: { added: number; removed: number };

  /** Preuves déjà enregistrées, proposées pour chaque ajout. */
  protected readonly bank = signal<readonly Proof[]>([]);
  // Preuve écrite sur place, par ajout, puis statut d'envoi.
  private readonly comments = signal<ReadonlyMap<number, string>>(new Map());
  private readonly savingProofs = signal<ReadonlySet<number>>(new Set());
  private readonly failedProofs = signal<ReadonlySet<number>>(new Set());

  // Le diff est figé à l'entrée de l'étape : les textes ne changent pas ici.
  constructor() {
    this.store.syncDiffSignature();
    // diffText ne renvoie jamais null : même un texte démesuré a un Avant/Après.
    const ops = diffText(this.store.cvText(), this.store.adaptedText());
    this.left = paneSegments(ops, 'left');
    this.right = paneSegments(ops, 'right');
    this.additions = additionsToConfirm(this.store.cvText(), this.store.adaptedText());
    this.stats = diffStats(ops);
    this.store.additions.set(this.additions.map((a) => a.text));
    // Exemple guidé : une preuve est déjà écrite, il reste à la confirmer.
    this.comments.set(new Map(this.store.exampleProofs().map((text, index) => [index, text])));
    this.loadBank();

    // La porte d'export s'ouvre quand tout est confirmé (passage par
    // l'Avant/Après obligatoire).
    effect(() => this.store.exportReady.set(this.allConfirmed()));
  }

  protected readonly confirmedCount = computed(() => this.store.confirmedAdditions().size);
  protected readonly allConfirmed = computed(() => this.confirmedCount() >= this.additions.length);

  protected isConfirmed(index: number): boolean {
    return this.store.confirmedAdditions().has(index);
  }

  protected commentOf(index: number): string {
    return this.comments().get(index) ?? '';
  }

  protected linkedProof(index: number): LinkedProof | null {
    return this.store.additionProofs().get(index) ?? null;
  }

  protected linkFromBank(index: number, id: string): void {
    const proof = this.bank().find((p) => p.id === id);
    if (proof) this.store.linkProof(index, asLinked(proof));
  }

  protected unlink(index: number): void {
    this.store.linkProof(index, null);
  }

  protected hasFailed(index: number): boolean {
    return this.failedProofs().has(index);
  }

  protected setComment(index: number, event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    const next = new Map(this.comments());
    next.set(index, value);
    this.comments.set(next);
  }

  /** Clic sur « je confirme » : bascule la porte d'export, et si une preuve est
   *  écrite, l'enregistre - uniquement à la bascule vers « Confirmé ». */
  protected confirm(index: number, claim: string): void {
    const wasConfirmed = this.isConfirmed(index);
    this.store.toggleConfirmation(index);
    if (wasConfirmed) return; // on vient de retirer la confirmation : rien à faire

    const comment = this.commentOf(index).trim();
    if (comment && !this.linkedProof(index) && !this.savingProofs().has(index)) {
      this.saveProof(index, claim, comment);
    }
  }

  /** Sans banque lisible, on peut toujours écrire sa preuve : pas de message. */
  private loadBank(): void {
    this.proofs
      .list()
      .pipe(
        catchError(() => EMPTY),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((list) => this.bank.set(list));
  }

  /** Crée une preuve (note) dans la banque. Ne bloque JAMAIS la confirmation :
   *  un backend absent laisse l'ajout confirmé, avec un simple avertissement. */
  private saveProof(index: number, claim: string, comment: string): void {
    this.savingProofs.set(withIndex(this.savingProofs(), index));
    this.failedProofs.set(withoutIndex(this.failedProofs(), index));

    this.proofs
      .create({ type: 'note', title: proofTitle(claim), content: comment })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (proof) => {
          this.savingProofs.set(withoutIndex(this.savingProofs(), index));
          this.store.linkProof(index, asLinked(proof));
          this.bank.update((list) => [proof, ...list]);
        },
        error: () => {
          this.savingProofs.set(withoutIndex(this.savingProofs(), index));
          this.failedProofs.set(withIndex(this.failedProofs(), index));
        },
      });
  }
}

const asLinked = (proof: Proof): LinkedProof => ({
  id: proof.id,
  text: proof.content || proof.title,
});

/** Titre concis pour la preuve : le passage ajouté (le fait à prouver), borné. */
function proofTitle(claim: string): string {
  const clean = claim.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Ajout confirmé au CV';
  return clean.length > 120 ? `${clean.slice(0, 117)}...` : clean;
}

function withIndex(set: ReadonlySet<number>, index: number): ReadonlySet<number> {
  const next = new Set(set);
  next.add(index);
  return next;
}

function withoutIndex(set: ReadonlySet<number>, index: number): ReadonlySet<number> {
  const next = new Set(set);
  next.delete(index);
  return next;
}
