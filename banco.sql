-- ONG Animal - Banco de dados (PostgreSQL)
-- Derivado do DER e do diagrama de classes

CREATE TABLE usuario (
  id_usuario  SERIAL PRIMARY KEY,
  nome        VARCHAR(120) NOT NULL,
  cpf         CHAR(11) NOT NULL UNIQUE,
  email       VARCHAR(120) NOT NULL UNIQUE,
  telefone    VARCHAR(20) NOT NULL,
  senha_hash  VARCHAR(255) NOT NULL,
  perfil      VARCHAR(15) NOT NULL DEFAULT 'ADOTANTE'
              CHECK (perfil IN ('ADOTANTE','VOLUNTARIO','ADMIN'))
);

CREATE TABLE pet (
  id_pet          SERIAL PRIMARY KEY,
  nome            VARCHAR(80) NOT NULL,
  especie         VARCHAR(30) NOT NULL,
  raca            VARCHAR(60),
  porte           VARCHAR(10) NOT NULL CHECK (porte IN ('PEQUENO','MEDIO','GRANDE')),
  idade           INT NOT NULL CHECK (idade >= 0),
  sexo            CHAR(1) NOT NULL CHECK (sexo IN ('M','F')),
  vacinado        BOOLEAN NOT NULL DEFAULT FALSE,
  castrado        BOOLEAN NOT NULL DEFAULT FALSE,
  status          VARCHAR(15) NOT NULL DEFAULT 'DISPONIVEL'
                  CHECK (status IN ('DISPONIVEL','EM_ANALISE','ADOTADO')),
  descricao       TEXT NOT NULL,
  id_cadastrador  INT NOT NULL REFERENCES usuario(id_usuario)      -- Usuario 1 --- N Pet (cadastra)
);

CREATE TABLE foto_pet (
  id_foto  SERIAL PRIMARY KEY,
  id_pet   INT NOT NULL REFERENCES pet(id_pet) ON DELETE CASCADE,  -- Pet 1 --- N Foto
  url      VARCHAR(255) NOT NULL,
  ordem    INT NOT NULL DEFAULT 1
);

CREATE TABLE solicitacao_adocao (
  id_solicitacao      SERIAL PRIMARY KEY,
  id_usuario          INT NOT NULL REFERENCES usuario(id_usuario),  -- adotante (solicita)
  id_pet              INT NOT NULL REFERENCES pet(id_pet),          -- Pet (recebe)
  id_avaliador        INT REFERENCES usuario(id_usuario),           -- voluntario (avalia), nulo ate avaliar
  data_solicitacao    TIMESTAMP NOT NULL DEFAULT NOW(),
  aceite_termos       BOOLEAN NOT NULL CHECK (aceite_termos = TRUE),
  status              VARCHAR(15) NOT NULL DEFAULT 'PENDENTE'
                      CHECK (status IN ('PENDENTE','EM_ENTREVISTA','APROVADO','REJEITADO')),
  justificativa_interna TEXT,
  data_avaliacao      TIMESTAMP,
  CHECK (status <> 'REJEITADO' OR justificativa_interna IS NOT NULL)
);
-- Impede solicitacao duplicada ativa (mesmo usuario + mesmo pet)
CREATE UNIQUE INDEX uq_solicitacao_ativa
  ON solicitacao_adocao (id_usuario, id_pet)
  WHERE status IN ('PENDENTE','EM_ENTREVISTA');

CREATE TABLE anamnese (
  id_anamnese           SERIAL PRIMARY KEY,
  id_solicitacao        INT NOT NULL UNIQUE                        -- 1 --- 1
                        REFERENCES solicitacao_adocao(id_solicitacao) ON DELETE CASCADE,
  tipo_moradia          VARCHAR(12) NOT NULL CHECK (tipo_moradia IN ('CASA','APARTAMENTO')),
  possui_telas_protecao BOOLEAN NOT NULL,
  moradores_concordam   BOOLEAN NOT NULL,
  horas_pet_sozinho     INT NOT NULL CHECK (horas_pet_sozinho BETWEEN 0 AND 24),
  outros_animais        BOOLEAN NOT NULL,
  historico_veterinario TEXT,
  experiencia_previa    TEXT NOT NULL,
  motivacao             TEXT NOT NULL
);

