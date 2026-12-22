import { StatusDonut } from '../../components/charts/StatusDonut';
import { FilterBar, type FilterField } from '../../components/filters/FilterBar';
import { patrimonyStatusClass, patrimonyStatusColor } from '../../components/stock/patrimonyStatus';
import { DataTable, type Column } from '../../components/tables/DataTable';
import { RankingTable } from '../../components/tables/RankingTable';
import { ExportButton } from '../../components/ui/ExportButton';
import { ErrorBanner, Loading } from '../../components/ui/States';
import { Visual } from '../../components/ui/Visual';
import { useReport } from '../../hooks/useReport';
import { useUrlFilters } from '../../hooks/useUrlFilters';
import type { PatrimonyStatusDetail } from '../../services/types';
import { int } from '../../utils/format';

/** Os nomes dos campos são os mesmos das outras telas (Código, Item, Responsável…). */
const FIELDS: FilterField[] = [
  { type: 'search', key: 'patrimonyTag', label: 'Patrimônio' },
  { type: 'search', key: 'serialNumber', label: 'Serial' },
  { type: 'list', key: 'statusProductCode', label: 'Código' },
  { type: 'list', key: 'statusProduct', label: 'Item' },
  { type: 'list', key: 'statusResponsible', label: 'Responsável' },
  { type: 'list', key: 'statusTeam', label: 'Equipe' },
];

const EXTRA_KEYS = [{ key: 'generalStatus', label: 'Status geral' }, { key: 'currentStatus', label: 'Status' }];

const DETAIL_COLUMNS: Column<PatrimonyStatusDetail>[] = [
  { key: 'generalStatus', title: 'STATUS GERAL', value: (r) => r.generalStatus, align: 'center', cellClass: (r) => patrimonyStatusClass(r.generalStatus) },
  { key: 'currentStatus', title: 'STATUS', value: (r) => r.currentStatus, cellClass: (r) => patrimonyStatusClass(r.currentStatus) },
  { key: 'patrimonyTag', title: 'PATRIMÔNIO', value: (r) => r.patrimonyTag, align: 'center' },
  { key: 'serialNumber', title: 'SERIAL', value: (r) => r.serialNumber, align: 'center' },
  { key: 'base', title: 'BASE', value: (r) => r.base },
  { key: 'responsible', title: 'RESPONSÁVEL', value: (r) => r.responsible, wrap: true },
  { key: 'team', title: 'EQUIPE', value: (r) => r.team },
];

/**
 * STATUS DOS PATRIMÔNIOS — o "status real" de cada patrimônio no Voalle
 * (antes, a segunda metade do alerta de patrimônios, com uma segunda barra de
 * filtros). Duas faixas: o resumo (status geral, status específico, base e
 * tipo) e o detalhe por patrimônio ao lado de quem está com eles. Clicar num
 * resumo filtra a tela inteira.
 */
export default function PatrimonyStatusPage() {
  const filters = useUrlFilters();
  const { data, error, isPending } = useReport('patrimony-stock-alerts', filters.query);
  const statuses = data?.statuses;

  return (
    <main className="page">
      <FilterBar fields={FIELDS} filters={filters} options={statuses?.options} extraKeys={EXTRA_KEYS} />
      {error && <ErrorBanner error={error} />}
      {isPending && !data && <Loading text="Carregando o status dos patrimônios…" />}
      {statuses && (
        <>
          <div className="grid linha-status">
            <Visual title="Status geral" subtitle={`${int(statuses.total)} patrimônios`} className="v-grafico">
              <StatusDonut
                data={statuses.byGeneralStatus}
                colorOf={patrimonyStatusColor}
                onSelect={(k) => filters.toggle('generalStatus', k)}
                selected={filters.getList('generalStatus')}
              />
            </Visual>
            <Visual title="Status específico" subtitle="clique para filtrar" className="v-grafico" flush>
              <DataTable
                columns={[
                  { key: 'key', title: 'STATUS', value: (r) => r.key, cellClass: (r) => patrimonyStatusClass(r.key), wrap: true },
                  { key: 'value', title: 'QTD', value: (r) => r.value },
                ]}
                rows={statuses.byCurrentStatus}
                rowKey={(r) => r.key}
                onRowClick={(r) => filters.toggle('currentStatus', r.key)}
                isSelected={(r) => filters.getList('currentStatus').includes(r.key)}
              />
            </Visual>
            <Visual title="Por base" className="v-grafico" flush>
              <RankingTable label="BASE" data={statuses.byBase} />
            </Visual>
            <Visual title="Por item" subtitle="clique para filtrar" className="v-grafico" flush>
              <RankingTable
                label="ITEM"
                data={statuses.byProduct}
                onSelect={(k) => filters.toggle('statusProduct', k)}
                selected={filters.getList('statusProduct')}
              />
            </Visual>
          </div>

          <div className="grid linha-status-baixo">
            <Visual
              title="Status por patrimônio"
              subtitle={statuses.detail.truncated ? `${int(statuses.detail.rows.length)} de ${int(statuses.detail.total)} patrimônios na tela — o CSV leva todos` : undefined}
              className="v-tabela"
              flush
              actions={<ExportButton report="patrimony-stock-alerts" table="statuses" query={filters.query} />}
            >
              <DataTable columns={DETAIL_COLUMNS} rows={statuses.detail.rows} total={statuses.detail.total} rowKey={(r, i) => `${r.patrimonyTag}|${r.serialNumber}|${i}`} />
            </Visual>
            <Visual title="Com quem estão · equipe" subtitle="clique para filtrar" className="v-tabela" flush>
              <RankingTable
                label="EQUIPE"
                data={statuses.byTeam}
                onSelect={(k) => filters.toggle('statusTeam', k)}
                selected={filters.getList('statusTeam')}
              />
            </Visual>
            <Visual title="Com quem estão · responsável" subtitle="clique para filtrar" className="v-tabela" flush>
              <DataTable
                columns={[
                  { key: 'responsible', title: 'RESPONSÁVEL', value: (r) => r.responsible, wrap: true },
                  { key: 'total', title: 'QTD', value: (r) => r.total, databar: true },
                ]}
                rows={statuses.byResponsible}
                rowKey={(r) => `${r.responsible}|${r.team}`}
                onRowClick={(r) => filters.toggle('statusResponsible', r.responsible)}
                isSelected={(r) => filters.getList('statusResponsible').includes(r.responsible)}
              />
            </Visual>
          </div>
        </>
      )}
    </main>
  );
}
