import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Tracés 24x24, traits arrondis. Dessinés ici : pas de bibliothèque à charger. */
const PATHS = {
  home: 'M4 11.5 12 5l8 6.5M6 10v9h12v-9M10 19v-5h4v5',
  file: 'M7 3.5h7l4 4V20.5H7zM14 3.5V8h4M10 12h5M10 15.5h5',
  shield: 'M12 3.5 19 6v5.5c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6zM9 12l2.2 2.2L15.2 10',
  sparkle: 'M11 4.5 12.8 10 18 12l-5.2 2L11 19.5 9.2 14 4 12l5.2-2zM18.5 4v4M16.5 6h4',
  eye: 'M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6zM12 9.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2z',
  scan: 'M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8 9.5h8M8 14.5h5',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4',
  chat: 'M4.5 5h15v11H12l-4.5 4v-4h-3zM8.5 9h7M8.5 12.3h4.5',
  mic: 'M12 4a2.6 2.6 0 0 1 2.6 2.6v4.8a2.6 2.6 0 0 1-5.2 0V6.6A2.6 2.6 0 0 1 12 4zM6 11.5a6 6 0 0 0 12 0M12 17.5v3M9 20.5h6',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3L11.8 6.5M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1.2-1.2',
  target: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  check: 'm5.5 12.5 4.2 4.2 8.8-9.2',
  send: 'M20.5 3.5 3.5 10.8l6.4 2.8 2.8 6.4zM9.9 13.6l4.6-4.6',
  calendar: 'M5 6.5h14v13H5zM5 10.5h14M9 4v4M15 4v4',
  flag: 'M6 20.5v-16M6 5h11.5l-2.3 3.8 2.3 3.7H6',
  download: 'M12 4v10.5M7.5 10.5 12 15l4.5-4.5M5 19.5h14',
  chevron: 'm7 10 5 5 5-5',
  alert: 'M12 4.5 20.5 19h-17zM12 10v4.2M12 16.6v.1',
} as const;

export type IconName = keyof typeof PATHS;

/** Icône décorative : le texte à côté dit toujours la même chose. */
@Component({
  selector: 'cvforge-icon',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="path()" /></svg>`,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      width: 1.35em;
      height: 1.35em;
    }
    svg {
      width: 100%;
      height: 100%;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.9;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Icon {
  readonly name = input.required<IconName>();
  protected readonly path = computed(() => PATHS[this.name()]);
}
