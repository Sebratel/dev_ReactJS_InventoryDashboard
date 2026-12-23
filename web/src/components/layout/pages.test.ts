import { describe, expect, it } from 'vitest';
import {
  ADMIN_PATH, COVER_PATH, INSIGHTS_PATHS, NAV_TABS, PAGE_BY_PATH, PRODUCTIVITY_PATH, SETTINGS_PATH, canSeePage, showsStockSettings, tabOf, tabTarget,
} from './pages';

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

describe('botão Controle de estoque', () => {
  const paths = [...PAGE_BY_PATH.keys()];

  it('só em Alerta de estoque e na própria tela', () => {
    expect(paths.filter((p) => showsStockSettings(p, () => true)).sort()).toEqual(
      [SETTINGS_PATH, '/patrimonios/alerta-estoque', '/produtos/alerta-estoque'].sort(),
    );
  });

  it('sem acesso ao cadastro, nunca; sem ver os alertas, em todas (senão não haveria caminho)', () => {
    expect(paths.some((p) => showsStockSettings(p, (x) => x !== SETTINGS_PATH))).toBe(false);
    expect(showsStockSettings(PRODUCTIVITY_PATH, (x) => !x.endsWith('/alerta-estoque'))).toBe(true);
  });
});

describe('acesso por tela', () => {
  const all = { screens: undefined, hasManagement: true };

  it('a aba Insights vem logo depois da Capa, com as 4 visões da tela insights', () => {
    expect(NAV_TABS[1]?.key).toBe('insights');
    expect(Object.values(INSIGHTS_PATHS).every((p) => PAGE_BY_PATH.get(p)?.screen === 'insights')).toBe(true);
  });

  it('servidor antigo (sem a lista de telas) libera tudo, menos o Gerencial sem acesso', () => {
    expect(canSeePage(INSIGHTS_PATHS.overview, all)).toBe(true);
    expect(canSeePage('/gerencial/consumo-flat', { screens: undefined, hasManagement: false })).toBe(false);
  });

  it('com a lista, só as telas dela; Capa e Configurações não dependem da lista', () => {
    const access = { screens: ['alerta-produtos'], hasManagement: false };
    expect(canSeePage(INSIGHTS_PATHS.replenishment, access)).toBe(false);
    expect(canSeePage(COVER_PATH, access)).toBe(true);
    expect(canSeePage(ADMIN_PATH, access)).toBe(true);
  });

  it('a aba leva à primeira tela visível; sem nenhuma, à Capa', () => {
    const insights = tab('insights');
    expect(tabTarget(insights, COVER_PATH, (p) => p !== INSIGHTS_PATHS.overview)).toBe(INSIGHTS_PATHS.replenishment);
    expect(tabTarget(insights, COVER_PATH, () => false)).toBe(COVER_PATH);
  });
});
