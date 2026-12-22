import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AUTO_REFRESH_MS } from '../config';
import { adminKeys } from '../services/adminService';
import {
  analyzeInsights, deleteAiConfig, fetchAiConfig, fetchAiStatus, fetchInsights, fetchScreenAccess, listAiModels, saveAiConfig,
  saveScreenAccess, settingsKeys,
} from '../services/settingsService';

export function useInsights(query: Record<string, string | string[]>) {
  return useQuery({
    queryKey: settingsKeys.insights(query),
    queryFn: ({ signal }) => fetchInsights(query, signal),
    placeholderData: keepPreviousData,
    refetchInterval: AUTO_REFRESH_MS,
  });
}

export function useScreenAccess(enabled: boolean) {
  return useQuery({ queryKey: settingsKeys.screenAccess, queryFn: ({ signal }) => fetchScreenAccess(signal), enabled, staleTime: 30_000 });
}

export function useSaveScreenAccess() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveScreenAccess,
    onSuccess: (state) => {
      queryClient.setQueryData(settingsKeys.screenAccess, state);
      return queryClient.invalidateQueries({ queryKey: adminKeys.audit });
    },
  });
}

export function useAiConfig(enabled: boolean) {
  return useQuery({ queryKey: settingsKeys.aiConfig, queryFn: ({ signal }) => fetchAiConfig(signal), enabled, staleTime: 60_000 });
}

export function useAiConfigMutations() {
  const queryClient = useQueryClient();
  const after = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: settingsKeys.aiStatus }),
    queryClient.invalidateQueries({ queryKey: adminKeys.audit }),
  ]);
  return {
    save: useMutation({
      mutationFn: saveAiConfig,
      onSuccess: (view) => {
        queryClient.setQueryData(settingsKeys.aiConfig, view);
        return after();
      },
    }),
    remove: useMutation({
      mutationFn: deleteAiConfig,
      onSuccess: (view) => {
        queryClient.setQueryData(settingsKeys.aiConfig, view);
        return after();
      },
    }),
    models: useMutation({ mutationFn: listAiModels }),
  };
}

export function useAiStatus() {
  return useQuery({ queryKey: settingsKeys.aiStatus, queryFn: ({ signal }) => fetchAiStatus(signal), staleTime: 60_000 });
}

export function useAnalyzeInsights() {
  return useMutation({ mutationFn: analyzeInsights });
}
