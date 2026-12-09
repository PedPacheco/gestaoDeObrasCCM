// Ajuste os caminhos dos imports ao local onde os tipos estão definidos
import type {
  GetWorksInPorfolioItem,
  GetWorksInPortfolioOutput,
  GetWorksInPortfolioTotals,
} from 'src/application/types';
import type {
  CompletedWorkItem,
  CompletedWorksRepositoryResponse,
  CompletedWorkTotals,
} from 'src/domain/types';

const sum = <T>(items: T[], pick: (item: T) => number): number =>
  items.reduce((acc, item) => acc + pick(item), 0);

// ─────────────────────────────────────────────
// Obras executadas (concluídas)
// ─────────────────────────────────────────────

export function makeCompletedWorkItem(
  overrides: Partial<CompletedWorkItem> = {},
): CompletedWorkItem {
  return {
    id: 1,
    ovnota: '300012345',
    ordemdiagrama: '100045678',
    ordem_dca: '200011111',
    ordem_dcd: '200022222',
    ordem_dcim: '200033333',
    ordem_dcdm: '200044444',
    status_ov_sap: 5,
    pep: 'BR-SP-2024-0001',
    executado: 100,
    mun: 'SÃO JOSÉ DOS CAMPOS',
    atraso: 0,
    data_conclusao: new Date('2024-10-02T00:00:00.000Z'),
    tipo_obra: 'EXPANSÃO',
    qtde_planejada: 10,
    qtde_pend: 0,
    circuito: 'SJC-01',
    mo_planejada: 15000,
    turma: 'ELETROREDE',
    status: 'CONCLUÍDA',
    conjunto: 'SÃO JOSÉ DOS CAMPOS',
    abrev_regional: 'VPA',
    observ_obra: null,
    ano_plan: 2024,
    ...overrides,
  };
}

/**
 * O CompletedWorkItem não tem `mo_exec`. Por isso, o total executado
 * é calculado como mo_planejada × executado (%).
 * Se a regra real for outra, passe `totals` com o valor correto.
 */
export function makeCompletedWorksResponse(
  works: CompletedWorkItem[] = [makeCompletedWorkItem()],
  totals: Partial<CompletedWorkTotals> = {},
): CompletedWorksRepositoryResponse {
  return {
    works,
    totals: {
      total_obras: works.length,
      total_mo_planejada: sum(works, (w) => w.mo_planejada),
      total_mo_exec: sum(works, (w) => (w.mo_planejada * w.executado) / 100),
      total_qtde_planejada: sum(works, (w) => w.qtde_planejada),
      total_qtde_pend: sum(works, (w) => w.qtde_pend),
      ...totals,
    },
  };
}

export const mockCompletedWorks = makeCompletedWorksResponse([
  makeCompletedWorkItem(),
  makeCompletedWorkItem({
    id: 2,
    ovnota: '300012346',
    executado: 80,
    atraso: 5,
    data_conclusao: new Date('2024-10-15T00:00:00.000Z'),
    tipo_obra: 'MELHORIA',
    qtde_planejada: 20,
    qtde_pend: 4,
    circuito: 'TAU-03',
    mo_planejada: 25000,
    turma: 'MONTELBRAS',
    mun: 'TAUBATÉ',
    conjunto: 'TAUBATÉ',
    observ_obra: 'Pendência de material',
  }),
]);

// ─────────────────────────────────────────────
// Obras em carteira
// ─────────────────────────────────────────────

export function makeWorkInPortfolioItem(
  overrides: Partial<GetWorksInPorfolioItem> = {},
): GetWorksInPorfolioItem {
  return {
    id: 1,
    ovnota: '300054321',
    ordem_principal: '100098765',
    ordem_dca: '200055555',
    ordem_dcd: '200066666',
    ordem_dcim: '200077777',
    ordem_dcdm: '200088888',
    status_ov_sap: 3,
    pep: 'BR-SP-2024-0100',
    executado: 40,
    mun: 'SÃO JOSÉ DOS CAMPOS',
    prazo: 30,
    prazo_fim: 15,
    tipo_obra: 'EXPANSÃO',
    id_grupo: 1,
    qtde_planejada: 10,
    contagem_ocorrencias: 2,
    total_prog: 8000,
    total_exec: 6000,
    total_pend: 2000,
    total_equipe_lm: 2,
    total_equipe_lv: 1,
    total_equipe_reg: 0,
    qtde_pend: 6,
    circuito: 'SJC-01',
    mo_planejada: 15000,
    mo_exec: 6000,
    mo_pend: 9000,
    id_status: 2,
    status: 'EM EXECUÇÃO',
    conjunto: 'SÃO JOSÉ DOS CAMPOS',
    abrev_regional: 'VPA',
    data_empreitamento: new Date('2024-09-01T00:00:00.000Z'),
    empreendimento: 'PLANO DE OBRAS 2024',
    turma: 'ELETROREDE',
    ano_plan: 2024,
    status_prazo: 'NO PRAZO',
    encontrado: true,
    ...overrides,
  };
}

export function makeWorksInPortfolioOutput(
  works: GetWorksInPorfolioItem[] = [makeWorkInPortfolioItem()],
  totals: Partial<GetWorksInPortfolioTotals> = {},
): GetWorksInPortfolioOutput {
  return {
    works,
    totals: {
      total_obras: works.length,
      total_mo_planejada: sum(works, (w) => w.mo_planejada),
      total_mo_exec: sum(works, (w) => w.mo_exec),
      total_mo_pend: sum(works, (w) => w.mo_pend),
      total_qtde_planejada: sum(works, (w) => w.qtde_planejada),
      total_qtde_pend: sum(works, (w) => w.qtde_pend),
      ...totals,
    },
  };
}

export const mockWorksInPortfolio = makeWorksInPortfolioOutput([
  makeWorkInPortfolioItem(),
  makeWorkInPortfolioItem({
    id: 2,
    ovnota: '300054322',
    executado: 0,
    mun: 'TAUBATÉ',
    prazo: 10,
    prazo_fim: -5,
    tipo_obra: 'MELHORIA',
    id_grupo: 2,
    qtde_planejada: 20,
    contagem_ocorrencias: 0,
    total_prog: 0,
    total_exec: 0,
    total_pend: 0,
    total_equipe_lm: 0,
    total_equipe_lv: 0,
    total_equipe_reg: 0,
    qtde_pend: 20,
    circuito: 'TAU-03',
    mo_planejada: 25000,
    mo_exec: 0,
    mo_pend: 25000,
    id_status: 1,
    status: 'AGUARDANDO PROGRAMAÇÃO',
    conjunto: 'TAUBATÉ',
    turma: 'MONTELBRAS',
    status_prazo: 'ATRASADA',
    encontrado: false,
  }),
]);
