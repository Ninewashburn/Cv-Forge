import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { debounceTime, forkJoin, Observable, of, Subject, switchMap } from 'rxjs';

import { ApplicationService, OfferService, VariantService } from '../../core/api';
import { describeError } from '../../core/api/errors';
import { downloadBlob } from '../../core/download';
import {
  Application,
  APPLICATION_STATUSES,
  ApplicationStatus,
  ApplicationUpdate,
  CopilotPrompt,
  Interview,
  Offer,
} from '../../core/models';
import { dayIn, isDue, reminderFile } from '../../core/reminder';
import { AiHelp, PromptIntent } from '../../shared/ai-help/ai-help';
import { Icon, IconName } from '../../shared/icon/icon';
import { Tool, ToolHue } from '../../shared/tool/tool';
import { PitchTimer } from './pitch-timer';
import { SentCv } from './sent-cv';

type Tab = 'entretien' | 'message' | 'cv' | 'notes';

interface Milestone {
  readonly label: string;
  readonly icon: IconName;
  readonly hue: ToolHue;
  readonly done: boolean;
  readonly date: string | null;
}

/** Une question de la grille des 5P (d'après Philippe, RH). */
interface Prompted {
  readonly key: Exclude<keyof Interview, 'pitch'>;
  readonly label: string;
  readonly hint: string;
}

/** Dossier d'une candidature : tout ce qui se passe une fois le CV envoyé.
 *  Chaque champ s'enregistre seul, à la pause de frappe. */
@Component({
  selector: 'cvforge-candidature',
  imports: [AiHelp, DatePipe, Icon, PitchTimer, RouterLink, SentCv, Tool],
  templateUrl: './candidature.html',
  styleUrl: './candidature.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Changer d'application sur téléphone peut fermer la page : on enregistre avant.
  host: { '(document:visibilitychange)': 'flush()' },
})
export class Candidature implements OnInit {
  /** Identifiant lu dans l'adresse (withComponentInputBinding). */
  readonly id = input.required<string>();

