# SIGO — Sistema Integrado de Gestão de Obras

Aplicação web para apoiar o acompanhamento e a gestão do ciclo de obras: consulta de carteira e execução, programação, viabilidade, metas, serviços, capacidade e relatórios. O sistema reúne uma interface de operação, uma API de domínio e persistência em PostgreSQL.

> Repositório apresentado como portfólio técnico. A aplicação integra fluxos e dados de negócio; para executá-la, é necessário configurar acesso autorizado ao banco e aos serviços utilizados pelo ambiente.

## Visão geral

```mermaid
flowchart LR
    U[Usuário] --> W[Frontend Next.js]
    W -->|HTTP + JWT| A[API NestJS]
    W <-->|Socket.IO: progresso CAPEX| A
    A --> P[(PostgreSQL)]
    A --> F[Arquivos de importação e documentos]
    M[Prometheus] -->|/metrics| A
    M -->|/api/metrics| W
    G[Grafana] --> M
```

### Principais áreas funcionais

- **Obras:** consultas de obras gerais, carteira, executadas e detalhes.
- **Programação e execução:** programação por data, resumos, acompanhamento, relatórios de execução e notas D5.
- **Viabilidade e serviços:** análise/aprovação de viabilidade, serviços, materiais e documentação.
- **Planejamento:** metas, capacidade de execução, forecast e recursos de contingência.
- **Dados de apoio e operação:** bases auxiliares, restrições, equipamentos/mapa, gestão de usuários e exportações.
- **Avança Parceiro:** indicadores e fluxos voltados ao acompanhamento de parceiros.

## Tecnologias

| Camada | Tecnologias |
| --- | --- |
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS, Material UI |
| Backend | NestJS 12, Node.js, TypeScript |
| Persistência | PostgreSQL, Prisma |
| Tempo real | Socket.IO |
| Qualidade | Vitest, Testing Library, ESLint |
| Observabilidade | Prometheus, Grafana, métricas da aplicação |

## Estrutura do repositório

```text
client/       Interface Next.js, rotas, componentes e testes
dev/          API NestJS, regras de negócio, Prisma e testes
monitoring/   Configurações de Prometheus e Grafana
docs/         Guia de arquitetura, fluxos e desenvolvimento
```

O guia para onboarding está em [`docs/guia-desenvolvedor.md`](docs/guia-desenvolvedor.md). Cada serviço também possui um README específico: [`client/README.md`](client/README.md) e [`dev/README.md`](dev/README.md).

## Requisitos para desenvolvimento

- Node.js e npm (o CI usa Node.js 24; as imagens Docker usam Node.js 20).
- PostgreSQL acessível e variáveis de ambiente fornecidas pelo responsável pelo ambiente.
- Acesso a dados e credenciais autorizados para o ambiente desejado.

### Executar localmente

Instale dependências e gere o cliente Prisma:

```bash
cd dev
npm ci
npx prisma generate --schema=src/infra/prisma/schema.prisma
npm run start:dev
```

Em outro terminal, inicie o frontend:

```bash
cd client
npm ci
npm run dev
```

O frontend inicia em `http://localhost:3000`. A API lê `dev/.env` ao ser executada a partir de `dev/`; o frontend precisa de `NEXT_PUBLIC_API_URL` apontando para a API. Consulte a [configuração de ambiente](docs/guia-desenvolvedor.md#configuração-de-ambiente) antes de iniciar os serviços.

> O arquivo `docker-compose.dev.yml` precisa de ajuste antes de ser usado: declara `app-network` no frontend, mas essa rede não está definida no arquivo. Consulte a seção de ambiente no guia.

## Testes e build

```bash
# Backend
cd dev
npm run test
npm run build

# Frontend
cd client
npm run test -- --run
npm run build
```

O workflow de produção executa lint, testes e build do backend e lint/build do frontend. O teste unitário do frontend está disponível no pacote, mas não consta nesse workflow.

## Observabilidade

A API expõe `GET /health/live`, `GET /health/ready` e `GET /metrics`. O frontend expõe `GET /api/metrics`. Configure acesso de Prometheus com `METRICS_TOKEN`; mantenha o token fora do repositório. As instruções e limites das métricas estão no [guia de desenvolvimento](docs/guia-desenvolvedor.md#observabilidade).

## Documentação e colaboração

Para entender as camadas, os fluxos de autenticação e negócio, o modelo de dados, upload, testes e procedimentos de desenvolvimento, comece pelo [`guia do desenvolvedor`](docs/guia-desenvolvedor.md).
