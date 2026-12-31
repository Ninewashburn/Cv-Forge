import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Jauge ronde de correspondance. L'arc clair montre le potentiel (LinkedIn). */
@Component({
  selector: 'cvforge-score-ring',
  template: `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#7b5cf5" />
          <stop offset="1" stop-color="#2a5bd7" />
        </linearGradient>
      </defs>
      <circle class="base" cx="50" cy="50" r="42" />
      @if (potential() !== null) {
        <circle
          class="potential"
          cx="50"
          cy="50"
          r="42"
          pathLength="100"
          [attr.stroke-dasharray]="potential() + ' 100'"
        />
      }
      <circle
        class="score"
        cx="50"
        cy="50"
        r="42"
        pathLength="100"
        [style.stroke-dasharray]="score() + ' 100'"
      />
    </svg>
    <span>{{ score() }}<small>%</small></span>
  `,
  styles: `
    :host {
      position: relative;
      flex: none;
      display: inline-grid;
      place-items: center;
      width: var(--ring, 84px);
      aspect-ratio: 1;
    }
    svg {
      position: absolute;
      inset: 0;
      rotate: -90deg;
    }
    circle {
      fill: none;
      stroke-width: 10;
    }
    .base {
      stroke: var(--well);
    }
    .potential {
      stroke: #f3c46b;
    }
    .score {
      stroke: url(#ring);
      transition: stroke-dasharray 0.4s ease;
    }
    span {
      font: 740 calc(var(--ring, 84px) * 0.27) / 1 var(--display);
      letter-spacing: -0.02em;
    }
    small {
      font-size: 0.6em;
      margin-left: 1px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScoreRing {
  readonly score = input.required<number>();
  readonly potential = input<number | null>(null);
}
