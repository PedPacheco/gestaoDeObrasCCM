# API SIGO

API REST em NestJS e TypeScript. A aplicação é organizada por módulos de interface, casos de uso, domínio e infraestrutura. O PostgreSQL é acessado com Prisma e o adapter `pg`; o Socket.IO fornece progresso em tempo real para operações de CAPEX.

## Desenvolvimento

```bash
npm ci
npx prisma generate --schema=src/infra/prisma/schema.prisma
npm run start:dev
```

Configure as variáveis necessárias em `dev/.env`, incluindo conexão ao PostgreSQL e `DB_SCHEMA`. O `PrismaService` exige `DATABASE_URL`; o provedor de schema exige `DB_SCHEMA`.

## Comandos

```bash
npm run build
npm run start:prod
npm run test
npm run test:e2e
npm run test:cov
npm run lint
```

Os testes estão em `test/` e usam Vitest. Atenção: o script `lint` executa ESLint com `--fix`, podendo alterar arquivos.

## Camadas

- `src/interface`: módulos NestJS, controllers, DTOs, gateways e schedulers.
- `src/application`: casos de uso, orquestração e mapeadores.
- `src/domain`: entidades, contratos, tipos e regras de domínio.
- `src/infra`: Prisma, repositórios, arquivos, planilhas, cache e observabilidade.
- `src/core` e `src/shared`: infraestrutura transversal, guards, pipes, erros e configuração.

O [`guia do desenvolvedor`](../docs/guia-desenvolvedor.md) descreve fluxos, configuração, dados, testes e integração com o frontend.
