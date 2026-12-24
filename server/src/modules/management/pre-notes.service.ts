import { toCsv, type CsvColumn } from '../../common/helpers/csv.helper.js';
import type { PreNote, PreNoteHistory, PurchasingModel } from '../../model/model.types.js';
import { applyFilters, DETAIL_ROW_LIMIT, limitRows, type FilterSelection, type FilterSpec } from '../reports/report-filter.js';
import { monthLabel } from './period-comparison.js';

/**
 * Gerencial · PRÉ-NOTA: as notas de compra lançadas no Voalle, com pedido de
 * compra. São duas leituras: a fila das pendentes de agora (a nota sai dela
 * quando deixa de estar pendente) e o histórico das que entraram, pelo log do
 * Voalle, que dá o gráfico por mês e a tabela das que já passaram. Os filtros
 * valem para as duas.
 */
export const PRE_NOTE_SPEC: FilterSpec<PreNote> = {
  lists: [
    { key: 'supplier', values: (r) => r.supplier },
    { key: 'orderNumber', values: (r) => String(r.orderNumber) },
    { key: 'documentNumber', values: (r) => r.documentNumber },
  ],
};

type PreNoteTables = Pick<PurchasingModel, 'preNotes' | 'preNoteHistory'>;

const isHistory = (r: PreNote | PreNoteHistory): r is PreNoteHistory => 'enteredAt' in r;

/** Um filtro só para a fila e o histórico: as opções juntam as duas. */
function filterPreNotes(model: PreNoteTables, selection: FilterSelection) {
  const { rows, options } = applyFilters<PreNote | PreNoteHistory>([...model.preNotes, ...model.preNoteHistory], PRE_NOTE_SPEC, selection);
  const history = rows.filter(isHistory);
  return {
    options,
    pending: sortPreNotes(rows.filter((r) => !isHistory(r))),
    history,
    done: history.filter((r) => !r.pending).sort((a, b) => b.enteredAt.localeCompare(a.enteredAt) || b.id - a.id),
  };
}

const sumAmount = (rows: readonly PreNote[]) => rows.reduce((sum, r) => sum + (r.totalAmount ?? 0), 0);

/** Entrada mais recente primeiro, como a tela do Voalle; no mesmo dia, a emissão mais recente. */
export const sortPreNotes = (rows: readonly PreNote[]): PreNote[] => [...rows].sort((a, b) => (
  (b.entryDate ?? '').localeCompare(a.entryDate ?? '') || (b.issueDate ?? '').localeCompare(a.issueDate ?? '') || b.id - a.id
));

/** Quantas entraram em cada mês, do primeiro ao último com pré-nota; mês sem nenhuma no meio entra zerado. */
export function monthlyPreNotes(rows: readonly Pick<PreNoteHistory, 'enteredAt'>[]) {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.enteredAt.slice(0, 7), (counts.get(r.enteredAt.slice(0, 7)) ?? 0) + 1);
  const keys = [...counts.keys()].sort();
  const last = keys.at(-1) ?? '';
  const months = [];
  for (let key = keys[0]; key && key <= last;) {
    const year = Number(key.slice(0, 4));
    const month = Number(key.slice(5, 7));
    const notes = counts.get(key) ?? 0;
    months.push({ key, label: monthLabel({ year, month }), total: notes, values: { notes } });
    key = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
  }
  return months;
}

export function buildPreNotesReport(model: PreNoteTables, selection: FilterSelection) {
  const { options, pending, history, done } = filterPreNotes(model, selection);
  return {
    options,
    kpis: { notes: pending.length, totalAmount: sumAmount(pending) },
    months: monthlyPreNotes(history),
    done: { ...limitRows(done, DETAIL_ROW_LIMIT), totalAmount: sumAmount(done) },
    notes: limitRows(pending, DETAIL_ROW_LIMIT),
  };
}

const NOTE_COLUMNS: CsvColumn<PreNote>[] = [
  { header: 'EMISSÃO', value: (r) => r.issueDate },
  { header: 'ENTRADA', value: (r) => r.entryDate },
  { header: 'FORNECEDOR', value: (r) => r.supplier },
  { header: 'PEDIDO DE COMPRA', value: (r) => r.orderNumber },
  { header: 'TOTAL', value: (r) => r.totalAmount },
  { header: 'DCTO', value: (r) => r.documentNumber },
];

export const preNotesCsv = (model: PreNoteTables, selection: FilterSelection): string => (
  toCsv<PreNote>(NOTE_COLUMNS, filterPreNotes(model, selection).pending)
);

export const donePreNotesCsv = (model: PreNoteTables, selection: FilterSelection): string => (
  toCsv<PreNoteHistory>([
    { header: 'ENTROU COMO PRÉ-NOTA', value: (r) => r.enteredAt },
    { header: 'VIROU NOTA', value: (r) => r.completedAt },
    { header: 'MINUTOS COMO PRÉ-NOTA', value: (r) => r.minutes },
    ...NOTE_COLUMNS,
  ], filterPreNotes(model, selection).done)
);
