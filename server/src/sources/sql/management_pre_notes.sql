-- Gerencial · Pré-nota: notas de compra lançadas no Voalle e ainda pendentes
-- (a tela "Lcto NF Compra - Produto", situação P), com pedido de compra.
--
-- Consulta passada pela área em 23/12/2026, com as mesmas tabelas e os mesmos
-- filtros. Só o total vem como número (na original já vinha escrito "R$ ..."):
-- a tela formata igual e consegue somar e ordenar.
--
-- Lida a cada minuto (carga "ao vivo"): poucas linhas, ~0,1 s.
SELECT
  i.id                              AS id,
  i.document_number                 AS document_number,
  i.issue_date                      AS issue_date,
  i.entry_date                      AS entry_date,
  p.name                            AS supplier,
  i.total_amount_liquid             AS total_amount,
  i.product_acquisition_request_id  AS purchase_order_id
FROM invoice_notes i
LEFT JOIN people p ON p.id = i.supplier_id
LEFT JOIN product_acquisition_requests par ON par.id = i.product_acquisition_request_id
WHERE i.status = '0'
  AND i.product_acquisition_request_id IS NOT NULL
  AND i.company_place_business_unit_id IS NOT NULL;
