import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ExtractService, FactService, ProfileService, ProofService } from '../../core/api';
import { describeError } from '../../core/api/errors';
import { downloadBlob } from '../../core/download';
import { Fact, FactType, fail, Notice, ok, Proof, ProofType } from '../../core/models';

type PageState = 'loading' | 'ready' | 'error';

/** Étiquettes UI en français - les valeurs restent les enums de l'API. */
const FACT_TYPES: readonly { value: FactType; label: string }[] = [
  { value: 'experience', label: 'Expérience' },
  { value: 'skill', label: 'Compétence' },
  { value: 'project', label: 'Projet' },
  { value: 'education', label: 'Formation' },
  { value: 'achievement', label: 'Réussite' },
];

const PROOF_TYPES: readonly { value: ProofType; label: string }[] = [
  { value: 'note', label: 'Note' },
  { value: 'link', label: 'Lien' },
  { value: 'document', label: 'Document' },
];

// Messages de repli, sans jargon : le backend fournit le sien quand il a mieux.
const LOAD_FALLBACK = "Ton profil n'a pas pu être chargé.";
const FACTS_RELOAD_FALLBACK =
  "La liste des faits n'a pas pu être rechargée. Actualise la page (touche F5).";
const PROOFS_RELOAD_FALLBACK =
  "La liste des preuves n'a pas pu être rechargée. Actualise la page (touche F5).";
const IMPORT_FALLBACK =
  "Ce fichier n'a pas pu être lu. Tu peux toujours copier son texte et le coller ici.";

