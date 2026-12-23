import { FilterBar, type FilterField } from '../../components/filters/FilterBar';
import { DataTable, type Column } from '../../components/tables/DataTable';
import { DocumentLink } from '../../components/tables/DocumentLink';
import { ExportButton } from '../../components/ui/ExportButton';
import { Kpi } from '../../components/ui/Kpi';
import { ErrorBanner, Loading } from '../../components/ui/States';
import { Visual } from '../../components/ui/Visual';
import { invoicePrintUrl } from '../../config';
import { useReloadOnNewData } from '../../hooks/useReloadOnNewData';
import { useReport } from '../../hooks/useReport';
import { useUrlFilters } from '../../hooks/useUrlFilters';
import type { PreNoteRow } from '../../services/types';
import { brl, int, labelDate } from '../../utils/format';

const FIELDS: FilterField[] = [
  { type: 'list', key: 'supplier', label: 'Fornecedor' },
  { type: 'list', key: 'orderNumber', label: 'Pedido de compra' },
  { type: 'list', key: 'documentNumber', label: 'Dcto' },
];

/** Na ordem da tela "Lcto NF Compra - Produto" do Voalle; por último, o atalho para a nota no ERP. */
const COLUMNS: Column<PreNoteRow>[] = [
  { key: 'issueDate', title: 'EMISSÃO', value: (r) => r.issueDate, render: (r) => labelDate(r.issueDate), align: 'center' },
  { key: 'entryDate', title: 'ENTRADA', value: (r) => r.entryDate, render: (r) => labelDate(r.entryDate), align: 'center' },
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

/** Pré-nota: notas de compra lançadas no Voalle e ainda pendentes. O servidor relê a cada minuto. */
export default function PreNotesPage() {
  const filters = useUrlFilters();
  const { data, error, isPending } = useReport('pre-notes', filters.query);
  useReloadOnNewData('pre-notes');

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
            title="Pré-notas"
            subtitle="notas de compra lançadas e ainda pendentes · entrada mais recente primeiro"
            className="v-tabela"
            flush
            actions={<ExportButton report="pre-notes" table="detail" query={filters.query} />}
          >
            <DataTable
              columns={COLUMNS}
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
