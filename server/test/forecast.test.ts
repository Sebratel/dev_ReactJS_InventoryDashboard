import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addMonths, backtest, classifyDemand, crostonSba, dampedHolt, forecastMonthly, forecastWeekly, replenishment, seasonalIndex,
  simpleExponential, weekdayProfile, weeklyRate,
} from '../src/modules/insights/forecast.js';

const near = (actual: number, expected: number, tolerance: number) => assert.ok(
  Math.abs(actual - expected) <= tolerance, `${actual} deveria estar a ${tolerance} de ${expected}`,
);

describe('classificação da demanda (Syntetos-Boylan)', () => {
  it('sai toda semana com tamanho parecido = regular', () => {
    assert.equal(classifyDemand([10, 11, 9, 10, 12, 10, 9, 11]).pattern, 'REGULAR');
  });
  it('sai toda semana com tamanho muito variável = irregular', () => {
    assert.equal(classifyDemand([1, 40, 2, 35, 1, 50, 3, 30]).pattern, 'IRREGULAR');
  });
  it('sai de vez em quando, sempre do mesmo tamanho = intermitente', () => {
    assert.equal(classifyDemand([0, 0, 5, 0, 0, 5, 0, 0, 5, 0]).pattern, 'INTERMITENTE');
  });
  it('sai de vez em quando e com tamanhos diferentes = esporádico', () => {
    assert.equal(classifyDemand([0, 0, 1, 0, 0, 40, 0, 0, 2, 0]).pattern, 'ESPORADICO');
  });
  it('sem nenhuma saída = sem giro, e a taxa prevista é zero', () => {
    assert.equal(classifyDemand([0, 0, 0]).pattern, 'SEM_GIRO');
    assert.equal(weeklyRate([0, 0, 0], 'SEM_GIRO'), 0);
  });
});

describe('taxa prevista', () => {
  it('suavização exponencial acompanha uma série constante', () => {
    near(simpleExponential([7, 7, 7, 7, 7, 7]), 7, 1e-9);
  });
  it('Croston/SBA: 10 a cada 5 semanas ≈ 2 por semana, com o desconto do SBA', () => {
    const series = Array.from({ length: 30 }, (_, i) => (i % 5 === 4 ? 10 : 0));
    // (1 − 0,05) × 10/5 = 1,9
    near(crostonSba(series), 1.9, 0.01);
  });
  it('média simples erraria o item intermitente; o SBA fica perto da taxa real', () => {
    const series = Array.from({ length: 26 }, (_, i) => (i % 4 === 0 ? 8 : 0));
    near(weeklyRate(series, 'INTERMITENTE'), 2, 0.25);
  });
});

describe('ponto de pedido e compra sugerida', () => {
  const base = { onOrder: 0, weeklySigma: 7, leadTimeDays: 28, serviceZ: 1.65, reviewDays: 30 };
  it('cobertura = saldo ÷ saída diária', () => {
    const plan = replenishment({ ...base, units: 100, dailyRate: 5 });
    assert.equal(plan.coverageDays, 20);
  });
  it('estoque de segurança = z · σ · √(LT/7) e ponto de pedido = d · LT + ES', () => {
    const plan = replenishment({ ...base, units: 100, dailyRate: 5 });
    near(plan.safetyStock, 1.65 * 7 * 2, 1e-9);
    near(plan.reorderPoint, 5 * 28 + 1.65 * 7 * 2, 1e-9);
  });
  it('abaixo do ponto de pedido sugere comprar até cobrir o ciclo; acima, nada', () => {
    const low = replenishment({ ...base, units: 100, dailyRate: 5 });
    // alvo = 163,1 + 150 = 313,1 → 214
    assert.equal(low.suggestedOrder, 214);
    assert.equal(replenishment({ ...base, units: 400, dailyRate: 5 }).suggestedOrder, 0);
  });
  it('o que já está em pedido conta para a posição', () => {
    assert.equal(replenishment({ ...base, units: 100, onOrder: 300, dailyRate: 5 }).suggestedOrder, 0);
  });
  it('sem saída prevista, cobertura indefinida e nada a comprar', () => {
    const plan = replenishment({ ...base, units: 10, dailyRate: 0, weeklySigma: 0 });
    assert.equal(plan.coverageDays, null);
    assert.equal(plan.suggestedOrder, 0);
  });
});

const monthly = (start: string, values: number[]) => values.map((value, i) => ({ month: addMonths(start, i), value }));

describe('série mensal', () => {
  it('addMonths vira o ano', () => {
    assert.equal(addMonths('2026-11', 3), '2027-02');
    assert.equal(addMonths('2026-01', -1), '2025-12');
  });
  it('Holt amortecido segue uma tendência sem explodir', () => {
    const f = dampedHolt([100, 110, 120, 130, 140, 150], 3);
    assert.ok(f[0]! > 150 && f[0]! < 165);
    assert.ok(f[2]! - f[1]! < f[1]! - f[0]! + 1e-9, 'o passo diminui (tendência amortecida)');
  });
  it('sem 24 meses não há sazonalidade', () => {
    assert.equal(seasonalIndex(monthly('2026-01', Array(18).fill(10))), null);
  });
  it('dezembro fraco nos dois anos vira índice abaixo de 1, encolhido para perto de 1', () => {
    const year = [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 50];
    const idx = seasonalIndex(monthly('2025-01', [...year, ...year]));
    assert.ok(idx);
    assert.ok(idx[11]! < 1 && idx[11]! > 0.5, `dezembro ${idx[11]}`);
  });
  it('previsão de série estável acerta e a faixa contém o ponto', () => {
    const history = monthly('2025-01', Array.from({ length: 24 }, (_, i) => 1000 + (i % 3) * 10));
    const r = forecastMonthly(history, 12);
    assert.equal(r.forecast.length, 12);
    assert.equal(r.forecast[0]!.month, '2027-01');
    for (const p of r.forecast) assert.ok(p.low <= p.value && p.value <= p.high);
    assert.ok((r.accuracy.wape ?? 1) < 0.05, `erro ${r.accuracy.wape}`);
  });
  it('backtest compara com "repetir o mês anterior"', () => {
    const history = monthly('2025-01', [10, 20, 10, 20, 10, 20, 10, 20, 10, 20, 10, 20]);
    const r = backtest(history, 6);
    assert.equal(r.months, 6);
    assert.ok(r.naiveWape !== null && r.wape !== null);
  });
  it('história curta não inventa previsão', () => {
    assert.deepEqual(forecastMonthly(monthly('2026-10', [5, 6]), 3).forecast, []);
  });
});

describe('série semanal e dias', () => {
  it('previsão semanal com faixa e erro do backtest', () => {
    const weeks = Array.from({ length: 20 }, (_, i) => 100 + (i % 2) * 4);
    const r = forecastWeekly(weeks, 4);
    assert.equal(r.values.length, 4);
    near(r.values[0]!.value, 102, 5);
    assert.ok(r.wape !== null && r.wape < 0.1);
  });
  it('perfil do dia da semana soma 1 e zera o domingo sem saída', () => {
    const daily = [
      { day: '2026-12-07', value: 10 }, // segunda
      { day: '2026-12-08', value: 10 },
      { day: '2026-12-12', value: 5 }, // sábado
    ];
    const p = weekdayProfile(daily);
    near(p.reduce((s, v) => s + v, 0), 1, 1e-9);
    assert.equal(p[0], 0);
    near(p[1]!, 0.4, 1e-9);
  });
});
