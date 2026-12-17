import {
  Complaint,
  type ComplaintProps,
} from 'src/domain/entities/complaints/complaints.entity';

const makeComplaint = (overrides: Partial<ComplaintProps> = {}) =>
  Complaint.restore({
    id: '1',
    note: ' N-10 ',
    contractor: ' Parceira ',
    region: ' Norte ',
    municipality: ' Cidade ',
    status: ' Pendente Atendimento ',
    complaintType: ' Tipo ',
    rootCause: null,
    observation: null,
    outcomeLabel: null,
    recordTypeLabel: null,
    openedDate: null,
    completionDate: null,
    dueDate: null,
    ...overrides,
  });

describe('Complaint', () => {
  it('cleans display fields and exposes fallback values', () => {
    const complaint = makeComplaint({
      note: '  ',
      contractor: '',
      region: '  ',
      municipality: '',
      status: '   ',
      complaintType: ' ',
      rootCause: '  ',
      observation: '  Observação  ',
    });

    expect(complaint.note).toBe('');
    expect(complaint.contractor).toBe('');
    expect(complaint.region).toBe('');
    expect(complaint.municipality).toBe('');
    expect(complaint.status).toBe('');
    expect(complaint.complaintType).toBe('');
    expect(complaint.rootCause).toBeNull();
    expect(complaint.observation).toBe('Observação');
    expect(complaint.reason).toBe('Observação');
    expect(makeComplaint({ observation: null }).reason).toBe('Tipo');
    expect(makeComplaint({ complaintType: '' }).reason).toBe(
      'Não especificado',
    );
  });

  it.each([
    ['PENDENTE ÁREA', true, false],
    ['Pendente Obra', true, false],
    ['ENCERRADO', false, true],
    ['Medida Transferida', false, true],
    ['Em andamento', false, false],
  ])('normalizes status "%s"', (status, pending, concluded) => {
    const complaint = makeComplaint({ status });

    expect(complaint.isPending).toBe(pending);
    expect(complaint.isConcluded).toBe(concluded);
  });

  it.each([
    ['Improcedente por falta de evidência', 'dismissed'],
    ['Procedente', 'upheld'],
    ['Sem decisão', 'undefined'],
  ] as const)('maps outcome "%s"', (outcomeLabel, expected) => {
    expect(makeComplaint({ outcomeLabel }).outcome).toBe(expected);
  });

  it.each([
    ['Ouvidoria formal', 'ombudsman'],
    ['Reclamação recebida', 'complaint'],
    ['Outro', 'undefined'],
  ] as const)('maps record type "%s"', (recordTypeLabel, expected) => {
    expect(makeComplaint({ recordTypeLabel }).recordType).toBe(expected);
  });

  it('derives month keys and handles missing dates', () => {
    const complaint = makeComplaint({
      openedDate: '2026-04-15',
      completionDate: '2026-05-01',
    });

    expect(complaint.openedMonth).toBe('2026-04');
    expect(complaint.completionMonth).toBe('2026-05');
    expect(makeComplaint().openedMonth).toBeNull();
    expect(makeComplaint().completionMonth).toBeNull();
  });

  it('uses the completion date to classify due dates and handles no due date', () => {
    expect(
      makeComplaint({ dueDate: '2026-04-10', completionDate: '2026-04-10' })
        .deadlineState('2026-04-20'),
    ).toBe('onTime');
    expect(
      makeComplaint({ dueDate: '2026-04-10', completionDate: '2026-04-11' })
        .isOverdue('2026-04-01'),
    ).toBe(true);
    expect(
      makeComplaint({ dueDate: '2026-04-10' }).deadlineState('2026-04-11'),
    ).toBe('overdue');
    expect(makeComplaint().deadlineState('2026-04-11')).toBe('noDueDate');
  });
});
