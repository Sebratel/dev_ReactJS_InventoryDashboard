import type { ReactNode } from 'react';
import { FilterBar, type FilterField } from '../filters/FilterBar';
import { ScreenBar } from '../layout/PageNav';
import { ErrorBanner, Loading } from '../ui/States';
import { useReport } from '../../hooks/useReport';
import { useUrlFilters } from '../../hooks/useUrlFilters';
import type { ComparisonKind } from '../../services/types';
import { int } from '../../utils/format';
import { ComparisonDashboard } from './ComparisonDashboard';

type ComparisonReportName = 'created-objects' | 'flat-consumption' | 'zte-movements' | 'zte-used' | 'obsolete-equipment';

interface ManagementComparisonPageProps {
  report: ComparisonReportName;
  loadingText: string;
  historyNote: string;
  intro?: ReactNode;
  notes?: Partial<Record<ComparisonKind, string>>;
  format?: (value: number) => string;
  /** filtros da tela; sem eles, só o seletor de telas */
  fields?: FilterField[];
}

const NO_FILTERS = {};

/** Uma tela Gerencial de comparação: os períodos são os do relatório, contados a partir de hoje. */
export function ManagementComparisonPage({ report, loadingText, historyNote, intro, notes, format = int, fields }: ManagementComparisonPageProps) {
  const filters = useUrlFilters();
  const { data, error, isPending } = useReport(report, fields ? filters.query : NO_FILTERS);
  return (
    <main className="page">
      {fields ? <FilterBar fields={fields} filters={filters} options={data?.options} /> : <ScreenBar />}
      {error && <ErrorBanner error={error} />}
      {isPending && !data && <Loading text={loadingText} />}
      {data && <ComparisonDashboard report={data} historyNote={historyNote} intro={intro} notes={notes} format={format} />}
    </main>
  );
}
