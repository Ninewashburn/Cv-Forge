import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  EMPTY,
  filter,
  forkJoin,
  Observable,
  of,
  switchMap,
} from 'rxjs';

import { environment } from '../../../../environments/environment';
import { CvService, LlmService, ProofService } from '../../../core/api';
import { describeError } from '../../../core/api/errors';
import {
  CopilotPrompt,
  CvBlock,
  CvRemark,
  fail,
  LlmConfig,
  MatchingResult,
  Notice,
  ok,
  PromptKind,
  Proof,
  ReadabilityCheck,
} from '../../../core/models';
import { AiHelp, PromptIntent } from '../../../shared/ai-help/ai-help';
import { CvSheet } from '../../../shared/cv-sheet/cv-sheet';
import { Icon } from '../../../shared/icon/icon';
import { ScoreRing } from '../../../shared/score-ring/score-ring';
import { Tool } from '../../../shared/tool/tool';
import { asWritten, buildHighlightSegments } from '../text-highlight';
import { WizardStore } from '../wizard-store';

/** Sur téléphone, une vue à la fois ; sur grand écran, les trois côte à côte. */
type View = 'texte' | 'apercu' | 'outils';
/** Texte affiché dans la colonne de gauche. */
type Source = 'adapte' | 'original' | 'annonce';

/** Étape 3 : écrire, voir le CV se mettre en page, et le panneau « Outils et
 *  assistance ». Tout fonctionne sans IA ; l'aide de l'IA est un outil parmi d'autres. */
