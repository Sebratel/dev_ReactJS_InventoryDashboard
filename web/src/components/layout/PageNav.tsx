import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import { ProductivityStaffEditor } from '../management/ProductivityStaffEditor';
import { Icon } from '../ui/Icon';
import {
  NAV_TABS, PAGE_BY_PATH, PRODUCTIVITY_PATH, SETTINGS_PATH, showsStockSettings, tabOf, tabTarget,
} from './pages';

/**
 * Abas do topo, no padrão dos dashboards Sebratel: UMA linha, Capa primeiro,
 * um assunto por aba. À direita, com ícone, o botão da tela aberta (Controle de
 * estoque nos alertas, Ajustar colaboradores na produtividade); as Configurações ficam no TopBar. A troca entre as telas de um assunto é o `ScreenSwitch`, na barra de
 * filtros.
 */
export function PageNav() {
  const { pathname } = useLocation();
  const { canSee, canEditStaff } = useSession();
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
      <span className="nav-acoes">
        {pathname === PRODUCTIVITY_PATH && canEditStaff && <StaffButton />}
        {showsStockSettings(pathname, canSee) && (
          <NavLink to={SETTINGS_PATH} title="Controle de estoque" aria-label="Controle de estoque" className={({ isActive }) => `com-icone${isActive ? ' active' : ''}`}>
            <Icon name="ajustes" size={14} /> <span className="nome-acao">{PAGE_BY_PATH.get(SETTINGS_PATH)?.label}</span>
          </NavLink>
        )}
      </span>
    </nav>
  );
}

/** Abre o diálogo de quem aparece na Produtividade almox (só nessa tela). */
function StaffButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="com-icone" onClick={() => setOpen(true)} title="Ajustar colaboradores: incluir ou tirar quem aparece na produtividade almox" aria-label="Ajustar colaboradores">
        <Icon name="equipe" size={14} /> <span className="nome-acao"><span className="extra">Ajustar </span>colaboradores</span>
      </button>
      {open && <ProductivityStaffEditor onClose={() => setOpen(false)} />}
    </>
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
