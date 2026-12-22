import { describe, expect, it } from 'vitest';
import { COVER_PATH, NAV_TABS, PAGE_BY_PATH, tabOf, tabTarget } from './pages';

const tab = (key: string) => {
  const found = NAV_TABS.find((t) => t.key === key);
  if (!found) throw new Error(key);
  return found;
};

describe('navegação em uma linha', () => {
  it('a Capa é a primeira aba', () => {
    expect(NAV_TABS[0]?.paths).toEqual([COVER_PATH]);
  });

  it('toda tela de aba existe no mapa de telas, e nenhuma está em duas abas', () => {
    const paths = NAV_TABS.flatMap((t) => t.paths);
    expect(paths.every((p) => PAGE_BY_PATH.has(p))).toBe(true);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('acha a aba da tela aberta', () => {
    expect(tabOf('/produtos/romaneio')?.key).toBe('romaneio');
    expect(tabOf('/controle/equipamentos-campo/dia-a-dia')?.key).toBe('campo');
    expect(tabOf('/administracao')).toBeUndefined();
  });

  it('a aba leva à tela irmã da aberta (Produtos continua Produtos)', () => {
    expect(tabTarget(tab('alocacao'), '/produtos/romaneio')).toBe('/produtos/alocacao');
    expect(tabTarget(tab('alocacao'), '/patrimonios/em-carga')).toBe('/patrimonios/alocacao');
  });

  it('sem irmã, leva à primeira tela da aba', () => {
    expect(tabTarget(tab('romaneio'), '/compras/lancamento-e-saldos')).toBe('/patrimonios/romaneio');
    expect(tabTarget(tab('gerencial'), '/capa')).toBe('/gerencial/objetos-criados');
    expect(tabTarget(tab('campo'), '/produtos/alerta-estoque')).toBe('/controle/equipamentos-campo');
  });
});