@Component({
  selector: 'cvforge-adaptation',
  imports: [AiHelp, CvSheet, Icon, RouterLink, ScoreRing, Tool],
  templateUrl: './adaptation.html',
  styleUrl: './adaptation.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdaptationStep {
  protected readonly store = inject(WizardStore);
  private readonly llm = inject(LlmService);
  private readonly cv = inject(CvService);
  private readonly proofService = inject(ProofService);
  private readonly destroyRef = inject(DestroyRef);

  // --- Texte et aperçu ----------------------------------------------------
  protected readonly views: readonly { id: View; label: string }[] = [
    { id: 'texte', label: 'Texte' },
    { id: 'apercu', label: 'Aperçu' },
    { id: 'outils', label: 'Outils' },
  ];
  protected readonly activeView = signal<View>('texte');
  protected readonly sources: readonly { id: Source; label: string }[] = [
    { id: 'adapte', label: 'CV adapté' },
    { id: 'original', label: 'Original' },
    { id: 'annonce', label: 'Annonce' },
  ];
  protected readonly shown = signal<Source>('adapte');
  protected readonly blocks = signal<readonly CvBlock[]>([]);

  // --- Outils sans IA -----------------------------------------------------
  protected readonly live = signal<MatchingResult | null>(null);
  /** Le dernier recalcul a échoué : le score affiché n'est plus à jour. Dit à l'écran. */
  protected readonly liveError = signal(false);
  protected readonly remarks = signal<readonly CvRemark[]>([]);
  protected readonly proofs = signal<readonly Proof[]>([]);

  protected readonly readabilityOpen = signal(false);
  protected readonly readability = signal<readonly ReadabilityCheck[]>([]);
  protected readonly readabilityError = signal('');
  protected readonly readabilityBadge = computed(() => {
    const checks = this.readability();
    return checks.length ? `${checks.filter((c) => c.passed).length}/${checks.length}` : '';
  });

  // --- Aide de l'IA de l'utilisateur --------------------------------------
  protected readonly kind = signal<PromptKind>('adapter');
  protected readonly intents: readonly PromptIntent[] = [
    { kind: 'adapter', label: 'Adapter', hint: "Reformuler pour l'offre" },
    { kind: 'auditer', label: 'Auditer', hint: 'Un avis de recruteur' },
    { kind: 'muscler', label: 'Muscler', hint: 'Des phrases plus directes' },
    { kind: 'accrocher', label: 'Accrocher', hint: 'Trois lignes en haut du CV' },
  ];
  protected readonly buildPrompt = (kind: PromptKind): Observable<CopilotPrompt> =>
    this.store.buildPrompt(kind);

  /** Édition navigateur : pas de clé API, elle serait stockée dans le navigateur. */
  protected readonly inBrowser = environment.inBrowser;
  protected readonly llmConfig = signal<LlmConfig | null>(null);
  protected readonly llmConfigError = signal(false);
  protected readonly keyInput = signal('');
  protected readonly savingKey = signal(false);
  /** Consentement explicite : coché à chaque session, jamais présumé. */
  protected readonly consent = signal(false);
  protected readonly adapting = signal(false);
  protected readonly apiNotice = signal<Notice | null>(null);

  // --- Surlignage ---------------------------------------------------------
  private readonly editor = viewChild<ElementRef<HTMLTextAreaElement>>('adapted');
  private readonly backdrop = viewChild<ElementRef<HTMLElement>>('backdrop');

  /** Mots-clés de l'offre déjà couverts par le texte courant (matching live). */
  private readonly coveredKeywords = computed(() =>
    (this.live()?.keywords ?? []).filter((k) => k.covered).map((k) => k.keyword),
  );

  /** Segments d'affichage (fond seulement) alignés sur le textarea éditable :
   *  vert = mot-clé couvert, teinte = ligne de section. Aucun gras (métrique). */
  protected readonly highlightSegments = computed(() =>
    buildHighlightSegments(this.store.adaptedText(), this.coveredKeywords()),
  );

  constructor() {
    this.watchText();
    this.watchReadability();
    this.loadProofs();
    if (!this.inBrowser) this.reloadLlmConfig();

    // Le fond suit le texte APRÈS son affichage : écrire en bas du CV fait
    // défiler le champ avant que le fond n'ait grandi, et le décalait.
    afterRenderEffect(() => {
      this.highlightSegments();
      const editor = this.editor()?.nativeElement;
      const backdrop = this.backdrop()?.nativeElement;
      if (editor && backdrop) backdrop.scrollTop = editor.scrollTop;
    });
  }

  /** Correspondance, aperçu et relecture : recalcul (sans IA) à chaque pause de
   *  frappe. Un échec ne tue jamais le flux (catchError > EMPTY) : le prochain
   *  caractère relance le calcul. */
  private watchText(): void {
    toObservable(this.store.adaptedText)
      .pipe(
        debounceTime(350),
        distinctUntilChanged(),
        switchMap((text) => {
          if (!text.trim()) return of(null);
          return forkJoin({
            match: this.store.liveMatch(text),
            preview: this.store.preview(text),
          }).pipe(
            catchError(() => {
              this.liveError.set(true);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.liveError.set(false);
        this.live.set(result?.match ?? null);
        this.blocks.set(result?.preview.blocks ?? []);
        this.remarks.set(result?.preview.remarks ?? []);
      });
  }

  /** Fabriquer puis relire le PDF est plus long : seulement si on le regarde. */
  private watchReadability(): void {
    toObservable(computed(() => (this.readabilityOpen() ? this.store.adaptedText().trim() : '')))
      .pipe(
        debounceTime(500),
        distinctUntilChanged(),
        filter((text) => text.length > 0),
        switchMap((text) =>
          this.cv.readability(text).pipe(
            catchError((err: unknown) => {
              this.readability.set([]);
              this.readabilityError.set(
                describeError(err, "Le PDF n'a pas pu être relu. Réessaie dans un instant."),
              );
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((checks) => {
        this.readabilityError.set('');
        this.readability.set(checks);
      });
  }

  private loadProofs(): void {
    this.proofService
      .list()
      .pipe(
        catchError(() => of([])),
        takeUntilDestroyed(),
      )
      .subscribe((proofs) => this.proofs.set(proofs));
  }

  private reloadLlmConfig(): void {
    this.llm
      .getConfig()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (config) => {
          this.llmConfig.set(config);
          this.llmConfigError.set(false);
        },
        error: () => {
          this.llmConfig.set(null);
          this.llmConfigError.set(true);
        },
      });
  }

  protected saveKey(): void {
    const key = this.keyInput().trim();
    if (!key || this.savingKey()) return;
    this.savingKey.set(true);
    this.apiNotice.set(null);
    this.llm
      .saveConfig(key)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (config) => {
          this.savingKey.set(false);
          this.keyInput.set(''); // la clé ne reste jamais dans le navigateur
          this.llmConfig.set(config);
          this.apiNotice.set(ok('Clé enregistrée sur ta machine (jamais dans le navigateur).'));
        },
        error: (err: unknown) => {
          this.savingKey.set(false);
          this.apiNotice.set(
            fail(describeError(err, "La clé n'a pas pu être enregistrée. Réessaie.")),
          );
        },
      });
  }

  protected removeKey(): void {
    if (!window.confirm('Retirer ta clé API de cette machine ?')) return;
    this.apiNotice.set(null);
    this.llm
      .removeConfig()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.consent.set(false);
          this.apiNotice.set(ok('Clé retirée de cette machine.'));
          this.reloadLlmConfig();
        },
        error: (err: unknown) =>
          this.apiNotice.set(fail(describeError(err, "La clé n'a pas pu être retirée. Réessaie."))),
      });
  }

  protected runAdapt(): void {
    if (this.adapting() || !this.consent() || !this.llmConfig()?.configured) return;
    this.adapting.set(true);
    this.apiNotice.set(null);
    this.store
      .adaptWithApi(this.kind())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.adapting.set(false);
          // Proposition, jamais appliquée en silence : elle remplace le champ
          // éditable, et l'export reste verrouillé tant que l'Avant/Après
          // n'a pas été validé (porte d'intégrité du store).
          this.store.adaptedText.set(result.adapted_text);
          this.apiNotice.set(
            ok(
              `Proposition de ${result.model} reçue - vérifie chaque changement dans l'Avant / Après.`,
            ),
          );
        },
        error: (err: unknown) => {
          this.adapting.set(false);
          this.apiNotice.set(
            fail(describeError(err, "L'appel à l'IA n'a pas abouti. Réessaie dans un instant.")),
          );
        },
      });
  }

  protected label(keyword: string): string {
    return asWritten(keyword, this.store.offerText());
  }

  protected resetAdapted(): void {
    if (window.confirm("Effacer tes modifications et repartir de l'original ?")) {
      this.store.adaptedText.set(this.store.cvText());
    }
  }
}