CREATE TABLE termo_responsabilidade (
  id_termo        SERIAL PRIMARY KEY,
  id_solicitacao  INT NOT NULL UNIQUE                              -- 1 --- 0..1
                  REFERENCES solicitacao_adocao(id_solicitacao),
  data_geracao    TIMESTAMP NOT NULL DEFAULT NOW(),
  arquivo         VARCHAR(255) NOT NULL
);

CREATE TABLE entrevista (
  id_entrevista   SERIAL PRIMARY KEY,
  id_solicitacao  INT NOT NULL REFERENCES solicitacao_adocao(id_solicitacao), -- 1 --- 0..N
  id_voluntario   INT NOT NULL REFERENCES usuario(id_usuario),                -- conduz
  data_hora       TIMESTAMP NOT NULL,
  link_reuniao    VARCHAR(255) NOT NULL,
  status          VARCHAR(12) NOT NULL DEFAULT 'AGENDADA'
                  CHECK (status IN ('AGENDADA','REALIZADA','CANCELADA'))
);

CREATE TABLE apadrinhamento (
  id_apadrinhamento SERIAL PRIMARY KEY,
  id_usuario        INT NOT NULL REFERENCES usuario(id_usuario),   -- realiza
  id_pet            INT NOT NULL REFERENCES pet(id_pet),           -- recebe
  valor_mensal      NUMERIC(10,2) NOT NULL CHECK (valor_mensal > 0),
  status            VARCHAR(10) NOT NULL DEFAULT 'ATIVO'
                    CHECK (status IN ('ATIVO','CANCELADO','SUSPENSO')),
  data_inicio       DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE pagamento (
  id_pagamento      SERIAL PRIMARY KEY,
  id_apadrinhamento INT NOT NULL REFERENCES apadrinhamento(id_apadrinhamento), -- gera 1 --- N
  valor             NUMERIC(10,2) NOT NULL CHECK (valor > 0),
  status            VARCHAR(10) NOT NULL CHECK (status IN ('APROVADO','RECUSADO','PENDENTE')),
  motivo_recusa     VARCHAR(200),
  token             VARCHAR(120),
  comprovante       VARCHAR(255),
  data_pagamento    TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE agenda_abrigo (
  id_horario  SERIAL PRIMARY KEY,
  data_hora   TIMESTAMP NOT NULL UNIQUE,
  disponivel  BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE visita (
  id_visita         SERIAL PRIMARY KEY,
  id_apadrinhamento INT NOT NULL REFERENCES apadrinhamento(id_apadrinhamento), -- agenda 1 --- N
  id_horario        INT NOT NULL UNIQUE REFERENCES agenda_abrigo(id_horario),  -- reserva 1 --- 1
  id_voluntario     INT REFERENCES usuario(id_usuario),                        -- conduz
  status            VARCHAR(12) NOT NULL DEFAULT 'CONFIRMADA'
                    CHECK (status IN ('CONFIRMADA','REALIZADA','CANCELADA'))
);

CREATE TABLE notificacao (
  id_notificacao  SERIAL PRIMARY KEY,
  id_usuario      INT NOT NULL REFERENCES usuario(id_usuario),     -- recebe 1 --- N
  mensagem        TEXT NOT NULL,
  canal           VARCHAR(10) NOT NULL CHECK (canal IN ('EMAIL','SISTEMA')),
  data_envio      TIMESTAMP NOT NULL DEFAULT NOW(),
  lida            BOOLEAN NOT NULL DEFAULT FALSE
);
