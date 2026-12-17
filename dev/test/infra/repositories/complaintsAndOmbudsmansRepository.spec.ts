import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ComplaintsAndOmbudsmansOfficeRepository } from 'src/infra/repositories/complaintsAndOmbudsmansRepository';

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 12,
  nota: 'N-12',
  status: 'Pendente Atendimento',
  tipo_reclamacao: 'Iluminação',
  causa_raiz: 'Rede',
  observacao: null,
  procedente_improcedente: 'Procedente',
  reclamacao_ou_ouvidoria: 'Ouvidoria',
  data_abertura: new Date('2026-04-03T00:00:00.000Z'),
  data_vencimento: new Date('2026-04-10T00:00:00.000Z'),
  data_conclusao: null,
  municipios: {
    municipio: 'Campinas',
    regionais: { regional: 'Leste' },
  },
  turmas: { turma: 'Parceira A' },
  ...overrides,
});

describe('ComplaintsAndOmbudsmansOfficeRepository', () => {
  const findMany = vi.fn();
  let repository: ComplaintsAndOmbudsmansOfficeRepository;

  beforeEach(() => {
    findMany.mockReset().mockResolvedValue([row()]);
    repository = new ComplaintsAndOmbudsmansOfficeRepository({
      reclamacoes_ouvidoria: { findMany },
    } as never);
  });

  it('applies only the non-empty regional, municipality and partner filters', async () => {
    await repository.findAll({
      idRegional: [2, 4],
      idMunicipio: [],
      idParceira: [9],
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          municipios: { id_regional: { in: [2, 4] } },
          id_parceira: { in: [9] },
        },
        select: expect.objectContaining({
          id: true,
          municipios: {
            select: {
              municipio: true,
              regionais: { select: { regional: true } },
            },
          },
        }),
      }),
    );
  });

  it('applies the municipality filter when it has ids', async () => {
    await repository.findAll({ idMunicipio: [6, 8] });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id_municipio: { in: [6, 8] } },
      }),
    );
  });

  it('returns all rows when no filters are provided', async () => {
    await repository.findAll({});

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {}, select: expect.any(Object) }),
    );
  });

  it('maps database columns and nullable timestamps into the complaint entity', async () => {
    findMany.mockResolvedValue([
      row({
        data_conclusao: new Date('2026-04-11T00:00:00.000Z'),
        causa_raiz: null,
        observacao: '  Aguardando vistoria  ',
      }),
    ]);

    const [complaint] = await repository.findAll({});

    expect(complaint).toMatchObject({
      id: '12',
      note: 'N-12',
      contractor: 'Parceira A',
      region: 'Leste',
      municipality: 'Campinas',
      status: 'Pendente Atendimento',
      complaintType: 'Iluminação',
      rootCause: null,
      observation: 'Aguardando vistoria',
      outcomeLabel: 'Procedente',
      openedDate: '2026-04-03',
      dueDate: '2026-04-10',
      completionDate: '2026-04-11',
      outcome: 'upheld',
      recordType: 'ombudsman',
    });
  });

  it('maps missing date values to null', async () => {
    findMany.mockResolvedValue([
      row({
        data_abertura: null,
        data_vencimento: null,
        data_conclusao: null,
      }),
    ]);

    const [complaint] = await repository.findAll({});

    expect(complaint.openedDate).toBeNull();
    expect(complaint.dueDate).toBeNull();
    expect(complaint.completionDate).toBeNull();
  });
});
