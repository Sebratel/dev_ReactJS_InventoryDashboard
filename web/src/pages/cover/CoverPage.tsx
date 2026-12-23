import { Link } from 'react-router-dom';
import { PANEL_NAME } from '../../components/layout/TopBar';
import { Banner } from '../../components/ui/States';
import { useSession } from '../../context/SessionContext';
import { useDataSources } from '../../hooks/useDataSources';
import type { DataSourcesState } from '../../services/types';
import { cadenceLabel } from '../../utils/dataState';
import { int, labelInstant, timeAgo } from '../../utils/format';
import { publicAsset } from '../../utils/panelPath';

const SUBTITLE = 'Estoque, compras, romaneios, alocações e laboratório — direto do Voalle';

/** Cada item é uma decisão que o painel apoia. */
const OBJECTIVES = [
  'Antecipar: o que vai faltar e quando, quanto comprar, o que transferir entre bases e quanto o almoxarifado vai movimentar nos próximos dias, meses e no ano que vem;',
  'Repor a tempo: o que está no mínimo ou em alerta em cada base, e o que já tem pedido de compra a caminho;',
  'Saber onde está cada patrimônio: status real no Voalle, responsável e equipe;',
  'Acompanhar o que o almoxarifado envia em romaneio e o consumo médio de cada item;',
  'Rastrear o que foi alocado em protocolo e o que está em carga com cada pessoa;',
  'Acompanhar os equipamentos enviados a campo e o que entra e sai do laboratório.',
];

/** O nome EXATO que aparece nos cartões das telas + a definição em uma linha. */
const INDICATORS: [string, string][] = [
  ['Acabam antes da reposição', 'item × base cuja cobertura (saldo ÷ saída prevista por dia) é menor que o prazo de entrega.'],
  ['Ponto de pedido', 'saída prevista no prazo de entrega + estoque de segurança para 95% de nível de serviço.'],
  ['Acerto da previsão', '1 − erro médio dos últimos 6 meses, cada mês previsto só com a história anterior a ele.'],
  ['Itens no mínimo', 'item × base com saldo igual ou abaixo do mínimo do cadastro de controle de estoque.'],
  ['Itens em alerta', 'saldo acima do mínimo e até o nível de alerta do cadastro.'],
  ['Disponíveis', 'saldo dos patrimônios com os filtros da tela, contado uma vez por item e base (o pedido de compra não repete o saldo).'],
  ['Pendente / à patrimoniar', 'unidades compradas em nota que ainda não viraram patrimônio, em todas as bases.'],
  ['Consumo médio', 'total enviado em romaneio ÷ meses com movimento no período filtrado.'],
  ['Média 3 meses', 'média dos três meses fechados anteriores a hoje; não muda com o filtro de período.'],
  ['Valor total (Em carga)', 'patrimônios: valor de compra, uma vez por patrimônio; produtos: quantidade × preço unitário.'],
  ['No laboratório', 'patrimônios que entraram no laboratório e ainda não têm saída registrada.'],
];

/** Os três números do selo: tamanho do que o painel acompanha e frescor do dado. */
function sealOf(state: DataSourcesState | undefined): [string, string][] {
  const rowsOf = (key: string) => state?.sources.find((s) => s.key === key)?.rows ?? null;
  const patrimonies = rowsOf('patrimonyStatuses');
  const controlled = rowsOf('stockControl');
  return [
    [patrimonies === null ? '—' : int(patrimonies), 'patrimônios no Voalle'],
    [controlled === null ? '—' : int(controlled), 'itens com mínimo e alerta'],
    [state?.dataAsOf ? timeAgo(state.dataAsOf) : '—', 'última leitura'],
  ];
}

/**
 * CAPA — padrão dos dashboards Sebratel (igual à do COM · Gestão Comercial):
 * faixa vinho com o nome e o selo de três números; os blocos Objetivo,
 * Atualização dos dados e Indicadores; rodapé de contato. As telas ficam nas
 * abas do topo.
 */
export default function CoverPage() {
  const { user } = useSession();
  const { data: state } = useDataSources();
  const canEdit = user?.role === 'ADMIN' || user?.role === 'EDITOR';
  // a fonte só vem para quem tem o Gerencial
  const hasPreNotes = state?.sources.some((s) => s.key === 'preNotes') ?? false;
  const sources = [...(state?.sources ?? [])].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));

  return (
    <main className="page sem-filtros">
      <section className="capa-topo">
        <img src={publicAsset('logo-circular-sebratel.png')} alt="" />
        <div className="txt">
          <h2>{PANEL_NAME}</h2>
          <p>{SUBTITLE}</p>
        </div>
        <div className="selo">
          {sealOf(state).map(([value, label]) => (
            <div key={label}>
              <b>{value}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>

      {state && state.modelVersion > 0 && !state.stockControlAvailable && (
        <Banner>
          O <b>cadastro de controle de estoque</b> está vazio ou não pôde ser lido. As telas de alerta ficam sem mínimo,
          alerta, categoria e lead time até ele voltar (<Link to="/configuracoes/controle-estoque">Controle de estoque</Link>).
        </Banner>
      )}

      <div className="capa">
        <article className="bloco">
          <h3>Objetivo</h3>
          <div className="conteudo">
            <ul>{OBJECTIVES.map((o) => <li key={o}>{o}</li>)}</ul>
            {canEdit && (
              <p>
                Mínimo, alerta e situação de cada produto por base se alteram em{' '}
                <Link to="/configuracoes/controle-estoque">Controle de estoque</Link>.
              </p>
            )}
          </div>
        </article>

        <article className="bloco">
          <h3>Atualização dos dados</h3>
          <div className="conteudo">
            <p>
              O dado sai do Voalle (réplica de leitura) e do cadastro de controle de estoque deste painel. As fontes são
              relidas de hora em hora; os pedidos e saldos de Compras{hasPreNotes ? ' e as pré-notas' : ''}, a cada minuto.
            </p>
            <table className="capa-fontes">
              <tbody>
                {sources.map((s) => (
                  <tr key={s.key}>
                    <td>{s.label}</td>
                    <td title={s.updatedAt ? `Lido em ${labelInstant(s.updatedAt)}` : undefined}>
                      {s.failed
                        ? <span className="texto-erro">falhou{s.updatedAt ? ` · dado de ${timeAgo(s.updatedAt)}` : ''}</span>
                        : s.updatedAt ? `${timeAgo(s.updatedAt)}${s.intervalMs ? ` · ${cadenceLabel(s.intervalMs)}` : ''}` : 'carregando…'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="bloco">
          <h3>Indicadores</h3>
          <div className="conteudo">
            <ul>{INDICATORS.map(([name, definition]) => <li key={name}><b>{name}:</b> {definition}</li>)}</ul>
          </div>
        </article>
      </div>

      <div className="rodape">
        <span>Dúvidas: intel@sebratel.com.br</span>
        <span>{state?.dataAsOf ? `dados lidos em ${labelInstant(state.dataAsOf)}` : ''}</span>
        <span>Inteligência de Dados · Sebratel</span>
      </div>
    </main>
  );
}
