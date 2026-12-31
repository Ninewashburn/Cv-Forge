import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { Icon, IconName } from '../icon/icon';

export type ToolHue = 'violet' | 'blue' | 'green' | 'amber' | 'plum' | 'ember';

/** Un outil du panneau « Outils et assistance » : une carte qui se déplie. */
@Component({
  selector: 'cvforge-tool',
  imports: [Icon],
  template: `
    <details [attr.data-hue]="hue()" [open]="open()" (toggle)="onToggle($event)">
      <summary>
        <span class="mark"><cvforge-icon [name]="icon()" /></span>
        <span class="name">{{ name() }}</span>
        @if (badge()) {
          <span class="badge">{{ badge() }}</span>
        }
        <cvforge-icon class="chevron" name="chevron" />
      </summary>
      <div class="body"><ng-content /></div>
    </details>
  `,
  styles: `
    :host {
      display: block;
    }
    details {
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
    }
    summary {
      display: flex;
      align-items: center;
      gap: 11px;
      min-height: 60px;
      padding: 10px 14px;
      cursor: pointer;
      list-style: none;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    summary:focus-visible {
      border-radius: var(--radius);
    }
    .mark {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 11px;
      background: var(--hue-soft);
      color: var(--hue);
      font-size: 15px;
    }
    .name {
      flex: 1;
      font-weight: 680;
      line-height: 1.25;
    }
    .badge {
      background: var(--hue-soft);
      color: var(--hue);
      border-radius: 99px;
      padding: 4px 9px;
      font-size: 13px;
      font-weight: 680;
    }
    .chevron {
      color: var(--muted);
      transition: rotate 0.18s ease;
    }
    [open] .chevron {
      rotate: 180deg;
    }
    .body {
      padding: 2px 16px 17px;
      font-size: 15px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Tool {
  readonly name = input.required<string>();
  readonly icon = input.required<IconName>();
  readonly hue = input<ToolHue>('violet');
  readonly badge = input('');
  readonly open = input(false);
  /** Vrai à l'ouverture : permet de ne lancer un calcul que s'il est regardé. */
  readonly opened = output<boolean>();

  protected onToggle(event: Event): void {
    this.opened.emit((event.target as HTMLDetailsElement).open);
  }
}
