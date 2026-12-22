import { FilterBar, type FilterField } from '../../components/filters/FilterBar';
import { ToggleGroup } from '../../components/filters/ToggleGroup';
import { StockAlertSection } from '../../components/stock/StockAlertSection';
import { STOCK_STATUS_OPTIONS } from '../../components/stock/stockStatus';
import { DataTable, type Column } from '../../components/tables/DataTable';
import { ExportButton } from '../../components/ui/ExportButton';
import { Kpi } from '../../components/ui/Kpi';
import { ErrorBanner, Loading } from '../../components/ui/States';
import { Visual } from '../../components/ui/Visual';
import { useReport } from '../../hooks/useReport';
import { useUrlFilters } from '../../hooks/useUrlFilters';
import type { PackingNote, PendingRow } from '../../services/types';
import { int, labelDate, labelDateTime } from '../../utils/format';

const STOCK_FIELDS: FilterField[] = [
  { type: 'list', key: 'productCode', label: 'Código' },
  { type: 'list', key: 'description', label: 'Item' },
  { type: 'list', key: 'category', label: 'Categoria' },
  { type: 'list', key: 'base', label: 'Base' },
];

const PENDING_COLUMNS: Column<PendingRow>[] = [
  { key: 'invoiceNumber', title: 'NOTA FISCAL', value: (r) => r.invoiceNumber, align: 'center' },
  { key: 'entryDate', title: 'DATA ENTRADA', value: (r) => r.entryDate, render: (r) => labelDate(r.entryDate), align: 'center' },
  { key: 'productCode', title: 'CÓDIGO', value: (r) => r.productCode, align: 'center' },
  { key: 'description', title: 'ITEM', value: (r) => r.description, wrap: true },
  { key: 'base', title: 'BASE OPERACIONAL', value: (r) => r.base },
  { key: 'totalUnits', title: 'TOTAL COMPRADO', value: (r) => r.totalUnits },
  { key: 'pendingUnits', title: 'PENDENTE/ À PATRIMONIAR', value: (r) => r.pendingUnits },
];

const HISTORY_COLUMNS: Column<PackingNote>[] = [
  { key: 'createdAt', title: 'DATA', value: (r) => r.createdAt, render: (r) => labelDateTime(r.createdAt), align: 'center' },
  { key: 'responsible', title: 'RESPONSÁVEL', value: (r) => r.responsible },
  { key: 'receivedBy', title: 'RECEBIDO POR', value: (r) => r.receivedBy, wrap: true },
  { key: 'description', title: 'DESCRIÇÃO', value: (r) => r.description, wrap: true },
  { key: 'patrimonyTag', title: 'PATRIMÔNIO', value: (r) => r.patrimonyTag, align: 'center' },
  { key: 'serialNumber', title: 'SERIAL', value: (r) => r.serialNumber, align: 'center' },
];

/**
 * "PATRIMÔNIOS - ALERTA DE ESTOQUE": o alerta de estoque (com os cartões de
 * disponível e pendente) e, embaixo, lado a lado, os objetos pendentes de
 * patrimoniar e o histórico de romaneios. O status real de cada patrimônio,
 * que no Power BI vinha nesta mesma página com filtros próprios, é a aba
 * "Status dos patrimônios".
 */
export default function PatrimonyStockAlertsPage() {
  const filters = useUrlFilters();
  const { data, error, isPending } = useReport('patrimony-stock-alerts', filters.query);

  return (
    <main className="page">
      <FilterBar fields={STOCK_FIELDS} filters={filters} options={data?.options} extraKeys={[{ key: 'status', label: 'Status' }]}>
        <ToggleGroup label="Status do estoque" options={STOCK_STATUS_OPTIONS} value={filters.getList('status')} onChange={(v) => filters.setList('status', v)} />
      </FilterBar>
      {error && <ErrorBanner error={error} />}
      {isPending && !data && <Loading text="Carregando patrimônios…" />}
      {data && (
        <>
          <StockAlertSection
            report="patrimony-stock-alerts"
            data={data}
            filters={filters}
            title="Alerta de estoque · patrimônios"
            extraKpis={(
              <>
                <Kpi value={int(data.kpis.availableUnits)} label="Disponíveis" description="saldo dos itens filtrados acima" />
                <Kpi value={int(data.kpis.pendingUnits)} label="Pendente / à patrimoniar" description="todas as notas com saldo a patrimoniar" />
                <Kpi value={int(data.kpis.availablePlusPending)} label="Disponível + pendente" />
              </>
            )}
          />

          <div className="grid linha-50-50">
            <Visual
              title="Objetos pendentes · visão detalhada"
              subtitle="Itens comprados que ainda não viraram patrimônio (todas as bases)"
              className="v-tabela"
              flush
              actions={<ExportButton report="patrimony-stock-alerts" table="pending" query={{}} />}
            >
              <DataTable
                columns={PENDING_COLUMNS}
                rows={data.pending}
                rowKey={(r, i) => `${r.invoiceNumber}|${r.productCode}|${i}`}
                footer={{
                  invoiceNumber: `Total (${data.pending.length})`,
                  totalUnits: int(data.pending.reduce((s, r) => s + r.totalUnits, 0)),
                  pendingUnits: int(data.pending.reduce((s, r) => s + r.pendingUnits, 0)),
                }}
              />
            </Visual>
            <Visual
              title="Histórico de romaneios"
              subtitle={`Romaneios de patrimônio do almoxarifado para técnicos · ${int(data.packingHistory.total)} registros${data.packingHistory.truncated ? ' (os 1.000 mais recentes na tela)' : ''}`}
              className="v-tabela"
              flush
              actions={<ExportButton report="patrimony-stock-alerts" table="packing-history" query={{}} />}
            >
              <DataTable columns={HISTORY_COLUMNS} rows={data.packingHistory.rows} total={data.packingHistory.total} rowKey={(r, i) => `${r.createdAt}|${r.patrimonyTag}|${i}`} />
            </Visual>
          </div>
        </>
      )}
    </main>
  );
}