  private readonly applications = inject(ApplicationService);
  private readonly offers = inject(OfferService);
  private readonly variants = inject(VariantService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly application = signal<Application | null>(null);
  protected readonly offer = signal<Offer | null>(null);
  /** CV exact envoyé : sert de seule source à la consigne du message. */
  private readonly sentText = signal('');
  protected readonly unproven = signal<readonly string[]>([]);
  protected readonly error = signal('');
  protected readonly saved = signal(true);

  protected readonly statuses = APPLICATION_STATUSES;
  protected readonly tabs: readonly { id: Tab; label: string }[] = [
    { id: 'entretien', label: "Préparer l'entretien" },
    { id: 'message', label: 'Message' },
    { id: 'cv', label: 'CV envoyé' },
    { id: 'notes', label: 'Notes' },
  ];
  protected readonly tab = signal<Tab>('entretien');

  protected readonly grid: readonly Prompted[] = [
    {
      key: 'entreprise',
      label: 'Pourquoi cette entreprise ?',
      hint: "Une actualité, un produit, une valeur qui te parle. Quelque chose que tu n'écrirais pas à une autre.",
    },
    {
      key: 'poste',
      label: "Qu'as-tu compris du poste ?",
      hint: "Les trois choses qu'on attend vraiment de la personne.",
    },
    {
      key: 'parcours',
      label: 'Ton parcours, en fil conducteur',
      hint: "Pas la liste du CV : ce qui t'a mené d'une étape à la suivante, jusqu'ici.",
    },
    {
      key: 'personnalite',
      label: 'Ta façon de travailler',
      hint: 'Une qualité, et la situation réelle qui la montre.',
    },
    {
      key: 'questions',
      label: 'Tes questions à poser',
      hint: "L'équipe, les premiers mois, ce qui fait qu'une recrue réussit ici...",
    },
  ];

  protected readonly messageIntent: readonly PromptIntent[] = [
    { kind: 'ecrire', label: 'Écrire', hint: "Message d'accompagnement" },
  ];
  protected readonly buildPrompt = (): Observable<CopilotPrompt> =>
    this.offers.copilotPrompt(this.application()?.offer_id ?? '', {
      text: this.sentText(),
      kind: 'ecrire',
    });

  protected readonly links = {
    interview:
      'https://www.apec.fr/tous-nos-outils/fiche-outils/simulateur--sentrainer-a-lentretien-de-recrutement.html',
    jobs: 'https://candidat.francetravail.fr/metierscope/',
  } as const;

  protected readonly due = computed(() => isDue(this.application()?.remind_on ?? null));

  protected readonly milestones = computed<Milestone[]>(() => {
    const a = this.application();
    if (!a) return [];
    const reached = (...statuses: ApplicationStatus[]): boolean => statuses.includes(a.status);
    return [
      { label: 'CV envoyé', icon: 'send', hue: 'violet', done: true, date: a.sent_at },
      {
        label: 'Relance',
        icon: 'bell',
        hue: 'ember',
        done: this.due() || reached('reponse', 'entretien', 'refus'),
        date: a.remind_on,
      },
      {
        label: 'Réponse',
        icon: 'chat',
        hue: 'blue',
        done: reached('reponse', 'entretien', 'refus'),
        date: null,
      },
      {
        label: 'Entretien',
        icon: 'calendar',
        hue: 'plum',
        done: reached('entretien'),
        date: null,
      },
    ];
  });

  /** Modifications en attente d'enregistrement. */
  private pending: ApplicationUpdate = {};
  private readonly edits = new Subject<void>();

  constructor() {
    this.edits.pipe(debounceTime(600), takeUntilDestroyed()).subscribe(() => this.flush());
    // Quitter la page n'attend pas la pause de frappe.
    this.destroyRef.onDestroy(() => this.flush());
  }

  ngOnInit(): void {
    this.applications
      .get(this.id())
      .pipe(
        switchMap((application) =>
          forkJoin({
            application: of(application),
            offer: this.offers.get(application.offer_id),
            variant: application.variant_id ? this.variants.get(application.variant_id) : of(null),
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ application, offer, variant }) => {
          this.application.set(application);
          this.offer.set(offer);
          this.sentText.set(variant?.adapted_text ?? '');
          this.unproven.set(
            (variant?.sentences ?? []).filter((s) => !s.source_proof_ids.length).map((s) => s.text),
          );
        },
        error: (err: unknown) =>
          this.error.set(describeError(err, "Cette candidature n'a pas pu être ouverte.")),
      });
  }

  /** Affiche tout de suite, enregistre à la pause de frappe. */
  protected edit(changes: ApplicationUpdate): void {
    this.application.update((a) => (a ? { ...a, ...changes } : a));
    this.pending = { ...this.pending, ...changes };
    this.saved.set(false);
    this.edits.next();
  }

  protected editInterview(key: keyof Interview, value: string): void {
    const interview = this.application()?.interview;
    if (interview) this.edit({ interview: { ...interview, [key]: value } });
  }

  protected setStatus(status: ApplicationStatus): void {
    this.edit({ status });
    this.flush();
  }

  protected remindIn(days: number): void {
    this.edit({ remind_on: dayIn(days) });
  }

  protected addToCalendar(): void {
    const a = this.application();
    if (!a?.remind_on) return;
    downloadBlob(
      reminderFile(this.offer()?.title || 'candidature', a.remind_on, a.id),
      'relance.ics',
    );
  }

  protected remove(): void {
    if (!window.confirm('Retirer cette candidature de ton suivi ?')) return;
    this.pending = {};
    this.applications
      .remove(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl('/'),
        error: (err: unknown) =>
          this.error.set(describeError(err, "La candidature n'a pas pu être retirée. Réessaie.")),
      });
  }

  protected flush(): void {
    const changes = this.pending;
    if (Object.keys(changes).length === 0) return;
    this.pending = {};
    // Sans takeUntilDestroyed : l'enregistrement doit aboutir même si on quitte
    // la page. Un seul appel HTTP, qui se termine de lui-même.
    this.applications.update(this.id(), changes).subscribe({
      next: () => {
        this.saved.set(Object.keys(this.pending).length === 0);
        this.error.set('');
      },
      error: (err: unknown) => {
        this.pending = { ...changes, ...this.pending }; // on réessaiera à la prochaine frappe
        this.error.set(
          describeError(err, "La dernière modification n'est pas enregistrée. Réessaie."),
        );
      },
    });
  }
}
