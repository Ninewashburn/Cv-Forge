import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';

import { describeError } from '../../core/api/errors';
import { CopilotPrompt, fail, Notice, ok, PromptKind } from '../../core/models';

export interface PromptIntent {
  readonly kind: PromptKind;
  readonly label: string;
  readonly hint: string;
}

/**
 * Se faire aider par SON ChatGPT ou SON Claude : CVForge prépare une consigne
 * stricte, l'utilisateur la colle lui-même. Rien ne part tout seul.
 */
@Component({
  selector: 'cvforge-ai-help',
  templateUrl: './ai-help.html',
  styleUrl: './ai-help.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiHelp {
  readonly intents = input.required<readonly PromptIntent[]>();
  readonly build = input.required<(kind: PromptKind) => Observable<CopilotPrompt>>();
  readonly kind = model.required<PromptKind>();

  private readonly destroyRef = inject(DestroyRef);
  protected readonly prompt = signal('');
  protected readonly busy = signal(false);
  protected readonly notice = signal<Notice | null>(null);

  protected choose(kind: PromptKind): void {
    this.kind.set(kind);
    this.prompt.set('');
    this.notice.set(null);
  }

  protected prepare(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.notice.set(null);
    this.build()(this.kind())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ prompt }) => {
          this.prompt.set(prompt);
          this.busy.set(false);
          void this.copy();
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.notice.set(
            fail(describeError(err, "La consigne n'a pas pu être préparée. Réessaie.")),
          );
        },
      });
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.prompt());
      this.notice.set(ok('Consigne copiée. Ouvre ton IA et colle-la.'));
    } catch {
      this.notice.set(
        ok('Consigne prête. Sélectionne le texte ci-dessous, copie-le, puis colle-le dans ton IA.'),
      );
    }
  }
}
