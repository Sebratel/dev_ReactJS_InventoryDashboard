import { toCsv } from '../../common/helpers/csv.helper.js';
import type { PreNote, PurchasingModel } from '../../model/model.types.js';
import { applyFilters, DETAIL_ROW_LIMIT, limitRows, type FilterSelection, type FilterSpec } from '../reports/report-filter.js';

/**
 * Gerencial · PRÉ-NOTA: as notas de compra lançadas no Voalle e ainda
 * pendentes, com pedido de compra. É a fila de agora, não um histórico: a nota
 * sai da lista quando deixa de estar pendente no Voalle.
 */
export const PRE_NOTE_SPEC: FilterSpec<PreNote> = {
  lists: [
    { key: 'supplier', values: (r) => r.supplier },
    { key: 'orderNumber', values: (r) => String(r.orderNumber) },
    { key: 'documentNumber', values: (r) => r.documentNumber },
  ],
};

/** Entrada mais recente primeiro, como a tela do Voalle; no mesmo dia, a emissão mais recente. */
export const sortPreNotes = (rows: readonly PreNote[]): PreNote[] => [...rows].sort((a, b) => (
  (b.entryDate ?? '').localeCompare(a.entryDate ?? '') || (b.issueDate ?? '').localeCompare(a.issueDate ?? '') || b.id - a.id
));

export function buildPreNotesReport(model: Pick<PurchasingModel, 'preNotes'>, selection: FilterSelection) {
  const { rows, options } = applyFilters(model.preNotes, PRE_NOTE_SPEC, selection);
  return {
    options,
    kpis: { notes: rows.length, totalAmount: rows.reduce((sum, r) => sum + (r.totalAmount ?? 0), 0) },
    notes: limitRows(sortPreNotes(rows), DETAIL_ROW_LIMIT),
  };
}

export function preNotesCsv(model: Pick<PurchasingModel, 'preNotes'>, selection: FilterSelection): string {
  return toCsv<PreNote>([
    { header: 'EMISSÃO', value: (r) => r.issueDate },
    { header: 'ENTRADA', value: (r) => r.entryDate },
    { header: 'FORNECEDOR', value: (r) => r.supplier },
    { header: 'PEDIDO DE COMPRA', value: (r) => r.orderNumber },
    { header: 'TOTAL', value: (r) => r.totalAmount },
    { header: 'DCTO', value: (r) => r.documentNumber },
  ], sortPreNotes(applyFilters(model.preNotes, PRE_NOTE_SPEC, selection).rows));
}
