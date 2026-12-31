import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval, Subscription } from 'rxjs';

import { Icon } from '../../shared/icon/icon';

const MIN = 60;
const MAX = 90;
/** Débit posé à voix haute, en mots par seconde (environ 145 mots par minute). */
const PACE = 2.4;

export const spokenSeconds = (text: string): number =>
  Math.round((text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0) / PACE);

/** Chronomètre du pitch : 60 à 90 secondes, à dire à voix haute. */
@Component({
  selector: 'cvforge-pitch-timer',
  imports: [Icon],
  template: `
    <div class="dial" [attr.data-zone]="zone()">
      <strong>{{ clock() }}</strong>
      <span>{{ message() }}</span>
      <div class="scale" aria-hidden="true">
        <i class="target"></i>
        <i class="needle" [style.left.%]="position()"></i>
      </div>
    </div>
    <button type="button" class="btn btn-ghost" (click)="toggle()">
      <cvforge-icon name="mic" />
      {{ running() ? 'Arrêter' : 'Me chronométrer' }}
    </button>
  `,
  styleUrl: './pitch-timer.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PitchTimer {
  readonly text = input('');

  private readonly destroyRef = inject(DestroyRef);
  private ticking: Subscription | null = null;
  protected readonly running = signal(false);
  private readonly elapsed = signal<number | null>(null);

  /** Temps mesuré, sinon estimation d'après le texte. */
  private readonly seconds = computed(() => this.elapsed() ?? spokenSeconds(this.text()));
  protected readonly clock = computed(
    () => `${Math.floor(this.seconds() / 60)}:${String(this.seconds() % 60).padStart(2, '0')}`,
  );
  protected readonly position = computed(() => Math.min(100, (this.seconds() / 120) * 100));
  protected readonly zone = computed(() => {
    if (this.seconds() === 0) return 'empty';
    return this.seconds() < MIN ? 'short' : this.seconds() > MAX ? 'long' : 'good';
  });
  protected readonly message = computed(() => {
    const measured = this.elapsed() !== null;
    switch (this.zone()) {
      case 'empty':
        return this.running() ? 'Parle, le temps tourne.' : 'Vise 60 à 90 secondes.';
      case 'short':
        return this.running()
          ? 'Continue, tu as le temps.'
          : measured
            ? 'Un peu court : ajoute un exemple.'
            : 'Durée estimée, un peu courte.';
      case 'good':
        return measured ? 'Bonne durée.' : 'Durée estimée, dans la cible.';
      case 'long':
        return measured ? "Un peu long : garde l'essentiel." : 'Durée estimée, un peu longue.';
    }
  });

  protected toggle(): void {
    if (this.running()) {
      this.ticking?.unsubscribe();
      this.running.set(false);
      return;
    }
    const start = Date.now();
    this.elapsed.set(0);
    this.running.set(true);
    this.ticking = interval(250)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.elapsed.set(Math.floor((Date.now() - start) / 1000)));
  }
}
