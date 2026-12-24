import { ComparisonColumns } from '../../components/charts/ComparisonColumns';
import { FilterBar, type FilterField } from '../../components/filters/FilterBar';
import { DataTable, type Column } from '../../components/tables/DataTable';
import { DocumentLink } from '../../components/tables/DocumentLink';
import { ExportButton } from '../../components/ui/ExportButton';
import { Kpi } from '../../components/ui/Kpi';
import { Empty, ErrorBanner, Loading } from '../../components/ui/States';
import { Visual } from '../../components/ui/Visual';
import { invoicePrintUrl } from '../../config';
import { useReloadOnNewData } from '../../hooks/useReloadOnNewData';
import { useReport } from '../../hooks/useReport';
import { useUrlFilters } from '../../hooks/useUrlFilters';
import type { DonePreNoteRow, PreNoteRow, SeriesDefinition } from '../../services/types';
import { brl, int, labelDate, labelDateTime, labelDuration, labelMonth, todayIso } from '../../utils/format';

const FIELDS: FilterField[] = [
  { type: 'list', key: 'supplier', label: 'Fornecedor' },
  { type: 'list', key: 'orderNumber', label: 'Pedido de compra' },
  { type: 'list', key: 'documentNumber', label: 'Dcto' },
];

/** O que as duas tabelas têm em comum; por último, o atalho para a nota no ERP. */
const NOTE_COLUMNS: Column<PreNoteRow>[] = [
  { key: 'supplier', title: 'FORNECEDOR', value: (r) => r.supplier, wrap: true },
  { key: 'orderNumber', title: 'PEDIDO DE COMPRA', value: (r) => r.orderNumber, render: (r) => r.orderNumber, align: 'center' },
  { key: 'totalAmount', title: 'TOTAL', value: (r) => r.totalAmount, render: (r) => brl(r.totalAmount), align: 'center' },
  { key: 'documentNumber', title: 'DCTO', value: (r) => r.documentNumber, align: 'center' },
  {
    key: 'print',
    title: 'NOTA',
    value: (r) => r.id,
    align: 'center',
    render: (r) => <DocumentLink href={invoicePrintUrl(r.id)} label={`Abrir a nota ${r.documentNumber ?? r.id}`} />,
  },
];

/** Na ordem da tela "Lcto NF Compra - Produto" do Voalle. */
const PENDING_COLUMNS: Column<PreNoteRow>[] = [
  { key: 'issueDate', title: 'EMISSÃO', value: (r) => r.issueDate, render: (r) => labelDate(r.issueDate), align: 'center' },
  { key: 'entryDate', title: 'ENTRADA', value: (r) => r.entryDate, render: (r) => labelDate(r.entryDate), align: 'center' },
  ...NOTE_COLUMNS,
];

const DONE_COLUMNS: Column<DonePreNoteRow>[] = [
  { key: 'enteredAt', title: 'ENTROU COMO PRÉ-NOTA', value: (r) => r.enteredAt, render: (r) => labelDateTime(r.enteredAt), align: 'center' },
  { key: 'completedAt', title: 'VIROU NOTA', value: (r) => r.completedAt, render: (r) => labelDateTime(r.completedAt), align: 'center' },
  { key: 'minutes', title: 'TEMPO', value: (r) => r.minutes, render: (r) => labelDuration(r.minutes), align: 'center' },
  ...(NOTE_COLUMNS as Column<DonePreNoteRow>[]),
];

const SERIES: SeriesDefinition[] = [{ key: 'notes', label: 'Pré-notas' }];

/** Pré-nota: quantas entraram por mês, as que já passaram e as ainda pendentes no Voalle. O servidor relê a cada minuto. */
export default function PreNotesPage() {
  const filters = useUrlFilters();
  const { data, error, isPending } = useReport('pre-notes', filters.query);
  useReloadOnNewData('pre-notes');
  const currentMonth = todayIso().slice(0, 7);
  const hasPartial = data?.months.some((m) => m.key === currentMonth) ?? false;

  return (
    <main className="page">
      <FilterBar fields={FIELDS} filters={filters} options={data?.options} />
      {error && <ErrorBanner error={error} />}
      {isPending && !data && <Loading text="Carregando as pré-notas…" />}
      {data && (
        <>
          <div className="kpi-faixa">
            <Kpi value={int(data.kpis.notes)} label="Pré-notas" description="pendentes no Voalle, com pedido de compra" />
            <Kpi value={brl(data.kpis.totalAmount)} label="Valor total" description="soma do total das notas" />
          </div>
          <Visual
            title="Pré-notas por mês"
            subtitle={`as que entraram desde 06/11/2026, inclusive as que já viraram nota; sem as excluídas${hasPartial ? ` · * ${labelMonth(currentMonth)} vai só até hoje` : ''}`}
            className="v-ger-historico"
          >
            {data.months.length
              ? (
                <ComparisonColumns
                  data={data.months}
                  series={SERIES}
                  labelOf={(m) => labelMonth(m.key)}
                  showChange
                  isPartial={(key) => key === currentMonth}
                />
              )
              : <Empty />}
          </Visual>
          <Visual
            title="Pré-notas que já passaram"
            subtitle="já viraram nota no Voalle · entrada mais recente primeiro"
            className="v-tabela"
            flush
            actions={<ExportButton report="pre-notes" table="done" query={filters.query} />}
          >
            <DataTable
              columns={DONE_COLUMNS}
              rows={data.done.rows}
              total={data.done.total}
              rowKey={(r) => String(r.id)}
              footer={{ enteredAt: 'Total', totalAmount: brl(data.done.totalAmount) }}
            />
          </Visual>
          <Visual
            title="Pré-notas pendentes"
            subtitle="notas de compra lançadas e ainda pendentes · entrada mais recente primeiro"
            className="v-tabela"
            flush
            actions={<ExportButton report="pre-notes" table="detail" query={filters.query} />}
          >
            <DataTable
              columns={PENDING_COLUMNS}
              rows={data.notes.rows}
              total={data.notes.total}
              rowKey={(r) => String(r.id)}
              footer={{ issueDate: 'Total', totalAmount: brl(data.kpis.totalAmount) }}
            />
          </Visual>
        </>
      )}
    </main>
  );
}
