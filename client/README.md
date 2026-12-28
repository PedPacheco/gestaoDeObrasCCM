# Frontend SIGO

Aplicação web do SIGO, construída com Next.js 15, React 19 e TypeScript. As páginas ficam no App Router em `src/app`; componentes reutilizáveis, ações, hooks e integrações estão organizados em `src/components`, `src/actions`, `src/hooks` e `src/lib`.

## Desenvolvimento

```bash
npm ci
npm run dev
```

Defina `NEXT_PUBLIC_API_URL` para a URL acessível da API. Para execução local, o padrão usado pelo projeto é `http://localhost:8080`. As rotas de API Next.js e o middleware de sessão estão em `src/app/api` e `src/middleware.ts`.

## Comandos

```bash
npm run build
npm run start
npm run lint
npm run test -- --run
npm run test:coverage
```

Os testes usam Vitest, Testing Library e jsdom, com arquivos em `test/`. O script de lint existente usa `next lint`.

## Integração e documentação

As chamadas autenticadas à API são feitas por ações e utilitários server-side; o navegador também acessa endpoints específicos do Next e, em fluxos selecionados, o backend diretamente. O Next configura um rewrite `/backend/:path*` via `BACKEND_URL`.

Para configuração de ambiente, autenticação, mapa de rotas e fluxos entre os serviços, consulte o [`guia do desenvolvedor`](../docs/guia-desenvolvedor.md).