/** Profil maître + banque de preuves : la source de vérité que le wizard adapte ensuite. */
@Component({
  selector: 'cvforge-profile-page',
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePage {
  private readonly profileService = inject(ProfileService);
  private readonly factService = inject(FactService);
  private readonly proofService = inject(ProofService);
  private readonly extractService = inject(ExtractService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly factTypes = FACT_TYPES;
  protected readonly proofTypes = PROOF_TYPES;

  protected readonly state = signal<PageState>('loading');
  protected readonly loadError = signal('');
  protected readonly facts = signal<Fact[]>([]);
  protected readonly proofs = signal<Proof[]>([]);

  // --- Profil maître (un signal par champ, comme l'étape Sources) --------
  protected readonly fullName = signal('');
  protected readonly headline = signal('');
  protected readonly email = signal('');
  protected readonly phone = signal('');
  protected readonly location = signal('');
  /** Un lien par ligne (portfolio, profil en ligne, page perso...). */
  protected readonly linksText = signal('');
  protected readonly summary = signal('');
  /** CV complet importé/collé - le matching et le copilote s'en servent automatiquement. */
  protected readonly rawImportText = signal('');
  protected readonly profileHint = signal<Notice | null>(null);
  protected readonly savingProfile = signal(false);
  protected readonly importingCv = signal(false);

  // --- Formulaire fait (replié par défaut : les données d'abord) ----------
  protected readonly factFormOpen = signal(false);
  protected readonly factType = signal<FactType>('experience');
  protected readonly factTitle = signal('');
  protected readonly factContent = signal('');
  protected readonly factTags = signal('');
  protected readonly editingFactId = signal<string | null>(null);
  protected readonly factHint = signal<Notice | null>(null);

  // --- Formulaire preuve (replié par défaut) -------------------------------
  protected readonly proofFormOpen = signal(false);
  protected readonly proofType = signal<ProofType>('note');
  protected readonly proofTitle = signal('');
  protected readonly proofContent = signal('');
  protected readonly proofFactIds = signal<string[]>([]);
  protected readonly editingProofId = signal<string | null>(null);
  protected readonly proofHint = signal<Notice | null>(null);
  protected readonly attachingId = signal<string | null>(null);

  private readonly factById = computed(() => new Map(this.facts().map((f) => [f.id, f])));

  constructor() {
    this.loadAll();
  }

  // ------------------------------------------------------------- chargement

  protected loadAll(): void {
    this.state.set('loading');
    this.loadError.set('');
    this.profileService
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.fullName.set(p.full_name);
          this.headline.set(p.headline);
          this.email.set(p.email);
          this.phone.set(p.phone);
          this.location.set(p.location);
          this.linksText.set(p.links.join('\n'));
          this.summary.set(p.summary);
          this.rawImportText.set(p.raw_import_text ?? '');
          this.state.set('ready');
        },
        error: (err: unknown) => {
          this.loadError.set(describeError(err, LOAD_FALLBACK));
          this.state.set('error');
        },
      });
    this.reloadFacts();
    this.reloadProofs();
  }

  private reloadFacts(): void {
    this.factService
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (facts) => this.facts.set(facts),
        error: (err: unknown) => this.factHint.set(fail(describeError(err, FACTS_RELOAD_FALLBACK))),
      });
  }

  private reloadProofs(): void {
    this.proofService
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (proofs) => this.proofs.set(proofs),
        error: (err: unknown) =>
          this.proofHint.set(fail(describeError(err, PROOFS_RELOAD_FALLBACK))),
      });
  }

  // ------------------------------------------------------------ profil

  protected saveProfile(): void {
    if (this.savingProfile()) return;
    this.savingProfile.set(true);
    this.profileHint.set(null);
    this.profileService
      .update({
        full_name: this.fullName().trim(),
        headline: this.headline().trim(),
        email: this.email().trim(),
        phone: this.phone().trim(),
        location: this.location().trim(),
        links: this.linksText()
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean),
        summary: this.summary().trim(),
        raw_import_text: this.rawImportText().trim() || null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.savingProfile.set(false);
          this.profileHint.set(ok('Profil enregistré - sur ta machine, nulle part ailleurs.'));
        },
        error: (err: unknown) => {
          this.savingProfile.set(false);
          this.profileHint.set(
            fail(describeError(err, "Le profil n'a pas pu être enregistré. Réessaie.")),
          );
        },
      });
  }

  /** « Importer un fichier » : le texte extrait reste éditable, l'enregistrement est un geste à part. */
  protected onImportCv(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = ''; // permet de resélectionner le même fichier
    if (!file || this.importingCv()) return;
    this.importingCv.set(true);
    this.profileHint.set(null);
    this.extractService
      .extract(file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ text }) => {
          this.importingCv.set(false);
          this.rawImportText.set(text);
          this.profileHint.set(ok('Texte extrait - vérifie-le puis enregistre le profil.'));
        },
        error: (err: unknown) => {
          this.importingCv.set(false);
          this.profileHint.set(fail(describeError(err, IMPORT_FALLBACK)));
        },
      });
  }

  /** Sans cast : la valeur du <select> est validée contre la liste des types. */
  protected onFactTypeChange(value: string): void {
    const match = FACT_TYPES.find((t) => t.value === value);
    if (match) this.factType.set(match.value);
  }

  protected onProofTypeChange(value: string): void {
    const match = PROOF_TYPES.find((t) => t.value === value);
    if (match) this.proofType.set(match.value);
  }

  // ------------------------------------------------------------ faits

  protected typeLabel(value: FactType): string {
    return FACT_TYPES.find((t) => t.value === value)?.label ?? value;
  }

  protected proofCountOf(fact: Fact): number {
    return this.proofs().filter((p) => p.fact_ids.includes(fact.id)).length;
  }

  protected submitFact(): void {
    const title = this.factTitle().trim();
    if (title.length < 3) {
      this.factHint.set(fail('Donne un titre au fait (3 caractères minimum).'));
      return;
    }
    const payload = {
      type: this.factType(),
      title,
      content: this.factContent().trim(),
      tags: this.factTags()
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
    const editing = this.editingFactId();
    const request$ = editing
      ? this.factService.update(editing, payload)
      : this.factService.create(payload);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.cancelFactEdit();
        this.factHint.set(ok(editing ? 'Fait mis à jour.' : 'Fait ajouté.'));
        this.reloadFacts();
      },
      error: (err: unknown) =>
        this.factHint.set(
          fail(describeError(err, "Le fait n'a pas pu être enregistré. Réessaie.")),
        ),
    });
  }

  protected openFactForm(): void {
    this.cancelFactEdit();
    this.factFormOpen.set(true);
  }

  protected startFactEdit(fact: Fact): void {
    this.editingFactId.set(fact.id);
    this.factType.set(fact.type);
    this.factTitle.set(fact.title);
    this.factContent.set(fact.content);
    this.factTags.set(fact.tags.join(', '));
    this.factHint.set(null);
    this.factFormOpen.set(true);
  }

  protected cancelFactEdit(): void {
    this.factFormOpen.set(false);
    this.editingFactId.set(null);
    this.factType.set('experience');
    this.factTitle.set('');
    this.factContent.set('');
    this.factTags.set('');
    this.factHint.set(null);
  }

  /** Case « prouvable » : si l'enregistrement échoue, la case revient à son
   *  état réel - l'écran ne prétend jamais qu'un choix a été enregistré. */
  protected toggleValidated(fact: Fact, checkbox: HTMLInputElement): void {
    this.factHint.set(null);
    this.factService
      .update(fact.id, { validated: !fact.validated })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.reloadFacts(),
        error: (err: unknown) => {
          checkbox.checked = fact.validated;
          this.factHint.set(
            fail(describeError(err, "Le changement n'a pas pu être enregistré. Réessaie.")),
          );
        },
      });
  }

  protected removeFact(fact: Fact): void {
    if (!window.confirm(`Supprimer le fait « ${fact.title} » ?`)) return;
    this.factHint.set(null);
    this.factService
      .remove(fact.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.editingFactId() === fact.id) this.cancelFactEdit();
          this.factHint.set(ok('Fait supprimé.'));
          this.reloadFacts();
          this.reloadProofs(); // les liaisons preuve > fait ont pu changer
        },
        error: (err: unknown) =>
          this.factHint.set(
            fail(describeError(err, "Le fait n'a pas pu être supprimé. Réessaie.")),
          ),
      });
  }

  // ------------------------------------------------------------ preuves

  protected proofTypeLabel(value: ProofType): string {
    return PROOF_TYPES.find((t) => t.value === value)?.label ?? value;
  }

  protected factTitleOf(factId: string): string {
    return this.factById().get(factId)?.title ?? '(fait supprimé)';
  }

  protected downloadFile(proof: Proof): void {
    this.proofHint.set(null);
    this.proofService
      .file(proof.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => downloadBlob(blob, this.attachedName(proof)),
        error: (err: unknown) =>
          this.proofHint.set(
            fail(describeError(err, "La pièce jointe n'a pas pu être ouverte. Réessaie.")),
          ),
      });
  }

  protected attachedName(proof: Proof): string {
    const name = proof.file_name ?? '';
    return name.split('--').slice(1).join('--') || name;
  }

  protected toggleProofFact(factId: string): void {
    const current = this.proofFactIds();
    this.proofFactIds.set(
      current.includes(factId) ? current.filter((id) => id !== factId) : [...current, factId],
    );
  }

  protected submitProof(): void {
    const title = this.proofTitle().trim();
    if (title.length < 3) {
      this.proofHint.set(fail('Donne un titre à la preuve (3 caractères minimum).'));
      return;
    }
    const payload = {
      type: this.proofType(),
      title,
      content: this.proofContent().trim(),
      fact_ids: this.proofFactIds(),
    };
    const editing = this.editingProofId();
    const request$ = editing
      ? this.proofService.update(editing, payload)
      : this.proofService.create(payload);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.cancelProofEdit();
        this.proofHint.set(ok(editing ? 'Preuve mise à jour.' : 'Preuve ajoutée.'));
        this.reloadProofs();
      },
      error: (err: unknown) =>
        this.proofHint.set(
          fail(describeError(err, "La preuve n'a pas pu être enregistrée. Réessaie.")),
        ),
    });
  }

  protected openProofForm(): void {
    this.cancelProofEdit();
    this.proofFormOpen.set(true);
  }

  protected startProofEdit(proof: Proof): void {
    this.editingProofId.set(proof.id);
    this.proofType.set(proof.type);
    this.proofTitle.set(proof.title);
    this.proofContent.set(proof.content);
    this.proofFactIds.set([...proof.fact_ids]);
    this.proofHint.set(null);
    this.proofFormOpen.set(true);
  }

  protected cancelProofEdit(): void {
    this.proofFormOpen.set(false);
    this.editingProofId.set(null);
    this.proofType.set('note');
    this.proofTitle.set('');
    this.proofContent.set('');
    this.proofFactIds.set([]);
    this.proofHint.set(null);
  }

  protected removeProof(proof: Proof): void {
    if (!window.confirm(`Supprimer la preuve « ${proof.title} » ?`)) return;
    this.proofHint.set(null);
    this.proofService
      .remove(proof.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.editingProofId() === proof.id) this.cancelProofEdit();
          this.proofHint.set(ok('Preuve supprimée.'));
          this.reloadProofs();
          this.reloadFacts(); // les compteurs de preuves des faits changent
        },
        error: (err: unknown) =>
          this.proofHint.set(
            fail(describeError(err, "La preuve n'a pas pu être supprimée. Réessaie.")),
          ),
      });
  }

  protected onAttachFile(proof: Proof, input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = ''; // permet de resélectionner le même fichier
    if (!file || this.attachingId()) return;
    this.attachingId.set(proof.id);
    this.proofHint.set(null);
    this.proofService
      .attachFile(proof.id, file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.attachingId.set(null);
          this.proofHint.set(ok('Pièce jointe enregistrée.'));
          this.reloadProofs();
        },
        error: (err: unknown) => {
          this.attachingId.set(null);
          this.proofHint.set(
            fail(describeError(err, "La pièce jointe n'a pas pu être enregistrée. Réessaie.")),
          );
        },
      });
  }
}
