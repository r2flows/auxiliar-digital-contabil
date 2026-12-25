import pg from "pg";
import { config } from "./config.js";

let pool: pg.Pool | null = null;

export function db(): pg.Pool {
  if (!pool) {
    const url = config.databaseUrl();
    pool = new pg.Pool({
      connectionString: url,
      max: 5,
      ssl: url.includes("railway.internal") || url.includes("localhost") ? false : { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function q<T extends pg.QueryResultRow = any>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await db().query<T>(text, params);
  return res.rows;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS escritorios (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  email_contador TEXT,
  whatsapp_contador TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS empresas (
  id SERIAL PRIMARY KEY,
  escritorio_id INT NOT NULL REFERENCES escritorios(id),
  razao_social TEXT NOT NULL,
  cnpj TEXT,
  regime TEXT NOT NULL DEFAULT 'simples',
  contato_nome TEXT,
  whatsapp TEXT NOT NULL UNIQUE,
  checklist JSONB NOT NULL DEFAULT '["nfe_saida","nfe_entrada","extrato","folha"]',
  demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mensagens (
  id BIGSERIAL PRIMARY KEY,
  empresa_id INT REFERENCES empresas(id),
  wa_contato TEXT NOT NULL,
  direcao TEXT NOT NULL CHECK (direcao IN ('in','out')),
  tipo TEXT NOT NULL,
  texto TEXT,
  wa_message_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mensagens_contato_idx ON mensagens (wa_contato, created_at DESC);

CREATE TABLE IF NOT EXISTS documentos (
  id BIGSERIAL PRIMARY KEY,
  empresa_id INT NOT NULL REFERENCES empresas(id),
  competencia TEXT NOT NULL,
  tipo TEXT NOT NULL,
  filename TEXT,
  mime TEXT,
  tamanho INT,
  sha256 TEXT NOT NULL,
  conteudo BYTEA NOT NULL,
  resumo TEXT,
  validacao JSONB,
  wa_message_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, sha256)
);
CREATE INDEX IF NOT EXISTS documentos_emp_comp_idx ON documentos (empresa_id, competencia);

CREATE TABLE IF NOT EXISTS derivacoes (
  id BIGSERIAL PRIMARY KEY,
  empresa_id INT REFERENCES empresas(id),
  wa_contato TEXT NOT NULL,
  motivo TEXT NOT NULL,
  pergunta TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aberta',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS uso (
  id BIGSERIAL PRIMARY KEY,
  escritorio_id INT REFERENCES escritorios(id),
  tipo TEXT NOT NULL,
  modelo TEXT,
  tokens_in INT NOT NULL DEFAULT 0,
  tokens_out INT NOT NULL DEFAULT 0,
  custo_usd NUMERIC(12,6) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS webhook_eventos (
  chave TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

export async function migrate(): Promise<void> {
  await db().query(SCHEMA);
  // Escritório demo para el piloto/sandbox
  await db().query(
    `INSERT INTO escritorios (id, nome) VALUES (1, 'Contábil Exemplo (demo)') ON CONFLICT (id) DO NOTHING`,
  );
  await db().query(`SELECT setval('escritorios_id_seq', GREATEST((SELECT MAX(id) FROM escritorios), 1))`);
}
