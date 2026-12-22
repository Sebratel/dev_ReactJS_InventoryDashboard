import { useState } from 'react';
import { Banner, ErrorBanner, Loading } from '../../components/ui/States';
import { useAiConfig, useAiConfigMutations } from '../../hooks/useSettings';
import { labelInstant } from '../../utils/format';

/**
 * PROVEDOR DE IA — mesmo desenho da Manutenção FTTX: Anthropic, OpenAI (e
 * compatíveis pela base URL) ou Gemini; chave cifrada no servidor, nunca
 * devolvida ao navegador (só os 4 últimos caracteres).
 *
 * Grava DIRETO, sem rascunho: é credencial, e credencial pendurada num
 * rascunho descartável vira chave digitada duas vezes.
 */
export function AiProviderTab() {
  const config = useAiConfig(true);
  const { save, remove, models } = useAiConfigMutations();
  const [provider, setProvider] = useState<string | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [baseUrl, setBaseUrl] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (config.isPending) return <Loading text="Carregando a configuração de IA…" />;
  if (config.error) return <ErrorBanner error={config.error} />;
  const data = config.data;
  if (!data) return null;

  const providerNow = provider ?? data.provider ?? 'anthropic';
  const suggested = data.providers.find((p) => p.id === providerNow)?.suggestedModel ?? '';
  const modelNow = model ?? (providerNow === data.provider ? data.model ?? '' : '');
  const baseUrlNow = baseUrl ?? (providerNow === data.provider ? data.baseUrl ?? '' : '');
  const switching = data.provider !== null && providerNow !== data.provider;
  const blocked = data.storageMissing || data.secretMissing;
  const list = models.data?.models ?? null;
  const actionError = save.error ?? remove.error ?? models.error;

  const body = () => ({ provider: providerNow, key: key.trim() || undefined, baseUrl: baseUrlNow.trim() || null });

  return (
    <div className="cfg-bloco cfg-ia">
      <p className="cfg-nota">
        Com um provedor cadastrado, a tela <b>Insights e previsões</b> ganha o botão <b>Leitura da IA</b>: um especialista virtual lê
        os números da tela e responde perguntas sobre eles.
      </p>
      <Banner>
        <b>O que sai da empresa:</b> o resumo que o servidor monta da tela de Insights — códigos e nomes de produtos, bases, saldos,
        valores e previsões. Nenhum nome de técnico ou de cliente. A chave fica cifrada no servidor e nunca volta para o navegador.
      </Banner>
      {data.storageMissing && <Banner tone="error">O diretório de dados não está gravável: sem ele não há onde guardar a chave (volume em /app/data).</Banner>}
      {data.secretMissing && <Banner tone="error">Sem segredo de cifra: defina APP_SECRET na stack ou deixe o diretório de dados gravável.</Banner>}
      {data.unreadableKey && <Banner tone="error">Há uma chave gravada que não abre com o segredo atual (APP_SECRET mudou ou o volume se perdeu). Cadastre a chave de novo.</Banner>}
      {!data.secretFromEnv && !data.secretMissing && (
        <p className="cfg-nota">O segredo da cifra foi gerado no volume, ao lado da chave. Para separá-los, defina <code>APP_SECRET</code> na stack (a chave precisará ser cadastrada de novo).</p>
      )}

      {data.configured && (
        <p className="cfg-em-uso">
          Em uso: <b>{data.providers.find((p) => p.id === data.provider)?.label ?? data.provider}</b> · {data.model} · chave {data.maskedKey}
          {data.updatedBy && <> — por {data.updatedBy}{data.updatedAt && ` em ${labelInstant(data.updatedAt)}`}</>}
        </p>
      )}

      <div className="cfg-form-ia">
        <label>
          <span>Provedor</span>
          <select
            value={providerNow}
            disabled={blocked}
            onChange={(e) => {
              setProvider(e.target.value);
              setModel(null);
              setBaseUrl(null);
              models.reset();
            }}
          >
            {data.providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <label>
          <span>Chave da API</span>
          <input
            type="password"
            value={key}
            disabled={blocked}
            onChange={(e) => setKey(e.target.value)}
            placeholder={data.configured && !switching ? `mantida (${data.maskedKey})` : 'cole a chave'}
            autoComplete="off"
          />
          <small>{data.configured && !switching ? 'Em branco mantém a chave gravada.' : 'Fica cifrada no servidor.'}</small>
        </label>
        <label>
          <span>Base URL</span>
          <input value={baseUrlNow} disabled={blocked} onChange={(e) => setBaseUrl(e.target.value)} placeholder="padrão do provedor" />
          <small>Opcional: Azure, Groq, OpenRouter e afins (dialeto da OpenAI).</small>
        </label>
        <label>
          <span>Modelo</span>
          <span className="cfg-linha">
            {list?.length ? (
              <select value={modelNow} onChange={(e) => setModel(e.target.value)}>
                <option value="">selecione…</option>
                {list.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            ) : (
              <input value={modelNow} disabled={blocked} onChange={(e) => setModel(e.target.value)} placeholder={suggested} />
            )}
            <button
              type="button"
              className="btn"
              disabled={blocked || models.isPending}
              onClick={() => {
                setMessage(null);
                models.mutate(body(), { onSuccess: (r) => setMessage(r.models.length ? `${r.models.length} modelos encontrados: a chave funciona.` : 'A chave funciona, mas o provedor não listou modelos.') });
              }}
              title="Consulta o provedor com a chave e lista os modelos que ela enxerga — é também o teste da chave"
            >
              {models.isPending ? 'Testando…' : 'Testar e listar'}
            </button>
          </span>
          <small>Sugestão: {suggested} (a lista do provedor é a que vale).</small>
        </label>
      </div>

      {message && <p className="cfg-ok">{message}</p>}
      {actionError && <p className="texto-erro">{actionError.message}</p>}

      <div className="cfg-acoes">
        <button
          type="button"
          className="btn primario"
          disabled={blocked || save.isPending}
          onClick={() => {
            setMessage(null);
            save.mutate({ ...body(), model: modelNow.trim() || suggested }, {
              onSuccess: () => {
                setKey('');
                setMessage('Provedor salvo.');
              },
            });
          }}
        >
          {save.isPending ? 'Salvando…' : 'Salvar provedor'}
        </button>
        {data.configured && (
          <button
            type="button"
            className="btn perigo"
            disabled={remove.isPending}
            onClick={() => remove.mutate(undefined, { onSuccess: () => setMessage('Provedor removido: o botão Leitura da IA some da tela de Insights.') })}
          >
            Remover
          </button>
        )}
      </div>
    </div>
  );
}
