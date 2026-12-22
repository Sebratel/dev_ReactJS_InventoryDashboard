import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { addDays } from '../src/common/helpers/date.helper.js';
import { buildInsightsReport, isConsumer, resetInsightsIndex } from '../src/modules/insights/insights.service.js';
import type { DataModel, ProductPacking, PurchasingModel, StockBalance } from '../src/model/model.types.js';

/**
 * Insights e previsões sobre um almoxarifado montado à mão, com as situações
 * que a tela precisa reconhecer: item que acaba antes da reposição, sobra em
 * outra base (transferência), item zerado, estoque parado e transferência para
 * conta interna (que não é demanda).
 */
const TODAY = '2026-12-22';
const SLE = 'BASE OPERACIONAL - SÃO LEOPOLDO';
const CAN = 'BASE OPERACIONAL - CANOAS';

function balance(code: string, description: string, base: string, units: number, extra: Partial<StockBalance> = {}): StockBalance {
  return {
    productCode: code, productNumber: Number(code), description, itemType: 'PRODUCT', baseName: base, baseAcronym: null, isControlled: true,
    active: 'Sim', deleted: 'Não', category: null, units, voalleMinimum: 0, alertLevel: null, minimumLevel: null, status: 'ACIMA',
    excess: 0, deficit: 0, transferQty: 0, leadTimeDays: 20, buyer: null, externalProcess: null, requestedBy: null, expectedDate: null,
    purchaseUnits: null, purchaseStatus: null, ...extra,
  };
}

let movement = 0;
function daily(code: string, product: string, base: string, unitsPerDay: number, days: number, receiver = 'TECNICO DE CAMPO'): ProductPacking[] {
  return Array.from({ length: days }, (_, i) => ({
    movementId: (movement += 1), documentNumber: null, units: unitsPerDay, productCode: code, product, baseName: base,
    date: addDays(TODAY, -(i + 1)), receiver, supplier: 'GERMANO DE PAULA', isCable: false,
  }));
}

const model = {
  version: 1,
  builtAt: '',
  stockBalances: [
    balance('100', 'CONECTOR SC/APC', SLE, 10),
    balance('100', 'CONECTOR SC/APC', CAN, 2000),
    balance('200', 'CAIXA HERMETICA', SLE, 50),
    balance('300', 'ALCA PREFORMADA', SLE, 0),
    balance('400', 'PARAFUSO', CAN, 100),
  ],
  productPackings: [
    ...daily('100', 'CONECTOR SC/APC', SLE, 5, 400),
    ...daily('100', 'CONECTOR SC/APC', CAN, 1, 400),
    ...daily('300', 'ALCA PREFORMADA', SLE, 3, 120),
    // romaneio para o almoxarifado de outra base: transferência, não consumo
    ...daily('400', 'PARAFUSO', CAN, 10, 120, 'A.ALMOXARIFADO / CANOAS'),
  ],
  patrimonyPackings: [],
  chargedProducts: [],
  chargedPatrimonies: [],
  newFieldEquipment: [],
  usedFieldEquipment: [],
  labEvents: [],
  labBacklog: [],
  categoryByProduct: new Map(),
} as unknown as DataModel;

const purchasing = {
  version: 1,
  builtAt: '',
  itemBalances: [],
  purchaseOrders: [
    { productCode: '100', unitAmount: 2, deleted: 'Não' },
    { productCode: '200', unitAmount: 100, deleted: 'Não' },
    { productCode: '300', unitAmount: 10, deleted: 'Não' },
  ],
} as unknown as PurchasingModel;

const report = (() => {
  resetInsightsIndex();
  return buildInsightsReport(model, purchasing, { lists: {}, searches: {} }, TODAY);
})();
const item = (code: string, base: string) => [...report.risks, ...report.stagnant, ...report.topDemand].find((i) => i.productCode === code && i.base === base);

describe('insights e previsões', () => {
  it('romaneio para conta interna não é demanda', () => {
    assert.equal(isConsumer('A.ALMOXARIFADO / CANOAS'), false);
    assert.equal(isConsumer('ESTOQUE - SUCATA'), false);
    assert.equal(isConsumer('GERMANO DE PAULA'), false);
    assert.equal(isConsumer('JOAO DA SILVA'), true);
  });

  it('item que acaba antes do prazo de entrega aparece como risco, com a data da ruptura', () => {
    const c = item('100', SLE);
    assert.ok(c);
    assert.equal(c.risk, 'ROMPE ANTES DA REPOSIÇÃO');
    assert.ok(Math.abs(c.dailyRate - 5) < 0.5, `saída/dia ${c.dailyRate}`);
    assert.equal(c.coverageDays !== null && c.coverageDays < 3, true);
    assert.equal(c.stockoutDate, '2026-12-24');
    assert.ok(c.suggestedOrder > 0);
  });

  it('item zerado com saída = ruptura, primeiro da lista', () => {
    assert.equal(report.risks[0]?.productCode, '300');
    assert.equal(report.risks[0]?.risk, 'RUPTURA');
    assert.equal(report.kpis.ruptureNow, 1);
  });

  it('sobra do mesmo item em outra base vira sugestão de transferência', () => {
    const t = report.transfers.find((x) => x.productCode === '100');
    assert.ok(t);
    assert.equal(t.from, CAN);
    assert.equal(t.to, SLE);
    assert.ok(t.units > 0);
  });

  it('estoque sem saída vira parado, com o valor pelo custo', () => {
    const s = report.stagnant.find((i) => i.productCode === '200');
    assert.ok(s);
    assert.equal(s.stockValue, 5000);
    assert.equal(report.kpis.stagnantValue >= 5000, true);
    // o parafuso só foi para outro almoxarifado: também está parado
    assert.ok(report.stagnant.some((i) => i.productCode === '400'));
  });

  it('curva ABC pelo valor consumido', () => {
    assert.equal(item('100', SLE)?.abc, 'A');
  });

  it('série mensal em R$ com previsão de 12 meses e o ano seguinte inteiro', () => {
    const value = report.monthly.find((s) => s.key === 'value');
    assert.ok(value);
    assert.equal(value.forecast.length, 12);
    // o primeiro ponto é o mês aberto: dá para comparar com o realizado até ontem
    assert.equal(value.forecast[0]?.month, '2026-12');
    assert.equal(value.currentMonth.month, '2026-12');
    assert.ok(value.currentMonth.toDate > 0);
    assert.equal(value.nextYear?.year, 2027);
    assert.ok((value.nextYear?.value ?? 0) > 0);
  });

  it('insights em texto começam pelo crítico', () => {
    assert.ok(report.insights.length > 0);
    assert.equal(report.insights[0]?.tone, 'critico');
  });

  it('filtro por base recorta itens e indicadores, e devolve as opções', () => {
    resetInsightsIndex();
    const only = buildInsightsReport(model, purchasing, { lists: { base: [CAN] }, searches: {} }, TODAY);
    assert.ok(only.risks.every((i) => i.base === CAN));
    assert.equal(only.kpis.ruptureNow, 0);
    assert.deepEqual(only.options.base, [CAN, SLE].sort((a, b) => a.localeCompare(b, 'pt-BR')));
  });
});
