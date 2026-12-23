import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import { useTheme } from '../../context/ThemeContext';
import { useDataSources } from '../../hooks/useDataSources';
import { requestRefresh } from '../../services/dataSourcesService';
import { cadenceLabel, dataStateOf } from '../../utils/dataState';
import { publicAsset } from '../../utils/panelPath';
import { clockTime, labelInstant, timeAgo } from '../../utils/format';
import { Icon } from '../ui/Icon';
import { PageNav } from './PageNav';
import { ADMIN_PATH, COVER_PATH, PAGE_BY_PATH } from './pages';
import { UserMenu } from './UserMenu';

/**
 * Topo + navegação, iguais em todas as telas (casca dos dashboards Sebratel):
 * logo com SIGLA · NOME, título da tela ao centro, situação do dado, tema e
 * menu do usuário; embaixo, as abas (`PageNav`). Para voltar à capa, o logo
 * ou a aba Capa.
 *
 * O horário é o do dado da TELA aberta (as fontes dela): na de Compras, a
 * leitura de minuto em minuto; nas outras, a carga horária. O ponto diz o
 * estado: verde (em dia), dourado (mais velho que duas leituras), vermelho
 * (alguma fonte falhou), cinza (carregando a primeira vez).
 */
export const PANEL_NAME = 'LOG · ESTOQUE SEBRATEL';

export function TopBar() {
  const { pathname } = useLocation();
  const { isAdmin, canEditStaff } = useSession();
  const { theme, toggleTheme } = useTheme();
  const current = PAGE_BY_PATH.get(pathname);
  const live = current?.live === true;
  const { data: sources } = useDataSources({ fast: live });
  const queryClient = useQueryClient();
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);

  // a idade mostrada é a do DADO (leitura mais antiga das fontes da tela), não a da remontagem do modelo
  const { dataAsOf, failed, intervalMs } = dataStateOf(current?.sources, sources);
  const age = dataAsOf ? Date.now() - new Date(dataAsOf).getTime() : Infinity;
  const stale = sources && intervalMs ? age > intervalMs * 2 : false;
  const dotClass = !dataAsOf ? 'loading' : failed ? 'error' : stale ? 'stale' : '';
  const dotTitle = !dataAsOf ? 'Carregando as fontes pela primeira vez'
    : failed ? 'Alguma fonte falhou na última carga — o dado mostrado é o da última leitura boa (veja a capa)'
      : `Atualização automática ${cadenceLabel(intervalMs)}`;
  // a carga horária não mexe no dado da tela ao vivo
  const reloading = !live && sources?.refresh.running;
  const whenText = reloading ? 'atualizando…'
    : !dataAsOf ? 'carregando…'
      : live ? `lido às ${clockTime(dataAsOf)} · ${cadenceLabel(intervalMs)}` : `dados lidos ${timeAgo(dataAsOf)}`;
  const title = current?.title ?? 'Estoque Sebratel';

  const refreshNow = async () => {
    setRefreshMessage(null);
    try {
      await requestRefresh();
      setRefreshMessage('Atualização iniciada — leva alguns minutos.');
      await queryClient.invalidateQueries({ queryKey: ['data-sources'] });
    } catch (err) {
      setRefreshMessage(err instanceof Error ? err.message : 'Não foi possível atualizar.');
    }
  };

  const logo = (
    <Link to={COVER_PATH} className="logo" title="Voltar para a capa">
      <img src={publicAsset('logo-sebratel.svg')} alt="Sebratel" />
      <span>{PANEL_NAME}</span>
    </Link>
  );

  const actions = (
    <div className="topo-acoes">
      <div className="updated">
        <span className={`live-dot ${dotClass}`} title={dotTitle} />
        <span className="quando" title={dataAsOf ? `Atualizado em ${labelInstant(dataAsOf)}` : undefined}>{whenText}</span>
        {isAdmin && (
          <button
            type="button"
            className="icon-btn"
            onClick={refreshNow}
            disabled={sources?.refresh.running}
            title={refreshMessage ?? 'Atualizar as fontes agora (administradores)'}
          >
            <span className={sources?.refresh.running ? 'spin' : ''}><Icon name="atualizar" size={15} /></span>
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
          aria-label="Alternar tema"
        >
          <Icon name={theme === 'dark' ? 'sol' : 'lua'} size={15} />
        </button>
        {(isAdmin || canEditStaff) && (
          <NavLink to={ADMIN_PATH} title="Configurações" aria-label="Configurações" className={({ isActive }) => `icon-btn${isActive ? ' ativo' : ''}`}>
            <Icon name="engrenagem" size={15} />
          </NavLink>
        )}
      </div>
      <UserMenu />
    </div>
  );

  return (
    <>
      <header className="topbar">
        {logo}
        <h1>{title}</h1>
        {actions}
      </header>
      <PageNav />
    </>
  );
}
