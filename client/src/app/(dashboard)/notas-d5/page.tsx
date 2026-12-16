import { cookies } from "next/headers";

import { fetchData } from "@/actions/fetchData.action";
import { fetchFilters } from "@/actions/fetchFilters.action";
import { ErrorThrower } from "@/components/common/ErrorThrower";
import D5NotesMain from "@/components/d5Notes/d5NotesMain";
import { EmotionCacheProvider } from "@/theme/emotionCache";
import { Transform } from "@/utils/transform";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function D5NotesPage() {
  const cookieStore = await cookies();
  const cookieParams = cookieStore.get("d5NotesFilters")?.value;

  let params = cookieParams ? JSON.parse(cookieParams) : undefined;

  // Os filtros "extras" (Status D5 (SAP), datas, nota D5) ficam fora de
  // `selectedItems` e, antes, só eram aplicados quando o usuário clicava em
  // "Aplicar Filtros" — por isso o carregamento inicial da página (inclusive
  // vindo de um link com filtros já salvos no cookie) ignorava, por exemplo,
  // o Status D5 (SAP). Agora replicamos aqui o mesmo buildExtraParams() do
  // client (d5NotesFilters.tsx) para a busca inicial já vir filtrada certo.
  const extra = params?.extraFilters ?? {};
  const filtersValues: Record<string, string> = {
    ...Transform(params?.selectedItems || {}),
    page: "0",
  };
  if (extra.dataCriacaoInicial)
    filtersValues.dataCriacaoInicial = extra.dataCriacaoInicial;
  if (extra.dataCriacaoFinal)
    filtersValues.dataCriacaoFinal = extra.dataCriacaoFinal;
  if (extra.dataConclusaoInicial)
    filtersValues.dataConclusaoInicial = extra.dataConclusaoInicial;
  if (extra.dataConclusaoFinal)
    filtersValues.dataConclusaoFinal = extra.dataConclusaoFinal;
  if (extra.statusD5Sap) filtersValues.statusD5Sap = extra.statusD5Sap;
  if (extra.notaD5) filtersValues.notaD5 = extra.notaD5;

  const [filters, worksData] = await Promise.all([
    fetchFilters({
      regional: true,
      parceira: true,
      tipo: true,
      municipio: true,
      grupo: true,
      status: true,
      notaD5: true,
      ovnota: true,
    }),
    fetchData(
      `${process.env.NEXT_PUBLIC_API_URL}/notas-d5`,
      filtersValues,
      cookieStore.get("token")?.value,
      { cache: "no-store" },
    ),
  ]);

  if (!worksData.success) {
    return <ErrorThrower message={worksData.message} />;
  }

  const { data, token } = worksData;

  const columnMapping = {
    id: "ID",
    nota_d5: "Nota D5",
    obra: "Ov/Nota",
    ordemDiagrama: "Ordem/Diagrama",
    motivos: "Motivos D5",
    regional: "Regional",
    municipio: "Municipio",
    parceira: "Parceira",
    tipoObra: "Tipo",
    criado_em: "Criado em",
    conclusao_nota: "Data de conclusão",
    status: "Status D5 (SIGO)",
    status_sap: "Status D5 (SAP)",
    statusPrazo: "Status Prazo",
    tmAberto: "TM - Aberto",
    tmExecucao: "TM - Execução",
    moRetida: "MO Retida",
  };

  return (
    <EmotionCacheProvider>
      <D5NotesMain
        data={data.d5Notes}
        token={token}
        cookie="d5NotesFilters"
        columns={columnMapping}
        filtersData={filters}
        totals={data.totals}
      />
    </EmotionCacheProvider>
  );
}
