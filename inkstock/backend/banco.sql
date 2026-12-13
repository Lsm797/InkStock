-- Script OPCIONAL. O backend já cria o banco e as tabelas sozinho ao iniciar.
-- Use este arquivo se quiser criar/ver a estrutura pelo MySQL Workbench ou phpMyAdmin.

CREATE DATABASE IF NOT EXISTS inkstock CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE inkstock;

CREATE TABLE IF NOT EXISTS produto (
  id               VARCHAR(255) NOT NULL PRIMARY KEY,
  loja_id          BIGINT,         -- loja dona do produto (cada loja tem seu estoque)
  name             VARCHAR(255),
  sku              VARCHAR(255),
  category         VARCHAR(255),
  brand            VARCHAR(255),
  description      VARCHAR(2000),
  color_name       VARCHAR(255),
  color_hex        VARCHAR(255),
  volume           VARCHAR(255),
  cost_price       DOUBLE NOT NULL,
  sale_price       DOUBLE NOT NULL,
  quantity         INT NOT NULL,
  min_stock        INT NOT NULL,
  image            LONGTEXT,
  demo_sold_count  INT NOT NULL,
  created_at       DATETIME(6),
  updated_at       DATETIME(6),
  CONSTRAINT uk_produto_sku_loja UNIQUE (sku, loja_id)   -- SKU não se repete dentro da mesma loja
);

CREATE TABLE IF NOT EXISTS movimentacao (
  id               VARCHAR(255) NOT NULL PRIMARY KEY,
  loja_id          BIGINT,
  product_id       VARCHAR(255),
  product_name     VARCHAR(255),
  product_sku      VARCHAR(255),
  type             VARCHAR(255),   -- 'entrada' ou 'saida'
  quantity         INT NOT NULL,
  previous_stock   INT NOT NULL,
  resulting_stock  INT NOT NULL,
  reason           VARCHAR(255),
  operator         VARCHAR(255),
  created_at       DATETIME(6)
);

CREATE TABLE IF NOT EXISTS orcamento (
  id               VARCHAR(255) NOT NULL PRIMARY KEY,
  loja_id          BIGINT,
  number           VARCHAR(255),
  client_name      VARCHAR(255),
  client_phone     VARCHAR(255),
  notes            VARCHAR(255),
  discount_type    VARCHAR(255),   -- 'percent' ou 'fixed'
  discount_value   DOUBLE NOT NULL,
  gross_total      DOUBLE NOT NULL,
  discount_amount  DOUBLE NOT NULL,
  net_total        DOUBLE NOT NULL,
  created_at       DATETIME(6)
);

-- Itens de cada orçamento (Orcamento 1 -> N ItemOrcamento)
CREATE TABLE IF NOT EXISTS item_orcamento (
  orcamento_id     VARCHAR(255) NOT NULL,
  posicao          INT NOT NULL,
  product_id       VARCHAR(255),
  name             VARCHAR(255),
  sku              VARCHAR(255),
  volume           VARCHAR(255),
  color_name       VARCHAR(255),
  quantity         INT NOT NULL,
  unit_price       DOUBLE NOT NULL,
  subtotal         DOUBLE NOT NULL,
  PRIMARY KEY (orcamento_id, posicao),
  FOREIGN KEY (orcamento_id) REFERENCES orcamento(id)
);

-- Categorias de produto (o produto guarda o nome da categoria na coluna category)
CREATE TABLE IF NOT EXISTS categoria (
  id    BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name  VARCHAR(255) NOT NULL UNIQUE
);

-- Lojas cadastradas
CREATE TABLE IF NOT EXISTS loja (
  id        BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name      VARCHAR(255),
  document  VARCHAR(255),   -- CNPJ
  phone     VARCHAR(255),
  address   VARCHAR(255)
);

-- Configurações do sistema (sempre uma linha só, id = 1)
CREATE TABLE IF NOT EXISTS configuracao (
  id                  BIGINT NOT NULL PRIMARY KEY,
  loja_atual_id       BIGINT,       -- loja em uso (tabela loja)
  user_name           VARCHAR(255),
  user_role           VARCHAR(255),
  quote_validity_days INT NOT NULL
);
