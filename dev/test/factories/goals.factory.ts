import { GoalGroupedResponse, GoalMonth } from 'src/application/types';

export const makeGoalMonth = (meta = 0, prog = 0, real = 0): GoalMonth => ({
  meta,
  prog,
  real,
});

export function makeGoal(
  overrides: Partial<GoalGroupedResponse> = {},
): GoalGroupedResponse {
  return {
    id_tipo: 15,
    id_parceira: 7,
    id_regional: 1,
    tipo_obra: 'MELHORIA OPERATIVA',
    turma: 'ENGELMIG',
    regional: 'São José dos Campos',
    anocalc: 2024,
    carteira: 0.78803,
    jan: makeGoalMonth(1.82, 0, 0.6072),
    fev: makeGoalMonth(1.52, 0, 2.16165),
    mar: makeGoalMonth(1.85, 0, 0.4391),
    abr: makeGoalMonth(1.85, 0, 4.62556),
    mai: makeGoalMonth(1.85, 0, 0.573),
    jun: makeGoalMonth(1.85, 0, 1.756),
    jul: makeGoalMonth(2.35, 0, 1.783),
    ago: makeGoalMonth(2.35, 7.93593),
    set: makeGoalMonth(2.35),
    out: makeGoalMonth(2.35),
    nov: makeGoalMonth(2.35),
    dez: makeGoalMonth(2.35),
    ...overrides,
  };
}
