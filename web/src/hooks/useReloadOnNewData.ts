import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { reportKeys, type ReportName } from '../services/reportsService';
import { useDataSources } from './useDataSources';

/** Tela ao vivo (Compras, Pré-nota): versão nova do dado no servidor -> baixa a tela de novo. */
export function useReloadOnNewData(report: ReportName) {
  const queryClient = useQueryClient();
  const { data: sources } = useDataSources({ fast: true });
  const version = sources?.live.version;
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (version === undefined) return;
    // a primeira versão vista é a que a tela acabou de carregar: não precisa baixar de novo
    if (seen.current !== undefined && seen.current !== version) {
      void queryClient.invalidateQueries({ queryKey: reportKeys.all(report) });
    }
    seen.current = version;
  }, [version, queryClient, report]);
}
