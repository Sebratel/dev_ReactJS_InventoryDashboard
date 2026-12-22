import { useEffect, useState, type ReactNode } from 'react';
import { useAnalyzeInsights } from '../../hooks/useSettings';
import { Dialog } from '../ui/Dialog';
import { Banner, Loading } from '../ui/States';

/**
 * Markdown mínimo da resposta (### título, - marcador, **negrito**) em
 * elementos React — nada de HTML vindo do provedor entra na página.
 */
function renderMarkdown(text: string): ReactNode[] {
  const inline = (line: string) => line.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (
    part.startsWith('**') && part.endsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : <span key={i}>{part}</span>
  ));
  const out: ReactNode[] = [];
  let list: ReactNode[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`ul${out.length}`}>{list}</ul>);
    list = [];
  };
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) {
      flush();
      return;
    }
    const bullet = /^[-*•]\s+(.*)$/.exec(line) ?? /^\d+[.)]\s+(.*)$/.exec(line);
    if (bullet) {
      list.push(<li key={i}>{inline(bullet[1] ?? '')}</li>);
      return;
    }
    flush();
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    out.push(heading ? <h4 key={i}>{inline(heading[1] ?? '')}</h4> : <p key={i}>{inline(line)}</p>);
  });
  flush();
  return out;
}

interface Props {
  filters: Record<string, string | string[]>;
  recorte: string;
  onClose: () => void;
}

/** "Leitura da IA": o servidor monta o resumo do que a tela mostra e manda ao provedor configurado. */
export function AiAnalysisDialog({ filters, recorte, onClose }: Props) {
  const analyze = useAnalyzeInsights();
  const [question, setQuestion] = useState('');
  const run = (q?: string) => analyze.mutate({ filters, recorte, question: q?.trim() || undefined });

  // abre já pedindo a leitura geral
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => run(), []);

  return (
    <Dialog
      title="Leitura da IA · insights e previsões"
      description="O servidor envia ao provedor os números calculados nesta tela (itens, bases, valores e previsões; nenhum nome de pessoa). Confira os números antes de decidir."
      onClose={onClose}
      busy={analyze.isPending}
    >
      <div className="ia-leitura">
        {analyze.isPending && <Loading text="A IA está lendo os números…" />}
        {analyze.error && <Banner tone="error">{analyze.error.message}</Banner>}
        {analyze.data && (
          <>
            <div className="ia-texto">{renderMarkdown(analyze.data.text)}</div>
            <p className="ia-rodape">{analyze.data.provider} · {analyze.data.model} · {(analyze.data.ms / 1000).toFixed(1)} s</p>
          </>
        )}
        <form
          className="ia-pergunta"
          onSubmit={(e) => {
            e.preventDefault();
            if (question.trim()) run(question);
          }}
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            placeholder="Pergunte sobre estes números (ex.: o que comprar primeiro em Canoas?)"
            aria-label="Pergunta para a IA"
            disabled={analyze.isPending}
          />
          <button type="submit" className="btn primario" disabled={analyze.isPending || !question.trim()}>Perguntar</button>
        </form>
      </div>
    </Dialog>
  );
}
