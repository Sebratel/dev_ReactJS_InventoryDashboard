import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildPreNoteHistory, buildPreNotes } from '../src/model/builders/purchasing.builder.js';
import { buildPreNotesReport, donePreNotesCsv, monthlyPreNotes, preNotesCsv } from '../src/modules/management/pre-notes.service.js';
import type { FilterSelection } from '../src/modules/reports/report-filter.js';

/** Gerencial · Pré-nota: a fila de notas de compra pendentes no Voalle. */
const preNotes = buildPreNotes([
  { id: 2, document_number: 500, issue_date: '2026-12-14', entry_date: '2026-12-23', supplier: 'FORNECEDOR B ', total_amount: 200.1, purchase_order_id: 11 },
  { id: 3, document_number: 700, issue_date: '2026-12-01', entry_date: '2026-12-02', supplier: null, total_amount: null, purchase_order_id: 12 },
  { id: 1, document_number: 600, issue_date: '2026-12-22', entry_date: '2026-12-23', supplier: 'FORNECEDOR A', total_amount: '100.4', purchase_order_id: 10 },
]);
const preNoteHistory = buildPreNoteHistory([
  { id: 2, document_number: 500, issue_date: '2026-12-14', entry_date: '2026-12-23', supplier: 'FORNECEDOR B ', total_amount: 200.1, purchase_order_id: 11, status: 0, entered_at: '2026-12-23 09:00:00', completed_at: null },
  { id: 8, document_number: 800, issue_date: '2026-11-28', entry_date: '2026-11-30', supplier: 'FORNECEDOR A', total_amount: 50, purchase_order_id: 20, status: 1, entered_at: '2026-11-30 18:05:10.123456', completed_at: '2026-12-01 13:23:10.5' },
  { id: 9, document_number: 900, issue_date: '2026-12-01', entry_date: '2026-12-02', supplier: 'FORNECEDOR C', total_amount: '25.5', purchase_order_id: 21, status: 1, entered_at: '2026-12-02 10:00:00', completed_at: '2026-12-02 10:38:00' },
]);
const NONE: FilterSelection = { lists: {}, searches: {} };

describe('Gerencial · pré-nota', () => {
  it('entrada mais recente primeiro (no mesmo dia, a emissão), com a contagem e a soma', () => {
    const r = buildPreNotesReport({ preNotes, preNoteHistory }, NONE);
    assert.deepEqual(r.notes.rows.map((n) => n.documentNumber), ['600', '500', '700']);
    assert.equal(r.kpis.notes, 3);
    assert.equal(r.kpis.totalAmount.toFixed(2), '300.50', 'nota sem total não quebra a soma');
    assert.equal(r.notes.rows[1]?.supplier, 'FORNECEDOR B');
  });

  it('o filtro recorta a tabela, os cartões e o CSV', () => {
    const selection: FilterSelection = { lists: { orderNumber: ['11'] }, searches: {} };
    const r = buildPreNotesReport({ preNotes, preNoteHistory }, selection);
    assert.deepEqual([r.kpis.notes, r.kpis.totalAmount], [1, 200.1]);
    assert.deepEqual(r.months.map((m) => [m.key, m.total]), [['2026-12', 1]], 'o gráfico segue o filtro e conta a pendente');
    assert.equal(r.done.total, 0);
    assert.deepEqual(r.options.orderNumber, ['10', '11', '12', '20', '21'], 'o filtro não some com as próprias opções');
    const lines = preNotesCsv({ preNotes, preNoteHistory }, selection).trim().split('\r\n');
    assert.equal(lines[0]?.replace('\ufeff', ''), 'EMISSÃO;ENTRADA;FORNECEDOR;PEDIDO DE COMPRA;TOTAL;DCTO');
    assert.deepEqual(lines.slice(1), ['2026-12-14;2026-12-23;FORNECEDOR B;11;200,1;500']);
  });

  it('as que já passaram: sem a pendente, entrada mais recente primeiro, com o tempo e o CSV', () => {
    const { done } = buildPreNotesReport({ preNotes, preNoteHistory }, NONE);
    assert.deepEqual(done.rows.map((n) => [n.documentNumber, n.minutes]), [['900', 38], ['800', 1158]]);
    assert.equal(done.totalAmount, 75.5);
    const lines = donePreNotesCsv({ preNotes, preNoteHistory }, NONE).trim().split('\r\n');
    assert.equal(lines[2], '2026-11-30 18:05:10;2026-12-01 13:23:10;1158;2026-11-28;2026-11-30;FORNECEDOR A;20;50;800');
    assert.equal(lines.length, 3);
  });

  it('sem pré-nota pendente, a fila zera e o gráfico por mês continua', () => {
    const r = buildPreNotesReport({ preNotes: [], preNoteHistory }, NONE);
    assert.deepEqual([r.kpis.notes, r.kpis.totalAmount, r.notes.total], [0, 0, 0]);
    assert.deepEqual(r.months, [
      { key: '2026-11', label: 'nov/2026', total: 1, values: { notes: 1 } },
      { key: '2026-12', label: 'dez/2026', total: 2, values: { notes: 2 } },
    ]);
  });

  it('mês sem pré-nota no meio entra zerado, também na virada do ano', () => {
    const months = monthlyPreNotes(['2027-02-01 08:00:00', '2026-11-06 09:29:53', '2026-11-30 23:59:59'].map((enteredAt) => ({ enteredAt })));
    assert.deepEqual(months.map((m) => [m.key, m.total]), [['2026-11', 2], ['2026-12', 0], ['2027-01', 0], ['2027-02', 1]]);
    assert.deepEqual(monthlyPreNotes([]), []);
  });
});
