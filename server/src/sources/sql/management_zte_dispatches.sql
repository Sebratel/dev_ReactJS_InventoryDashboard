-- Réplica da consulta "PRIMEIRO VÍNCULO" do Power BI "LOG - Gerencial" (dsn=dbVoalle).
--
-- ONUs ZTE NOVAS: o PRIMEIRO "Enviado em Romaneio" de cada patrimônio dos
-- modelos acompanhados, contado por dia e modelo (o modelo só abre a contagem
-- para o filtro da tela: a soma por dia é a mesma do Power BI).
-- $1 = modelos (ZTE_MOVEMENT_MODELS em business-rules.ts).
WITH ranked AS (
  SELECT
    p.id,
    p.title,
    po.created,
    ROW_NUMBER() OVER (PARTITION BY p.id ORDER BY po.created ASC) AS rn
  FROM patrimony_occurrences po
  LEFT JOIN patrimonies p ON p.id = po.patrimony_id
  WHERE po.title = 'Enviado em Romaneio'
    AND p.title = ANY($1)
)
SELECT
  created::date   AS day,
  title           AS model,
  COUNT(*)        AS dispatches
FROM ranked
WHERE rn = 1
GROUP BY created::date, title;
