-- Gerencial · Pré-nota: todas as notas que ENTRARAM como pré-nota, uma linha por nota.
-- Alimenta o gráfico por mês e a tabela das que já passaram.
--
-- A nota some da lista de pendentes quando sai do status 0, então a entrada vem do
-- log das notas de entrada do Voalle, que guarda cada passo. O log grava o status
-- vazio (NULL) enquanto a nota é pré-nota; nunca escreve "0".
--   entered_at:   primeiro registro como pré-nota (define o mês no gráfico)
--   completed_at: primeira vez no status 1 depois da entrada (virou nota)
--
-- As EXCLUÍDAS não contam (decisão da área em 24/12/2026): o Voalle apaga a nota de
-- invoice_notes, e o JOIN as tira — também do mês em que tinham entrado.
--
-- $1: início da contagem. Antes de 06/11/2026 o log não registrava a entrada.
WITH entered AS (
  SELECT l.invoice_note_id, MIN(l.created) AS entered_at, MAX(l.product_acquisition_request_id) AS purchase_order_id
  FROM log_invoice_entry_documents l
  WHERE l.created >= $1::date
    AND l.invoice_note_status IS NULL
    AND l.product_acquisition_request_id IS NOT NULL
  GROUP BY l.invoice_note_id
), completed AS (
  SELECT e.invoice_note_id, MIN(l.created) AS completed_at
  FROM entered e
  JOIN log_invoice_entry_documents l ON l.invoice_note_id = e.invoice_note_id
  WHERE l.invoice_note_status = 1
    AND l.created >= e.entered_at
  GROUP BY e.invoice_note_id
)
SELECT
  i.id                                                             AS id,
  i.document_number                                                AS document_number,
  i.issue_date                                                     AS issue_date,
  i.entry_date                                                     AS entry_date,
  p.name                                                           AS supplier,
  i.total_amount_liquid                                            AS total_amount,
  COALESCE(i.product_acquisition_request_id, e.purchase_order_id)  AS purchase_order_id,
  i.status                                                         AS status,
  e.entered_at                                                     AS entered_at,
  c.completed_at                                                   AS completed_at
FROM entered e
JOIN invoice_notes i ON i.id = e.invoice_note_id
LEFT JOIN completed c ON c.invoice_note_id = e.invoice_note_id
LEFT JOIN people p ON p.id = i.supplier_id
ORDER BY i.id;
