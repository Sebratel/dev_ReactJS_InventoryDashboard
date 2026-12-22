import { useEffect, useMemo, useState } from 'react';
import { Banner, ErrorBanner, Loading } from '../../components/ui/States';
import { Icon } from '../../components/ui/Icon';
import { useSaveScreenAccess, useScreenAccess } from '../../hooks/useSettings';
import type { ScreenAccessState, ScreenCatalogItem } from '../../services/types';
import { labelInstant } from '../../utils/format';

type Draft = Record<string, { mode: 'all' | 'list'; emails: string[] }>;

const toDraft = (state: ScreenAccessState): Draft => Object.fromEntries(state.screens.map((s) => [s.id, { mode: s.mode, emails: [...s.emails] }]));

const sameRule = (a: Draft[string] | undefined, b: Draft[string] | undefined) => (
  (a?.mode ?? 'all') === (b?.mode ?? 'all') && (a?.mode === 'all' || [...(a?.emails ?? [])].sort().join('|') === [...(b?.emails ?? [])].sort().join('|'))
);

/** Rótulo curto da coluna: o que vem depois do "·" (Patrimônios, Produtos & Cabos…) ou o nome inteiro. */
const shortLabel = (s: ScreenCatalogItem) => {
  const tail = s.label.includes('·') ? s.label.split('·').pop()!.trim() : s.label;
  return tail.replace('Produtos & Cabos', 'Produtos').replace('lançamento e saldos', 'Compras').replace('controle de estoque', 'Controle');
};

/**
 * ACESSO POR TELA — matriz pessoa × tela, com rascunho e Salvar (padrão da
 * casca): reorganizar o acesso de várias pessoas não passa por estados
 * intermediários reais, e dá para desistir no meio.
 *
 * A primeira linha, "Todos", é o modo da tela. Marcada, as caixas da coluna
 * aparecem marcadas e TRAVADAS — é o que acontece de fato (todo mundo vê).
 * Administradores não aparecem: veem tudo pelo papel.
 */
export function ScreenAccessTab() {
  const query = useScreenAccess(true);
  const save = useSaveScreenAccess();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (query.data && draft === null) setDraft(toDraft(query.data));
  }, [query.data, draft]);

  const original = useMemo(() => (query.data ? toDraft(query.data) : null), [query.data]);
  const pending = useMemo(() => {
    if (!draft || !original) return [] as string[];
    return Object.keys(draft).filter((id) => !sameRule(draft[id], original[id]));
  }, [draft, original]);

  if (query.isPending) return <Loading text="Carregando o acesso por tela…" />;
  if (query.error) return <ErrorBanner error={query.error} />;
  if (!query.data || !draft) return null;
  const { catalog, people, screens } = query.data;

  const groups: { group: string; items: ScreenCatalogItem[] }[] = [];
  for (const s of catalog) {
    const last = groups[groups.length - 1];
    if (last && last.group === s.group) last.items.push(s);
    else groups.push({ group: s.group, items: [s] });
  }

  const setMode = (id: string, all: boolean) => {
    setSaved(false);
    setDraft((d) => (d ? { ...d, [id]: { mode: all ? 'all' : 'list', emails: d[id]?.emails ?? [] } } : d));
  };
  const toggle = (id: string, email: string) => {
    setSaved(false);
    setDraft((d) => {
      if (!d) return d;
      const rule = d[id] ?? { mode: 'list' as const, emails: [] };
      const emails = rule.emails.includes(email) ? rule.emails.filter((e) => e !== email) : [...rule.emails, email];
      return { ...d, [id]: { mode: 'list', emails } };
    });
  };
  const submit = async () => {
    await save.mutateAsync(Object.entries(draft).map(([id, r]) => ({ id, mode: r.mode, emails: r.mode === 'list' ? r.emails : [] })));
    setDraft(null);
    setSaved(true);
  };
  const lastChange = screens.filter((s) => s.updatedAt).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0];

  return (
    <div className="cfg-bloco">
      <p className="cfg-nota">
        Cada tela é <b>Todos</b> (qualquer pessoa que entra no painel) ou <b>Lista</b> (só quem está marcado). Tela que nunca foi
        mexida é de todos. <b>Administradores veem tudo</b> e não aparecem aqui. As telas do Gerencial exigem também o Gerencial
        liberado na aba Usuários. Quem perde o acesso deixa de ver a aba e o servidor recusa os dados da tela.
        {lastChange && <> Última alteração: {lastChange.updatedBy} em {labelInstant(lastChange.updatedAt)}.</>}
      </p>

      <div className={`cfg-barra${pending.length ? ' pendente' : ''}`}>
        <span>{pending.length ? `${pending.length} tela(s) com alteração não salva` : saved ? 'Alterações salvas.' : 'Nenhuma alteração pendente.'}</span>
        {save.error && <span className="texto-erro">{save.error.message}</span>}
        <button type="button" className="btn" disabled={!pending.length || save.isPending} onClick={() => original && setDraft({ ...original })}>Descartar</button>
        <button type="button" className="btn primario" disabled={!pending.length || save.isPending} onClick={() => void submit()}>
          {save.isPending ? 'Salvando…' : 'Salvar'}
        </button>
      </div>

      {!people.length && <Banner>Ninguém além dos administradores entrou no painel ainda: a matriz ganha linhas quando as pessoas entram.</Banner>}

      <div className="matriz-acesso-caixa">
        <table className="matriz-acesso">
          <colgroup>
            <col className="col-nome" />
            {catalog.map((s) => <col key={s.id} />)}
          </colgroup>
          <thead>
            <tr>
              <th className="col-nome" rowSpan={2}>PESSOA</th>
              {groups.map((g) => <th key={g.group} colSpan={g.items.length} className="grupo">{g.group}</th>)}
            </tr>
            <tr>
              {catalog.map((s) => <th key={s.id} title={s.label} className={pending.includes(s.id) ? 'pendente' : undefined}>{shortLabel(s)}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr className="linha-todos">
              <th className="col-nome" scope="row">Todos que entram no painel</th>
              {catalog.map((s) => (
                <td key={s.id} className={pending.includes(s.id) ? 'pendente' : undefined}>
                  <input
                    type="checkbox"
                    checked={draft[s.id]?.mode !== 'list'}
                    onChange={(e) => setMode(s.id, e.target.checked)}
                    aria-label={`${s.label}: todos veem`}
                    title={draft[s.id]?.mode !== 'list' ? 'Todos veem esta tela. Desmarque para escolher quem vê.' : 'Só quem está marcado vê esta tela.'}
                  />
                </td>
              ))}
            </tr>
            {people.map((p) => (
              <tr key={p.email}>
                <th className="col-nome" scope="row" title={p.email}>
                  {p.name}<small>{p.email}</small>
                </th>
                {catalog.map((s) => {
                  const rule = draft[s.id];
                  const all = rule?.mode !== 'list';
                  const blockedByManagement = s.management && !p.managementAccess;
                  const checked = all || (rule?.emails.includes(p.email) ?? false);
                  return (
                    <td key={s.id}>
                      <input
                        type="checkbox"
                        checked={checked && !blockedByManagement}
                        disabled={all || blockedByManagement}
                        onChange={() => toggle(s.id, p.email)}
                        aria-label={`${p.name} vê ${s.label}`}
                        title={blockedByManagement
                          ? 'Sem o Gerencial liberado (aba Usuários e permissões)'
                          : all ? 'Todos veem esta tela — desmarque "Todos" na primeira linha para escolher' : undefined}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="cfg-nota"><Icon name="cadeado" size={12} /> Configurações (esta tela) é sempre só de administradores.</p>
    </div>
  );
}
