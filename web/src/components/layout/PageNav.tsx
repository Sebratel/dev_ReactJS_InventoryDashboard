import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import { Icon } from '../ui/Icon';
import { ADMIN_PATH, NAV_TABS, PAGE_BY_PATH, SETTINGS_PATH, tabOf, tabTarget } from './pages';

/**
 * Abas do topo, no padrão dos dashboards Sebratel: UMA linha, Capa primeiro,
 * um assunto por aba; a configuração e a administração ficam à direita, com
 * ícone. A troca entre as telas de um assunto é o `ScreenSwitch`, na barra de
 * filtros.
 */
export function PageNav() {
  const { pathname } = useLocation();
  const { isAdmin, canSee } = useSession();
  // aba aparece se a pessoa vê ao menos uma tela dela (Gerencial e Acesso por tela)
  const tabs = NAV_TABS.filter((t) => t.paths.some(canSee));

  return (
    <nav className="pagenav" aria-label="Telas do painel">
      {tabs.map((tab) => {
        const active = tab.paths.includes(pathname);
        return (
          <Link key={tab.key} to={tabTarget(tab, pathname, canSee)} className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined}>
            {tab.label}
          </Link>
        );
      })}
      <span className="nav-espaco" aria-hidden="true" />
      {canSee(SETTINGS_PATH) && (
        <NavLink to={SETTINGS_PATH} className={({ isActive }) => `com-icone${isActive ? ' active' : ''}`}>
          <Icon name="ajustes" size={13} /> {PAGE_BY_PATH.get(SETTINGS_PATH)?.label}
        </NavLink>
      )}
      {isAdmin && (
        <NavLink to={ADMIN_PATH} title="Configurações" aria-label="Configurações" className={({ isActive }) => `com-icone${isActive ? ' active' : ''}`}>
          <Icon name="engrenagem" size={14} />
        </NavLink>
      )}
    </nav>
  );
}

/**
 * As telas do assunto aberto (Patrimônios | Produtos & Cabos; as visões de
 * Equipamentos para campo; as telas do Gerencial), no começo da barra de
 * filtros. Some quando a aba tem uma tela só.
 */
export function ScreenSwitch() {
  const { pathname, search } = useLocation();
  const { canSee } = useSession();
  const tab = tabOf(pathname);
  const paths = tab?.paths.filter(canSee) ?? [];
  if (!tab || paths.length < 2) return null;
  return (
    <nav className="alternador troca-tela" aria-label={`Telas de ${tab.label}`}>
      {paths.map((path) => (
        <Link
          key={path}
          to={{ pathname: path, search: tab.shareFilters ? search : '' }}
          className={path === pathname ? 'on' : undefined}
          aria-current={path === pathname ? 'page' : undefined}
        >
          {PAGE_BY_PATH.get(path)?.label ?? path}
        </Link>
      ))}
    </nav>
  );
}

/** Barra só com o seletor de telas, para as telas sem filtro (as do Gerencial). */
export function ScreenBar() {
  return (
    <div className="filtros">
      <ScreenSwitch />
    </div>
  );
}
