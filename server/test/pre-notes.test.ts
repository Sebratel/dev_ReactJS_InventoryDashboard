import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildPreNotes } from '../src/model/builders/purchasing.builder.js';
import { buildPreNotesReport, preNotesCsv } from '../src/modules/management/pre-notes.service.js';
import type { FilterSelection } from '../src/modules/reports/report-filter.js';

/** Gerencial · Pré-nota: a fila de notas de compra pendentes no Voalle. */
const preNotes = buildPreNotes([
  { id: 2, document_number: 500, issue_date: '2026-12-14', entry_date: '2026-12-23', supplier: 'FORNECEDOR B ', total_amount: 200.1, purchase_order_id: 11 },
  { id: 3, document_number: 700, issue_date: '2026-12-01', entry_date: '2026-12-02', supplier: null, total_amount: null, purchase_order_id: 12 },
  { id: 1, document_number: 600, issue_date: '2026-12-22', entry_date: '2026-12-23', supplier: 'FORNECEDOR A', total_amount: '100.4', purchase_order_id: 10 },
]);
const NONE: FilterSelection = { lists: {}, searches: {} };

describe('Gerencial · pré-nota', () => {
  it('entrada mais recente primeiro (no mesmo dia, a emissão), com a contagem e a soma', () => {
    const r = buildPreNotesReport({ preNotes }, NONE);
    assert.deepEqual(r.notes.rows.map((n) => n.documentNumber), ['600', '500', '700']);
    assert.equal(r.kpis.notes, 3);
    assert.equal(r.kpis.totalAmount.toFixed(2), '300.50', 'nota sem total não quebra a soma');
    assert.equal(r.notes.rows[1]?.supplier, 'FORNECEDOR B');
  });

  it('o filtro recorta a tabela, os cartões e o CSV', () => {
    const selection: FilterSelection = { lists: { orderNumber: ['11'] }, searches: {} };
    const r = buildPreNotesReport({ preNotes }, selection);
    assert.deepEqual([r.kpis.notes, r.kpis.totalAmount], [1, 200.1]);
    assert.deepEqual(r.options.orderNumber, ['10', '11', '12'], 'o filtro não some com as próprias opções');
    const lines = preNotesCsv({ preNotes }, selection).trim().split('\r\n');
    assert.equal(lines[0]?.replace('\ufeff', ''), 'EMISSÃO;ENTRADA;FORNECEDOR;PEDIDO DE COMPRA;TOTAL;DCTO');
    assert.deepEqual(lines.slice(1), ['2026-12-14;2026-12-23;FORNECEDOR B;11;200,1;500']);
  });

  it('sem pré-nota pendente, tela vazia', () => {
    const r = buildPreNotesReport({ preNotes: [] }, NONE);
    assert.deepEqual([r.kpis.notes, r.kpis.totalAmount, r.notes.total], [0, 0, 0]);
  });
});
