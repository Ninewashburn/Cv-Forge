import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { AppStatus } from '../../core/app-status';
import { Icon } from '../../shared/icon/icon';

/** Layout de l'application : masthead + navigation + zone de contenu routée,
 *  et le bandeau d'alerte global (serveur arrêté, erreur non prévue). */
@Component({
  selector: 'cvforge-shell',
  imports: [Icon, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell {
  protected readonly status = inject(AppStatus);
}
