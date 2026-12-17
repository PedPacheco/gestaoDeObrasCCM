import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Complaint } from 'src/domain/entities/complaints/complaints.entity';
import {
  ComplaintsAndOmbudsmansOfficeService,
  todayIsoInSaoPaulo,
} from 'src/application/usecases/complaintsAndOmbudsmansOffice.service';

describe('ComplaintsAndOmbudsmansOfficeService', () => {
  const repository = { findAll: vi.fn() };
  let service: ComplaintsAndOmbudsmansOfficeService;

  beforeEach(() => {
    repository.findAll.mockReset();
    service = new ComplaintsAndOmbudsmansOfficeService(repository as never);
  });

  it('uses the Sao Paulo calendar date when converting the current time', () => {
    expect(todayIsoInSaoPaulo(new Date('2026-12-17T02:30:00.000Z'))).toBe(
      '2026-12-16',
    );
  });

  it('passes filters and the business date to the metrics calculator', async () => {
    const complaint = Complaint.restore({
      id: '1',
      note: 'N-1',
      contractor: 'Parceira',
      region: 'Norte',
      municipality: 'Cidade',
      status: 'Pendente Atendimento',
      complaintType: 'Tipo',
      rootCause: null,
      observation: null,
      outcomeLabel: null,
      recordTypeLabel: null,
      openedDate: '2026-12-01',
      completionDate: null,
      dueDate: '2026-12-10',
    });
    const filters = { idRegional: [3], idParceira: [8] };
    repository.findAll.mockResolvedValue([complaint]);

    const metrics = await service.getMetrics(
      filters,
      new Date('2026-12-17T02:30:00.000Z'),
    );

    expect(repository.findAll).toHaveBeenCalledWith(filters);
    expect(metrics.total).toBe(1);
    expect(metrics.pendentesForaPrazo).toBe(1);
  });

  it('propagates repository errors', async () => {
    const error = new Error('repository unavailable');
    repository.findAll.mockRejectedValue(error);

    await expect(service.getMetrics({})).rejects.toBe(error);
  });
});
