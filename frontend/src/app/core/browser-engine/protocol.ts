/** Messages échangés entre l'application et le worker qui exécute Python. */
export interface EngineRequest {
  readonly id: number;
  readonly method: string;
  readonly path: string;
  readonly query: string;
  readonly contentType: string;
  readonly body: ArrayBuffer;
}

export interface EngineResponse {
  readonly id: number;
  readonly status: number;
  readonly contentType: string;
  readonly body: ArrayBuffer;
}
