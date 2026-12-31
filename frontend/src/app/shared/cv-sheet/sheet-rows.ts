import { CvBlock } from '../../core/models';

/** Passage du CV à étiqueter : prouvé (texte de la preuve) ou sans preuve. */
export interface SheetMark {
  readonly claim: string;
  readonly proof: string | null;
}

export type MarkState = 'proven' | 'unproven';

export interface SheetRow {
  readonly block: CvBlock;
  readonly state: MarkState | null;
  /** Ce que disent les preuves reliées à cette ligne. */
  readonly proofs: readonly string[];
}

/** Compare sans tenir compte de la ponctuation ni des espaces : la mise en page
 *  a retiré le tiret des puces et les parenthèses des dates. */
function words(text: string): string {
  return ` ${
    text
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu)
      ?.join(' ') ?? ''
  } `;
}

/** Associe chaque ligne du CV aux passages ajoutés qu'elle contient. Une ligne
 *  n'est « prouvée » que si TOUS ses ajouts le sont. */
export function sheetRows(blocks: readonly CvBlock[], marks: readonly SheetMark[]): SheetRow[] {
  const claims = marks
    .map((mark) => ({ mark, text: words(mark.claim) }))
    .filter(({ text }) => text.trim().length > 0);
  return blocks.map((block) => {
    const line = words(`${block.text} ${block.aside}`);
    const found = claims.filter(({ text }) => line.includes(text) || text.includes(line));
    if (found.length === 0) return { block, state: null, proofs: [] };
    return {
      block,
      state: found.every(({ mark }) => mark.proof !== null) ? 'proven' : 'unproven',
      proofs: found.flatMap(({ mark }) => (mark.proof ? [mark.proof] : [])),
    };
  });
}
