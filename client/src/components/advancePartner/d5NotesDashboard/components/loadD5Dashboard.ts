import { fetchData } from "@/actions/fetchData.action";
import { D5DashboardData, D5DashboardResult } from "../types/d5NotesDashboard";

// CONFIRMAR: use a mesma rota que o hook/página atual chama
const ENDPOINT = `${process.env.NEXT_PUBLIC_API_URL}/notas-d5/dashboard`;

export async function loadD5Dashboard(
  token: string,
  params?: Record<string, string[]>,
): Promise<D5DashboardResult> {
  try {
    const res = await fetchData<D5DashboardData>(ENDPOINT, params, token, {
      cache: "no-store",
    });
    if (!res.success) {
      console.error("[d5-dashboard] erro ao carregar métricas:", res.message);
      return { ok: false, error: res.message ?? "Erro ao buscar dados" };
    }
    return { ok: true, data: res.data };
  } catch (error) {
    console.error("[d5-dashboard] falha no pedido:", error);
    return { ok: false, error: "Erro ao buscar dados" };
  }
}
