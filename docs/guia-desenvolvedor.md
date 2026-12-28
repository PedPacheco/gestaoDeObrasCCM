# Guia do desenvolvedor

Este documento descreve a arquitetura e os fluxos observáveis no código do SIGO para ajudar novas pessoas a configurar o ambiente e navegar pelo sistema. Regras de negócio específicas pertencem aos casos de uso e ao domínio; confirme sempre o comportamento diretamente no código e com o time responsável pelos dados.

## Índice

- [Visão geral e arquitetura](#visão-geral-e-arquitetura)
- [Estrutura do repositório](#estrutura-do-repositório)
- [Configuração de ambiente](#configuração-de-ambiente)
- [Executar localmente](#executar-localmente)
- [Fluxos da aplicação](#fluxos-da-aplicação)
- [Autenticação e autorização](#autenticação-e-autorização)
- [Banco de dados e arquivos](#banco-de-dados-e-arquivos)
- [Testes, lint e CI](#testes-lint-e-ci)
- [Observabilidade](#observabilidade)
- [Como contribuir](#como-contribuir)
- [Limites conhecidos do setup atual](#limites-conhecidos-do-setup-atual)

## Visão geral e arquitetura

O repositório contém dois serviços independentes que se comunicam:

```mermaid
flowchart LR
    B[Browser] --> N[Next.js / client]
    N -->|REST + Bearer JWT| API[NestJS / dev]
    B <-->|Socket.IO, progresso CAPEX| API
    API --> DB[(PostgreSQL)]
    API --> FS[Armazenamento local de arquivos]
    PR[Prometheus] -->|/metrics| API
    PR -->|/api/metrics| N
    GF[Grafana] --> PR
```

- **Frontend (`client/`)** entrega páginas, componentes e endpoints do Next.js. Busca dados no backend, normalmente enviando o token da sessão.
- **Backend (`dev/`)** valida requisições, aplica regras de negócio, acessa o banco e gerencia arquivos de algumas operações.
- **PostgreSQL** mantém entidades e dados operacionais definidos no schema Prisma e no schema PostgreSQL configurado para o ambiente.
- **Socket.IO** publica o andamento de jobs CAPEX; não substitui a chamada HTTP que cria o job.
- **Prometheus/Grafana (`monitoring/`)** são configurações de observabilidade, não dependências obrigatórias para rodar os testes unitários.

### Organização do backend

O código segue uma separação em camadas inspirada em arquitetura hexagonal:

1. `src/interface`: controllers/DTOs recebem HTTP, validam a forma da requisição e adaptam a resposta; módulos NestJS conectam as dependências.
2. `src/application`: casos de uso coordenam uma operação, chamando contratos do domínio e/ou serviços de infraestrutura.
3. `src/domain`: entidades, tipos, contratos de repositório, erros e regras reutilizáveis sem acoplamento às rotas HTTP.
4. `src/infra`: implementações concretas, como Prisma, repositórios, cache, leitura de planilhas, armazenamento e métricas.
5. `src/core` e `src/shared`: recursos transversais como guards, pipes, configuração, adaptadores, erros e utilidades comuns.

Exemplo de navegação: `dev/src/interface/controllers/works/works.controller.ts` → caso de uso em `dev/src/application/usecases/works/management/` → contrato em `dev/src/domain/contracts/works/management/` → implementação em `dev/src/infra/repositories/works/management/`. O módulo `works.module.ts` registra as implementações usando tokens de injeção.

### Organização do frontend

- `src/app/`: rotas Next.js App Router, layouts e endpoints server-side.
- `src/components/`: telas compostas e componentes por domínio funcional.
- `src/actions/`: Server Actions e funções que encaminham operações ao backend.
- `src/hooks/`: estado e integração de dados usados pelos componentes.
- `src/lib/`: loaders, helpers e clientes compartilhados.
- `src/contexts/`, `src/guard/`, `src/middleware/`: estado global e controle de acesso.
- `src/observability/`: coleta de métricas da camada web.
- `test/`: testes frontend organizados por ações, app, componentes, utilitários e observabilidade.

## Estrutura do repositório

```text
client/
  src/app/                 Páginas e handlers do Next.js
  src/actions/             Ações server-side para a API
  src/components/          Telas e componentes por domínio
  src/hooks/               Hooks de dados e interação
  src/lib/                 Helpers, loaders e funções compartilhadas
  src/observability/       Instrumentação de métricas do frontend
  test/                    Testes do frontend
dev/
  src/interface/           Controllers, DTOs, módulos, gateways e schedulers
  src/application/         Casos de uso e orquestração
  src/domain/              Entidades, contratos, serviços e regras
  src/infra/               Prisma, repositórios, storage, planilhas e métricas
  src/core/                Guards, pipes, adaptadores e configuração
  src/shared/              Recursos compartilhados
  test/                    Testes da API e do domínio
monitoring/
  prometheus/              Scrape config e regras
  grafana/                 Configuração e provisionamento
docs/                      Documentação de onboarding
```

## Configuração de ambiente

Não há arquivo `.env.example` no repositório. Solicite valores ao time responsável e mantenha segredos em arquivos locais/secret stores, nunca em commits. A lista abaixo foi levantada no código e pode variar conforme o fluxo habilitado.

| Variável | Serviço | Uso |
| --- | --- | --- |
| `DATABASE_URL` | Backend/Prisma | URL PostgreSQL, incluindo credenciais autorizadas e, se necessário, `schema` na query string. |
| `DB_SCHEMA` | Backend | Schema usado por consultas dinâmicas; obrigatório para o provider `DbSchema`. |
| `PORT` | Backend | Porta HTTP da API; o Compose publica `8080`. |
| `JWT_SECRECT` | Backend | Nome atualmente consultado pelo `AppModule` para a chave de assinatura/verificação JWT (grafia existente no código). |
| `JWT_SECRET` | Frontend | Chave usada pelo middleware Next para verificar o cookie JWT. Deve corresponder à chave usada pela API. |
| `NEXT_PUBLIC_API_URL` | Frontend | URL base da API usada nas chamadas do client/server. |
| `BACKEND_URL` | Frontend | Destino do rewrite Next `/backend/:path*`; padrão definido no código: `http://localhost:8080`. |
| `CORS_ORIGINS` | Backend | Origens HTTP/WebSocket permitidas, separadas por vírgula; `CORS_ORIGIN` é fallback legado. |
| `UPLOAD_DEST` | Backend | Diretório para documentos de viabilidade. |
| `UPLOAD_AS_BUILD` | Backend | Diretório usado por fluxos de documentos “as built”. |
| `UPLOAD_CAPEX_IMPORTS` | Backend | Diretório para arquivos/importações CAPEX. |
| `METRICS_TOKEN` | Frontend/Backend | Proteção Bearer dos endpoints Prometheus. Configure o mesmo segredo nos coletores correspondentes. |
| `THROTTLE_TTL_MS`, `THROTTLE_LIMIT` | Backend | Janela e limite globais do throttler; defaults no código são 60.000 ms e 300 requisições. |
| `DB_POOL_MAX`, `DB_POOL_IDLE_MS`, `DB_POOL_ACQUIRE_TIMEOUT_MS` | Backend | Tamanho, ociosidade e espera do pool PostgreSQL. |
| `DB_STATEMENT_TIMEOUT_MS`, `DB_TX_MAX_WAIT_MS`, `DB_TX_TIMEOUT_MS` | Backend | Limites de execução de statements e transações. |
| `DB_KEEPALIVE_DELAY_MS`, `DB_SLOW_QUERY_MS` | Backend | Keepalive TCP e limite para logar query lenta. |
| `SLOW_REQUEST_MS`, `HTTP_LOG_ALL` | Backend | Limiar de log de requisição lenta e ativação de log HTTP detalhado. |
| `CAPEX_MAX_ROWS` | Backend | Limite configurável de linhas processadas pelo parser CAPEX, quando maior que zero. |

**Atenção ao JWT:** o nome configurado no backend está grafado `JWT_SECRECT`, enquanto o middleware do frontend lê `JWT_SECRET` e possui um fallback inseguro para desenvolvimento. Configure explicitamente os valores compatíveis nos dois serviços e não use o fallback em ambiente compartilhado/produção. Não compartilhe nem registre valores reais em documentação ou logs.

O backend carrega `./.env` por `ConfigModule`; execute-o a partir de `dev/` para que isso corresponda a `dev/.env`. No Compose, há também `env_file: .env` no nível da raiz, além de `DATABASE_URL`, `DB_USER`, `DB_PASSWORD` e `DB_NAME` interpolados para o PostgreSQL. Essa composição ainda necessita das correções descritas em [Limites conhecidos](#limites-conhecidos-do-setup-atual).

## Executar localmente

### 1. Preparar o banco e ambiente

Obtenha acesso autorizado ao PostgreSQL e defina no ambiente do backend, no mínimo, `DATABASE_URL`, `DB_SCHEMA` e a chave JWT de acordo com o nome lido pelo código. Defina também os caminhos de upload requeridos pelos fluxos que serão usados. Crie os diretórios locais de upload de acordo com a configuração.

O schema Prisma está em `dev/src/infra/prisma/schema.prisma`; `dev/prisma.config.ts` aponta migrations para `dev/src/infra/prisma/migrations`. A pasta de migrations não está presente no snapshot atual, portanto não presuma que `prisma migrate dev` possa criar ou atualizar o banco local com a estrutura completa. Combine com o time a forma autorizada de obter/preparar o banco.

### 2. Iniciar API

```powershell
Set-Location dev
npm ci
npx prisma generate --schema=src/infra/prisma/schema.prisma
npm run start:dev
```

O Nest escuta em `PORT`; o Compose mapeia essa porta como `8080`. Os endpoints de saúde são `GET /health/live` e `GET /health/ready`.

### 3. Iniciar frontend

Em outro terminal:

```powershell
Set-Location client
npm ci
$env:NEXT_PUBLIC_API_URL = "http://localhost:8080"
npm run dev
```

Abra `http://localhost:3000`. Para uma sessão válida também é necessário que login e verificação JWT usem chaves compatíveis com o backend. A API tem um limite específico no endpoint de login, além do limite global.

### 4. Build de produção

```powershell
Set-Location dev
npm run build

Set-Location ..\client
npm run build
```

Imagens Docker existem em `dev/Dockerfile` e `client/Dockerfile`; antes de basear um ambiente nelas, confirme configurações de rede, env e caminhos de arquivos com o Compose.

## Fluxos da aplicação

### Login e chamadas autenticadas

1. A página de login chama o handler Next `POST /api/login`.
2. Esse handler encaminha credenciais a `POST /auth/login` no backend.
3. A API autentica o usuário e responde com dados e cookie `token`; o handler Next grava os cookies `token` e `userInfo`.
4. O middleware Next valida o JWT do cookie em rotas protegidas e redireciona à página de login quando ausente/inválido.
5. Chamadas server-side recuperam o token e enviam `Authorization: Bearer ...`; a API aplica o guard global e verifica o JWT antes de acessar o controller.
6. Controllers e guards específicos verificam permissões por área, tipo de usuário, parceiro e/ou edição.

As rotas públicas e exceções são marcadas explicitamente no backend. DTOs são validados pelo `CustomValidationPipe` global, que transforma valores, remove campos não permitidos e rejeita propriedades extras. Erros HTTP são normalizados pelo filtro global.

### Fluxo de consulta/atualização

```text
Rota/página e componente
  → hook ou Server Action
  → HTTP para controller Nest
  → guard de autenticação e permissões
  → DTO / caso de uso
  → contrato de domínio
  → repositório concreto
  → Prisma/PostgreSQL
  → resposta normalizada para a tela
```

Ao acrescentar lógica de negócio, prefira o caso de uso e o domínio em vez de concentrar consultas e regras no controller. Mantenha validação de entrada no DTO e persistência no repositório/infraestrutura.

### Mapa funcional de telas e API

| Área visível | Rotas/telas exemplares | Controllers/recursos da API |
| --- | --- | --- |
| Obras, carteira e executadas | `/entrada`, `/obras-carteira`, `/obras-executadas`, `/detalhes/[id]` | `obras`, `entrada`, `relatorio-execucao` |
| Programação | `/programacao`, `/programacao/por-data`, `/programacao/resumo-mensal`, `/programacao/resumo-mensal-forecast` | `programacao`, `forecast` |
| Notas D5 | `/notas-d5`, `/programacao/notas-d5`, `/notas-d5/[id]` | `notas-d5` |
| Viabilidade | `/viabilidade`, `/viabilidade/[id]` | `viabilidade`, `servicos` |
| Metas e dashboard | `/metas/recomposicao`, `/metas/rda`, `/metas/btzero`, dashboard inicial | `metas`, filtros e programação |
| Capacidade, forecast e contingência | `/capacidade-execucao`, `/relatorios/forecast`, `/programacao/recursos-contingencia` | `capacidade-execucao`, `forecast`, `recursos-contingencia` |
| Restrições e relatórios | `/restricoes/programacoes`, `/restricoes/publicacoes`, `/relatorios/*` | `restricao`, `relatorio-erros`, `exportacao` |
| Parceiros e serviços | `/avanca-parceiro`, `/servicos/[id]` | `avanca-parceira`, `servicos`, `reclamacoes-ouvidoria` |
| Administração | `/usuarios`, `/atualizacoes/*` | `user`, `base-auxiliar`, endpoints de atualização de obras |

Os grupos `(with-breadcrumbs)` e `(without-breadcrumbs)` no App Router são grupos de organização, não partes literais da URL. A lista é um mapa de entrada, não um contrato exaustivo de endpoints; confirme métodos, parâmetros e permissões nos controllers e DTOs.

### Importação e progresso de CAPEX

O frontend chama `POST /base-auxiliar/capex/pipeline` para iniciar um job e recebe um `jobId`. Em paralelo/seguida, o client conecta ao namespace Socket.IO `/socketCapex`, autentica com JWT, emite `join` com o ID e acompanha `capex:progress` até `done` ou `error`. O gateway pode reenviar o último estado ao reconectar. A autorização do job restringe o acompanhamento ao proprietário ou a usuário admin. O cache de jobs reside em memória do processo, portanto não é uma fila persistente e seus estados expiram.

## Autenticação e autorização

- JWT é exigido pelo guard global do backend, exceto endpoints explicitamente públicos.
- O login tem throttling mais restritivo do que as demais rotas.
- O throttler global aplica defaults configuráveis via `THROTTLE_TTL_MS`/`THROTTLE_LIMIT`.
- Guards de área decidem acesso a conjuntos funcionais; outros helpers limitam escopo de dados por parceiro.
- O frontend também filtra acesso a algumas páginas e controla experiência de navegação. Essa proteção não substitui a autorização da API.
- O gateway WebSocket verifica token na conexão e valida sessão/propriedade do job no evento `join`.

Quando alterar autorização, valide tanto os guards do backend quanto o fluxo de interface e cubra casos de usuário sem token, token expirado, área não permitida e parceiro fora do escopo.

## Banco de dados e arquivos

### Prisma e PostgreSQL

- Schema e configuração de migrations: `dev/src/infra/prisma/schema.prisma` e `dev/prisma.config.ts`.
- Cliente gerado: caminho configurado no schema (`dev/src/infra/generated/prisma`); execute `npx prisma generate` após instalar dependências e sempre que o schema mudar.
- Conexão: `DATABASE_URL`; pool PostgreSQL e transações são configurados no `PrismaService`.
- `DB_SCHEMA` é validado e utilizado em consultas que montam o nome do schema dinamicamente. O valor precisa ser o schema autorizado para o banco escolhido.
- Views SQL estão em `dev/src/infra/prisma/views/`; consulte dependências e sequência de publicação antes de alterá-las.
- O schema inclui tabelas de obras, bases auxiliares, metas, notas, programação e dimensões de apoio, entre outras. Use o próprio schema como catálogo atualizado.

Antes de mudar tabelas, índices, views ou dados existentes, confirme a estratégia de atualização do ambiente com o time: não há migrations versionadas na pasta configurada no snapshot examinado, nem script de seed nos scripts do pacote.

### Arquivos

Fluxos de viabilidade, documentos as built e importação CAPEX utilizam diretórios configurados por `UPLOAD_DEST`, `UPLOAD_AS_BUILD` e `UPLOAD_CAPEX_IMPORTS`. Verifique permissões, persistência, backup e disponibilidade desses caminhos no ambiente de execução. Os containers precisam montar/fornecer caminhos adequados; não presuma que arquivos locais persistem entre recriações de container.

## Testes, lint e CI

### Backend

```powershell
Set-Location dev
npm run test
npm run test:e2e
npm run test:cov
npm run build
npm run lint
```

Vitest usa `dev/vitest.config.ts`, alias `src` e ambiente Node. Os testes definem variáveis e diretórios de upload temporários próprios; gere o Prisma Client antes dos testes que importam os módulos gerados.

**Importante:** `npm run lint` executa ESLint com `--fix`. Verifique o diff após rodá-lo para identificar alterações automáticas.

### Frontend

```powershell
Set-Location client
npm run test -- --run
npm run test:coverage
npm run build
npm run lint
```

Vitest usa jsdom e setup em `vitest.setup.ts`; testes ficam em `client/test/`. A configuração de cobertura declara thresholds de 100%; pode ser necessário executar cobertura quando a mudança afetar esses limites.

### CI

- `.github/workflows/ci_goccm.yml`: em PRs para `develop`, instala/testa backend com PostgreSQL de serviço e gera Prisma Client.
- `.github/workflows/prod-ci.yml`: em PRs para `main`, executa lint, testes e build de backend; lint e build de frontend.
- Credenciais do CI são configuradas via GitHub Secrets. Não adicione valores locais a esses workflows.

Execute o menor teste relevante durante a mudança e depois o build/teste apropriado para as camadas tocadas.

## Observabilidade

### Backend

- `GET /health/live`: sinaliza que o processo está vivo.
- `GET /health/ready`: verifica prontidão incluindo conectividade/estado do banco.
- `GET /metrics`: métricas Prometheus da API, instrumentação HTTP, queries e pool.

O endpoint `/metrics` usa `METRICS_TOKEN` Bearer quando definido. Sem token, o guard permite apenas conexões loopback. `monitoring/prometheus/prometheus.yml` contém jobs de exemplo; ajuste targets e o caminho do arquivo de credenciais ao ambiente, sem versionar o segredo.

### Frontend

- `GET /api/metrics`: métricas de runtime, chamadas server-side à API, Web Vitals, erros JS e eventos de conectividade.
- `METRICS_TOKEN` protege o endpoint; sem token configurado, o handler desabilita a coleta/exportação.
- Web Vitals e eventos de navegador são agregados em memória no processo Next e reiniciam com ele. Não identificam usuários.

Grafana está configurado em `monitoring/grafana/`; ajuste endereços/paths locais do `grafana.ini` se mover a instalação.

## Como contribuir

1. Identifique a rota, a ação/hook e o controller correspondente antes de implementar.
2. Coloque regra de negócio no domínio/caso de uso; mantenha DTOs como contrato de entrada e repositórios como fronteira de persistência.
3. Reutilize padrões e validações existentes no módulo funcional.
4. Inclua testes focados para novo comportamento e casos de erro/permissão.
5. Rode testes e build das camadas alteradas e revise `git diff`, sobretudo após scripts de lint com autofix.
6. Não inclua credenciais, exports de dados, arquivos operacionais ou resultados de coverage gerados no commit.

## Limites conhecidos do setup atual

- `docker-compose.dev.yml` declara a rede `app-network` para o frontend, mas só declara `my-network` no nível superior. Além disso, frontend e backend são atribuídos a redes diferentes. O Compose deve ser corrigido e validado antes de ser adotado para desenvolvimento integrado.
- A pasta indicada para migrations (`dev/src/infra/prisma/migrations`) não existe no snapshot atual. Gere o cliente Prisma, mas não presuma que migrations/seed possam preparar um banco vazio.
- O backend lê `JWT_SECRECT` e o middleware frontend lê `JWT_SECRET`; configure-os explicitamente e de forma compatível. O middleware tem fallback local que não deve ser usado em ambiente real.
- `dev/vitest.config.ts` define `DB_SCHEMA=construcao_sp`, enquanto os workflows definem `DB_SCHEMA=public`. Confirme o schema certo para cada banco/ambiente antes de executar.
- O `NEXT_PUBLIC_API_URL` do Compose usa `localhost:8080`, enquanto dentro de uma rede Docker o endereço do serviço backend normalmente é o hostname do serviço. Avalie separadamente o endereço necessário no navegador e o endereço usado por código server-side do Next.
- O Compose injeta um `.env` da raiz no backend; a execução manual lê `dev/.env`. Não assuma que um arquivo de ambiente serve automaticamente para os dois modos.

Esses pontos são observações do código/configuração presentes no repositório, não garantias sobre os ambientes implantados. Confirme com a equipe antes de alterar dados ou processos de deploy.
