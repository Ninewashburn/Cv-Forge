import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { CvPreview, Draft, ReadabilityCheck } from '../models';

/** Aperçu du CV en cours d'adaptation, et brouillon du parcours. */
@Injectable({ providedIn: 'root' })
export class CvService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  /** Mise en page et relecture. Rien n'est enregistré. */
  preview(text: string): Observable<CvPreview> {
    return this.http.post<CvPreview>(`${this.base}/cv/preview`, { text });
  }

  /** Fabrique le PDF et le relit : plus long, à ne lancer que si on le regarde. */
  readability(text: string): Observable<ReadabilityCheck[]> {
    return this.http.post<ReadabilityCheck[]>(`${this.base}/cv/readability`, { text });
  }

  draft(): Observable<Draft> {
    return this.http.get<Draft>(`${this.base}/draft`);
  }

  saveDraft(draft: Draft): Observable<void> {
    return this.http.put<void>(`${this.base}/draft`, draft);
  }
}
