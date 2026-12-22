import { describe, expect, it } from 'vitest';
import { panelPrefixOf } from './panelPath';

describe('panelPrefixOf', () => {
  it('fora do HUBBI a tela mora na raiz', () => {
    expect(panelPrefixOf('/')).toBe('');
    expect(panelPrefixOf('/produtos/alerta-estoque')).toBe('');
    expect(panelPrefixOf('/painelx/materiais/')).toBe('');
  });

  it('dentro do HUBBI devolve /painel/<slug>, em qualquer rota', () => {
    expect(panelPrefixOf('/painel/materiais/')).toBe('/painel/materiais');
    expect(panelPrefixOf('/painel/materiais')).toBe('/painel/materiais');
    expect(panelPrefixOf('/painel/materiais/produtos/alerta-estoque')).toBe('/painel/materiais');
  });

  it('slug fora do formato do HUBBI não vira prefixo', () => {
    expect(panelPrefixOf('/painel/Materiais/')).toBe('');
    expect(panelPrefixOf('/painel/-x/')).toBe('');
  });
});
