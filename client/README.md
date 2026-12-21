This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Observabilidade com Prometheus

O client expõe métricas Prometheus em `GET /api/metrics`. Configure `METRICS_TOKEN`
no ambiente do Next.js e crie um arquivo de credenciais contendo somente esse
token (sem o prefixo `Bearer`). O Prometheus deve usar esse arquivo em
`authorization.credentials_file` e coletar `http://127.0.0.1:3000/api/metrics`.
O job `sigo-web` em `monitoring/prometheus/prometheus.yml` já aponta para esse
endereço local.

O endpoint coleta métricas do processo Node.js, duração e resultado das chamadas
server-side à API feitas por `fetchData` e `serverApi`, Web Vitals (LCP, INP, FCP,
TTFB e CLS), erros JavaScript e eventos de conectividade enviados pelo navegador. As medições de
Web Vitals e eventos de navegador são agregadas em memória no processo Next.js;
elas reiniciam junto com o processo e não identificam usuários.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/deployment) for more details.
