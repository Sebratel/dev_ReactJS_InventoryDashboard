import { lazy, Suspense } from 'react';
import type { ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { TopBar } from './components/layout/TopBar';
import { Loading } from './components/ui/States';
import { useSession } from './context/SessionContext';
import { FIELD_EQUIPMENT_PATHS, INSIGHTS_PATHS } from './components/layout/pages';
import LoginPage from './pages/login/LoginPage';

// cada tela num pedaço próprio do bundle: quem abre a capa não baixa o Recharts das outras
const CoverPage = lazy(() => import('./pages/cover/CoverPage'));
const ProductStockAlertsPage = lazy(() => import('./pages/product-stock-alerts/ProductStockAlertsPage'));
const PatrimonyStockAlertsPage = lazy(() => import('./pages/patrimony-stock-alerts/PatrimonyStockAlertsPage'));
const PatrimonyStatusPage = lazy(() => import('./pages/patrimony-status/PatrimonyStatusPage'));
const PatrimonyPackingListsPage = lazy(() => import('./pages/patrimony-packing-lists/PatrimonyPackingListsPage'));
const PatrimonyAllocationsPage = lazy(() => import('./pages/patrimony-allocations/PatrimonyAllocationsPage'));
const ProductPackingListsPage = lazy(() => import('./pages/product-packing-lists/ProductPackingListsPage'));
const ProductAllocationsPage = lazy(() => import('./pages/product-allocations/ProductAllocationsPage'));
const FieldEquipmentPage = lazy(() => import('./pages/field-equipment/FieldEquipmentPage'));
const ChargedPatrimoniesPage = lazy(() => import('./pages/charged-patrimonies/ChargedPatrimoniesPage'));
const ChargedProductsPage = lazy(() => import('./pages/charged-products/ChargedProductsPage'));
const LabMovementsPage = lazy(() => import('./pages/lab-movements/LabMovementsPage'));
const PurchaseOrdersPage = lazy(() => import('./pages/purchase-orders/PurchaseOrdersPage'));
const StockControlsPage = lazy(() => import('./pages/stock-controls/StockControlsPage'));
const AdminPage = lazy(() => import('./pages/admin/AdminPage'));
const InsightsPage = lazy(() => import('./pages/insights/InsightsPage'));
const CreatedObjectsPage = lazy(() => import('./pages/management/CreatedObjectsPage'));
const FlatConsumptionPage = lazy(() => import('./pages/management/FlatConsumptionPage'));
const PreNotesPage = lazy(() => import('./pages/management/PreNotesPage'));
const ZteMovementsPage = lazy(() => import('./pages/management/ZteMovementsPage'));
const ZteUsedPage = lazy(() => import('./pages/management/ZteUsedPage'));
const ObsoleteEquipmentPage = lazy(() => import('./pages/management/ObsoleteEquipmentPage'));
const WarehouseProductivityPage = lazy(() => import('./pages/management/WarehouseProductivityPage'));

export default function App() {
  const { user, loading, canSee } = useSession();
  // tela que a pessoa não vê (Acesso por tela, Gerencial): a rota leva à capa — e o servidor recusa os dados
  const guarded = (path: string, element: ReactElement) => (canSee(path) ? element : <Navigate to="/capa" replace />);

  if (loading) return <div style={{ height: '100vh' }}><Loading text="Carregando sessão…" /></div>;
  if (!user) return <LoginPage />;

  return (
    <>
      <TopBar />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/capa" element={<CoverPage />} />
          <Route path={INSIGHTS_PATHS.overview} element={guarded(INSIGHTS_PATHS.overview, <InsightsPage view="overview" />)} />
          <Route path={INSIGHTS_PATHS.replenishment} element={guarded(INSIGHTS_PATHS.replenishment, <InsightsPage view="replenishment" />)} />
          <Route path={INSIGHTS_PATHS.stagnant} element={guarded(INSIGHTS_PATHS.stagnant, <InsightsPage view="stagnant" />)} />
          <Route path={INSIGHTS_PATHS.field} element={guarded(INSIGHTS_PATHS.field, <InsightsPage view="field" />)} />
          <Route path="/produtos/alerta-estoque" element={guarded('/produtos/alerta-estoque', <ProductStockAlertsPage />)} />
          <Route path="/patrimonios/alerta-estoque" element={guarded('/patrimonios/alerta-estoque', <PatrimonyStockAlertsPage />)} />
          <Route path="/patrimonios/status" element={guarded('/patrimonios/status', <PatrimonyStatusPage />)} />
          <Route path="/patrimonios/romaneio" element={guarded('/patrimonios/romaneio', <PatrimonyPackingListsPage />)} />
          <Route path="/patrimonios/alocacao" element={guarded('/patrimonios/alocacao', <PatrimonyAllocationsPage />)} />
          <Route path="/produtos/romaneio" element={guarded('/produtos/romaneio', <ProductPackingListsPage />)} />
          <Route path="/produtos/alocacao" element={guarded('/produtos/alocacao', <ProductAllocationsPage />)} />
          <Route path="/patrimonios/em-carga" element={guarded('/patrimonios/em-carga', <ChargedPatrimoniesPage />)} />
          <Route path="/produtos/em-carga" element={guarded('/produtos/em-carga', <ChargedProductsPage />)} />
          <Route path="/compras/lancamento-e-saldos" element={guarded('/compras/lancamento-e-saldos', <PurchaseOrdersPage />)} />
          <Route path={FIELD_EQUIPMENT_PATHS.summary} element={guarded(FIELD_EQUIPMENT_PATHS.summary, <FieldEquipmentPage view="summary" />)} />
          <Route path={FIELD_EQUIPMENT_PATHS.daily} element={guarded(FIELD_EQUIPMENT_PATHS.daily, <FieldEquipmentPage view="daily" />)} />
          <Route path={FIELD_EQUIPMENT_PATHS.packings} element={guarded(FIELD_EQUIPMENT_PATHS.packings, <FieldEquipmentPage view="packings" />)} />
          <Route path="/laboratorio/entrada-saida" element={guarded('/laboratorio/entrada-saida', <LabMovementsPage />)} />
          <Route path="/configuracoes/controle-estoque" element={guarded('/configuracoes/controle-estoque', <StockControlsPage />)} />
          <Route path="/administracao" element={<AdminPage />} />
          {/* seção Gerencial: sem acesso, a rota leva à capa — e o servidor recusa as consultas */}
          <Route path="/gerencial/objetos-criados" element={guarded('/gerencial/objetos-criados', <CreatedObjectsPage />)} />
          <Route path="/gerencial/consumo-flat" element={guarded('/gerencial/consumo-flat', <FlatConsumptionPage />)} />
          <Route path="/gerencial/pre-nota" element={guarded('/gerencial/pre-nota', <PreNotesPage />)} />
          <Route path="/gerencial/movimentacoes-zte" element={guarded('/gerencial/movimentacoes-zte', <ZteMovementsPage />)} />
          <Route path="/gerencial/zte-usados" element={guarded('/gerencial/zte-usados', <ZteUsedPage />)} />
          <Route path="/gerencial/equipamentos-obsoletos" element={guarded('/gerencial/equipamentos-obsoletos', <ObsoleteEquipmentPage />)} />
          <Route path="/gerencial/produtividade-almox" element={guarded('/gerencial/produtividade-almox', <WarehouseProductivityPage />)} />
          <Route path="*" element={<Navigate to="/capa" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}
