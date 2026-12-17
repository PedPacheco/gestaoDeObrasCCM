import { Complaint } from 'src/domain/entities/complaints/complaints.entity';
import { buildComplaintsMetrics } from 'src/domain/services/complaintsMetrics.calculator';

const complaint = (
  id: string,
  overrides: Partial<Parameters<typeof Complaint.restore>[0]> = {},
) =>
  Complaint.restore({
    id,
    note: `N-${id}`,
    contractor: 'Beta',
    region: 'Norte',
    municipality: 'Cidade',
    status: 'Pendente Atendimento',
    complaintType: 'Iluminação',
    rootCause: 'Rede',
    observation: null,
    outcomeLabel: null,
    recordTypeLabel: 'Reclamação',
    openedDate: '2026-12-01',
    completionDate: null,
    dueDate: '2026-12-05',
    ...overrides,
  });

describe('buildComplaintsMetrics', () => {
  it('returns zeroed KPIs and an eight-month calendar window for no rows', () => {
    const result = buildComplaintsMetrics([], '2026-12-15');

    expect(result).toMatchObject({
      total: 0,
      empreiteirasCount: 0,
      regionaisCount: 0,
      pendentes: 0,
      concluidas: 0,
      taxaConclusao: 0,
      pctDentroDoPrazo: 0,
      pctProcedencia: 0,
      statusCounts: [],
      empreiteiraTrends: [],
      cenarioAtual: [],
      motivosPendentes: [],
      notasPorResultado: { procedente: [], improcedente: [] },
    });
    expect(result.acumuladoPorMes.map(({ key }) => key)).toEqual([
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
  });

  it('aggregates KPIs, distributions, deadline states, reasons and outcome notes', () => {
    const rows = [
      complaint('1', {
        dueDate: '2026-12-05',
        rootCause: 'Rede',
        contractor: 'Beta',
      }),
      complaint('2', {
        status: 'Pendente Área',
        dueDate: '2026-12-20',
        rootCause: 'Iluminação',
        contractor: 'Alpha',
        region: 'Sul',
        outcomeLabel: 'Procedente',
      }),
      complaint('3', {
        status: 'Encerrado',
        dueDate: '2026-12-05',
        completionDate: '2026-12-06',
        outcomeLabel: 'Improcedente',
        recordTypeLabel: 'Ouvidoria',
        note: 'N-2',
      }),
      complaint('4', {
        status: 'Medida Transferida',
        dueDate: null,
        completionDate: '2026-12-10',
        outcomeLabel: 'Procedente',
        recordTypeLabel: 'Ouvidoria',
        note: 'N-10',
      }),
    ];

    const result = buildComplaintsMetrics(rows, '2026-12-15');

    expect(result).toMatchObject({
      total: 4,
      empreiteirasCount: 2,
      regionaisCount: 2,
      pendentes: 2,
      pendentesDentroPrazo: 1,
      pendentesForaPrazo: 1,
      pendentesSemVencimento: 0,
      concluidas: 2,
      taxaConclusao: 50,
      foraDoPrazo: 2,
      dentroDoPrazo: 1,
      semVencimento: 1,
      pctDentroDoPrazo: 33.3,
      procedentes: 2,
      improcedentes: 1,
      pctProcedencia: 66.7,
      reclamacoes: 2,
      ouvidorias: 2,
    });
    expect(result.statusCounts).toEqual(
      expect.arrayContaining([
        { name: 'Encerrado', value: 1 },
        { name: 'Medida Transferida', value: 1 },
        { name: 'Pendente Atendimento', value: 1 },
        { name: 'Pendente Área', value: 1 },
      ]),
    );
    expect(result.empreiteiraCounts).toEqual([
      { name: 'Beta', value: 3 },
      { name: 'Alpha', value: 1 },
    ]);
    expect(result.resultadoCounts).toEqual([
      { name: 'Procedente', value: 2 },
      { name: 'Improcedente', value: 1 },
      { name: 'Não definido', value: 1 },
    ]);
    expect(result.prazoCounts).toEqual([
      { name: 'Fora do prazo', value: 2 },
      { name: 'Dentro do prazo', value: 1 },
      { name: 'Sem vencimento', value: 1 },
    ]);
    expect(result.tipoRegistroCounts).toEqual([
      { name: 'Ouvidoria', value: 2 },
      { name: 'Reclamação', value: 2 },
    ]);
    expect(result.cenarioAtual).toEqual([
      { empreiteira: 'Alpha', dentroPrazo: 1, foraPrazo: 0, semVencimento: 0 },
      { empreiteira: 'Beta', dentroPrazo: 0, foraPrazo: 1, semVencimento: 0 },
    ]);
    expect(result.motivosPendentes).toEqual([
      {
        empreiteira: 'Alpha',
        itens: [{ motivo: 'Iluminação', count: 1 }],
      },
      { empreiteira: 'Beta', itens: [{ motivo: 'Rede', count: 1 }] },
    ]);
    expect(result.notasPorResultado).toEqual({
      procedente: [
        { id: '2', nota: 'N-2', empreiteira: 'Alpha', municipio: 'Cidade' },
        { id: '4', nota: 'N-10', empreiteira: 'Beta', municipio: 'Cidade' },
      ],
      improcedente: [
        { id: '3', nota: 'N-2', empreiteira: 'Beta', municipio: 'Cidade' },
      ],
    });
  });

  it('counts pending items without due dates and sorts tied reasons alphabetically', () => {
    const rows = [
      complaint('zeta', { dueDate: null, rootCause: 'Zeta' }),
      complaint('alfa', { dueDate: null, rootCause: 'Alfa' }),
    ];

    const result = buildComplaintsMetrics(rows, '2026-12-15');

    expect(result.cenarioAtual).toEqual([
      {
        empreiteira: 'Beta',
        dentroPrazo: 0,
        foraPrazo: 0,
        semVencimento: 2,
      },
    ]);
    expect(result.motivosPendentes).toEqual([
      {
        empreiteira: 'Beta',
        itens: [
          { motivo: 'Alfa', count: 1 },
          { motivo: 'Zeta', count: 1 },
        ],
      },
    ]);
  });

  it('carries backlog into the window, omits future months, and limits trends to visible months', () => {
    const rows = [
      complaint('old-open', {
        openedDate: '2026-01-03',
        dueDate: '2026-01-10',
        contractor: 'Antiga',
      }),
      complaint('old-closed', {
        openedDate: '2026-02-01',
        completionDate: '2026-03-01',
        status: 'Encerrado',
        dueDate: null,
      }),
      complaint('in-window', {
        openedDate: '2026-05-01',
        contractor: 'Atual',
      }),
      complaint('future', {
        openedDate: '2027-01-01',
        contractor: 'Futura',
      }),
    ];

    const result = buildComplaintsMetrics(rows, '2026-12-15');
    const may = result.acumuladoPorMes.find(({ key }) => key === '2026-05');

    expect(may).toMatchObject({
      Entradas: 1,
      Encerradas: 0,
      Passivos: 2,
      ForaPrazo: 1,
    });
    expect(
      result.empreiteiraTrends.map(({ empreiteira }) => empreiteira),
    ).toEqual(['Atual']);
    expect(result.acumuladoPorMes.at(-1)?.Entradas).toBe(0);
  });

  it('omits unassigned rows from contractor breakdowns and caps contractor counts at ten', () => {
    const assigned = Array.from({ length: 11 }, (_, index) =>
      complaint(`assigned-${index}`, {
        contractor: `Parceira ${String(index + 1).padStart(2, '0')}`,
      }),
    );
    const unassigned = complaint('unassigned', {
      contractor: '',
      openedDate: null,
      dueDate: null,
    });
    const closedBeforeWindow = complaint('closed-old', {
      contractor: '',
      status: 'Encerrado',
      openedDate: null,
      completionDate: '2026-03-01',
    });

    const result = buildComplaintsMetrics(
      [...assigned, unassigned, closedBeforeWindow],
      '2026-12-15',
    );

    expect(result.empreiteirasCount).toBe(11);
    expect(result.empreiteiraCounts).toHaveLength(10);
    expect(result.empreiteiraTrends).toHaveLength(11);
    expect(result.cenarioAtual).toHaveLength(11);
    expect(result.motivosPendentes).toHaveLength(11);
    expect(result.acumuladoPorMes[0].Passivos).toBe(0);
    expect(result.acumuladoPorMes.at(-1)?.Passivos).toBe(10);
  });
});
