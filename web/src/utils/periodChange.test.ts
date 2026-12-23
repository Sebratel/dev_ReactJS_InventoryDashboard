import { describe, expect, it } from 'vitest';
import { signedPctShort } from './format';
import { CHANGE_HEIGHT, VALUE_HEIGHT, VALUE_OFFSET, changeCenter, numberWidth, periodChanges } from './periodChange';

describe('variação entre as colunas', () => {
  it('compara cada período com o anterior; o primeiro não tem variação', () => {
    const [first, up, down, same] = periodChanges([100, 150, 75, 75]);
    expect(first).toBeNull();
    expect(up).toBeCloseTo(0.5);
    expect(down).toBeCloseTo(-0.5);
    expect(same).toBe(0);
  });

  it('sem valor no período anterior não há variação; cair a zero é −100%', () => {
    expect(periodChanges([0, 10, 0])).toEqual([null, null, -1]);
    expect(periodChanges([])).toEqual([]);
  });

  it('rótulo curto: uma casa até 100%, nenhuma daí para cima', () => {
    expect(signedPctShort(0.1234)).toBe('+12,3%');
    expect(signedPctShort(-0.04)).toBe('−4,0%');
    expect(signedPctShort(0)).toBe('0,0%');
    expect(signedPctShort(2.347)).toBe('+235%');
    expect(signedPctShort(12.5)).toBe('+1.250%');
    // arredonda para 100 antes de escolher as casas: nada de "+100,0%" ao lado de "+100%"
    expect(signedPctShort(0.9996)).toBe('+100%');
    expect(signedPctShort(null)).toBe('—');
  });

  it('fica no meio da altura da coluna mais baixa', () => {
    // base em 400: colunas de 300 e de 100 px
    expect(changeCenter(100, 300, 400)).toBe(350);
    expect(changeCenter(300, 100, 400)).toBe(350);
  });

  it('nunca cobre o valor das duas colunas nem passa da base, por menor que sejam', () => {
    const base = 400;
    for (let a = 0; a <= 390; a += 1) {
      for (const b of [0, 1, 5, 12, 16, 17, 18, 30, 45, 60, 200, 390]) {
        const center = changeCenter(base - a, base - b, base);
        expect(center + CHANGE_HEIGHT / 2).toBeLessThanOrEqual(base);
        for (const height of [a, b]) {
          const value = base - height - VALUE_OFFSET;
          expect(Math.abs(center - value)).toBeGreaterThanOrEqual((CHANGE_HEIGHT + VALUE_HEIGHT) / 2);
        }
      }
    }
  });

  it('número mais longo ocupa mais espaço', () => {
    expect(numberWidth('100.000', 10)).toBeGreaterThan(numberWidth('1.000', 10));
  });
});
