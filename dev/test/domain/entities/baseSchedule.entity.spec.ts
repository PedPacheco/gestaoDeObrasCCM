import {
  BaseSchedule,
  BaseScheduleProps,
} from 'src/domain/entities/schedules/baseSchedule.entity';
import { describe, expect, it } from 'vitest';
// ⚠ Ajuste o caminho ao seu projeto

// ─── Subclasse concreta apenas para testes ────────────────────────────
class TestSchedule extends BaseSchedule {
  /** Número de vezes que o hook foi chamado. */
  public specificCalls = 0;
  /** Se definido, o hook lança este erro (simula uma regra da subclasse). */
  public specificError?: Error;

  constructor(props: BaseScheduleProps) {
    super(props);
  }

  protected validateSpecific(): void {
    this.specificCalls++;
    if (this.specificError) throw this.specificError;
  }

  public validateForTest(): void {
    this.validate();
  }

  public getDocumentRuleForTest() {
    return this.getDocumentRule();
  }

  public basePropsForTest(): BaseScheduleProps {
    return this.baseProps();
  }
}

// ─── Fixtures ─────────────────────────────────────────────────────────
const makeProps = (
  overrides: Partial<BaseScheduleProps> = {},
): BaseScheduleProps => ({
  dataProg: new Date('2026-01-15T10:00:00.000Z'),
  prog: 50,
  rejected: false,
  ...overrides,
});

const makeSchedule = (
  overrides: Partial<BaseScheduleProps> = {},
): TestSchedule => new TestSchedule(makeProps(overrides));

const VALID_DP_AND_BRA = '12345678-123456789121';
const LEGACY_NUM_DP = '0'.repeat(24);

const DP_FORMAT_ERROR = 'Número do DP deve conter exatamente 8 dígitos';
const BRA_FORMAT_ERROR = 'Número do BRA deve conter no mínimo 12 caracteres';
const DP_MISSING = 'Falta inserir número do DP';
const BRA_MISSING = 'Falta inserir número do BRA';
/** Regex para não depender da lista exata de separadores na mensagem. */
const DP_AND_BRA_MISSING = /exige o DP e o BRA/;

// ─── Suite ────────────────────────────────────────────────────────────
describe('BaseSchedule', () => {
  // ─── Construção e baseProps ─────────────────────────────────────────
  describe('construção e baseProps', () => {
    it('deve copiar as propriedades fornecidas', () => {
      const dataProg = new Date('2026-02-01T09:00:00.000Z');
      const schedule = makeSchedule({
        dataProg,
        prog: 75,
        id: 123,
        exec: 50,
        serviceType: 'dp',
        numDp: '12345678',
        rejected: true,
      });

      expect(schedule.dataProg).toBe(dataProg);
      expect(schedule.prog).toBe(75);
      expect(schedule.id).toBe(123);
      expect(schedule.exec).toBe(50);
      expect(schedule.serviceType).toBe('dp');
      expect(schedule.numDp).toBe('12345678');
      expect(schedule.rejected).toBe(true);
    });

    it('deve aplicar os valores predefinidos às propriedades opcionais', () => {
      const schedule = makeSchedule();

      expect(schedule.lmTeam).toBe(0);
      expect(schedule.regulTeam).toBe(0);
      expect(schedule.lvTeam).toBe(0);
      expect(schedule.temporaryKey).toBe(false);
      expect(schedule.idTechnical).toBe(1);
      expect(schedule.idExecutionRestriction).toBe(1);
      expect(schedule.rejected).toBe(false);
    });

    it('deve devolver as propriedades com os valores predefinidos aplicados', () => {
      const props = makeProps({
        id: 10,
        exec: 80,
        serviceType: 'lv',
        numDp: 'BRA-123456789',
        responsibility: 'Equipa técnica',
      });
      const schedule = makeSchedule(props);

      expect(schedule.basePropsForTest()).toEqual({
        ...props,
        lmTeam: 0,
        regulTeam: 0,
        lvTeam: 0,
        temporaryKey: false,
        idTechnical: 1,
        idExecutionRestriction: 1,
      });
    });

    it('deve preservar o valor DP + BRA em baseProps', () => {
      const schedule = makeSchedule({
        serviceType: 'dp + lv',
        numDp: VALID_DP_AND_BRA,
      });

      expect(schedule.basePropsForTest()).toMatchObject({
        serviceType: 'dp + lv',
        numDp: VALID_DP_AND_BRA,
      });
    });

    it('deve permitir reconstruir uma instância equivalente a partir de baseProps', () => {
      const original = makeSchedule({
        id: 5,
        exec: 30,
        serviceType: 'dp + lv',
        numDp: VALID_DP_AND_BRA,
        lvTeam: 2,
        temporaryKey: true,
      });

      const copy = makeSchedule(original.basePropsForTest());

      expect(copy).toEqual(original);
    });

    // Contrato de que o WorkSchedule.restore depende
    it('não deve validar na construção (só quando validate() é chamado)', () => {
      expect(() =>
        makeSchedule({
          prog: 150,
          serviceType: 'dp + lv',
          numDp: LEGACY_NUM_DP,
        }),
      ).not.toThrow();
    });
  });

  // ─── Template method ────────────────────────────────────────────────
  describe('validate() — template method', () => {
    it('deve chamar validateSpecific() uma vez por validação', () => {
      const schedule = makeSchedule();

      schedule.validateForTest();

      expect(schedule.specificCalls).toBe(1);
    });

    it('deve aplicar as regras comuns antes das regras da subclasse', () => {
      const schedule = makeSchedule({ prog: -1 });
      schedule.specificError = new Error('regra específica');

      expect(() => schedule.validateForTest()).toThrow(
        'Programado deve estar entre 0 e 100',
      );
      expect(schedule.specificCalls).toBe(0);
    });

    it('deve aplicar as regras da subclasse antes do formato do DP/BRA', () => {
      const schedule = makeSchedule({ serviceType: 'dp', numDp: '123' });
      schedule.specificError = new Error('regra específica');

      expect(() => schedule.validateForTest()).toThrow('regra específica');
    });
  });

  // ─── getDocumentRule ────────────────────────────────────────────────
  describe('getDocumentRule', () => {
    it.each([
      ['dp', 'DP'],
      ['regularização', null],
      ['desativação rd', null],
      ['lv', 'BRA'],
      ['lv + obra livre', 'BRA'],
      ['dp + lv', 'DP_AND_BRA'],
    ] as const)(
      'deve devolver para o tipo de serviço "%s" a regra %s',
      (serviceType, expectedRule) => {
        const schedule = makeSchedule({ serviceType });
        expect(schedule.getDocumentRuleForTest()).toBe(expectedRule);
      },
    );

    it('deve normalizar maiúsculas e espaços extra no tipo de serviço', () => {
      const schedule = makeSchedule({ serviceType: ' DP +  LV ' });
      expect(schedule.getDocumentRuleForTest()).toBe('DP_AND_BRA');
    });

    it.each([undefined, '', 'outro serviço'])(
      'deve devolver null para um tipo de serviço não abrangido: %s',
      (serviceType) => {
        const schedule = makeSchedule({ serviceType });
        expect(schedule.getDocumentRuleForTest()).toBeNull();
      },
    );
  });

  // ─── validate(): regras comuns ──────────────────────────────────────
  describe('validate()', () => {
    it('deve aceitar prog nos limites permitidos', () => {
      expect(() => makeSchedule({ prog: 0 }).validateForTest()).not.toThrow();
      expect(() => makeSchedule({ prog: 100 }).validateForTest()).not.toThrow();
    });

    it.each([-1, 101])('deve rejeitar prog fora do intervalo: %i', (prog) => {
      expect(() => makeSchedule({ prog }).validateForTest()).toThrow(
        'Programado deve estar entre 0 e 100',
      );
    });

    it('deve aceitar exec nos limites permitidos', () => {
      expect(() => makeSchedule({ exec: 0 }).validateForTest()).not.toThrow();
      expect(() => makeSchedule({ exec: 100 }).validateForTest()).not.toThrow();
    });

    it.each([-1, 101])('deve rejeitar exec fora do intervalo: %i', (exec) => {
      expect(() => makeSchedule({ exec }).validateForTest()).toThrow(
        'Executado deve estar entre 0 e 100',
      );
    });

    it('deve aceitar quando exec não está definido', () => {
      expect(() =>
        makeSchedule({ exec: undefined }).validateForTest(),
      ).not.toThrow();
    });

    it('deve aceitar horários em que o fim é posterior ao início', () => {
      expect(() =>
        makeSchedule({
          startTime: new Date('2026-01-15T10:00:00.000Z'),
          finishTime: new Date('2026-01-15T11:00:00.000Z'),
        }).validateForTest(),
      ).not.toThrow();
    });

    it('deve rejeitar quando o fim é igual ao início', () => {
      const time = new Date('2026-01-15T10:00:00.000Z');
      expect(() =>
        makeSchedule({ startTime: time, finishTime: time }).validateForTest(),
      ).toThrow('Horário de fim deve ser posterior ao início');
    });

    it('deve rejeitar quando o fim é anterior ao início', () => {
      expect(() =>
        makeSchedule({
          startTime: new Date('2026-01-15T11:00:00.000Z'),
          finishTime: new Date('2026-01-15T10:00:00.000Z'),
        }).validateForTest(),
      ).toThrow('Horário de fim deve ser posterior ao início');
    });

    it('deve rejeitar mais de 8 caracteres para um tipo sem BRA', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp',
          numDp: '123456789',
        }).validateForTest(),
      ).toThrow(DP_FORMAT_ERROR);
    });

    it('deve permitir mais de 8 caracteres para um serviço BRA', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'lv',
          numDp: 'BRA-123456789',
        }).validateForTest(),
      ).not.toThrow();
    });

    it('deve aceitar DP e BRA juntos para "dp + lv"', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: VALID_DP_AND_BRA,
        }).validateForTest(),
      ).not.toThrow();
    });

    it('não deve tornar o número obrigatório durante validate()', () => {
      expect(() =>
        makeSchedule({ serviceType: 'dp', numDp: undefined }).validateForTest(),
      ).not.toThrow();
      expect(() =>
        makeSchedule({ serviceType: 'lv', numDp: undefined }).validateForTest(),
      ).not.toThrow();
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: undefined,
        }).validateForTest(),
      ).not.toThrow();
    });
  });

  // ─── validateDpFormat() ─────────────────────────────────────────────
  describe('validateDpFormat()', () => {
    // DP
    it('deve aceitar DP com exatamente 8 dígitos', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp',
          numDp: '12345678',
        }).validateForTest(),
      ).not.toThrow();
    });

    it('deve rejeitar DP com caracteres não numéricos', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp',
          numDp: '1234AB78',
        }).validateForTest(),
      ).toThrow(DP_FORMAT_ERROR);
    });

    it('deve rejeitar DP com menos de 8 dígitos', () => {
      expect(() =>
        makeSchedule({ serviceType: 'dp', numDp: '1234567' }).validateForTest(),
      ).toThrow(DP_FORMAT_ERROR);
    });

    // BRA
    it('deve aceitar BRA com pelo menos 12 caracteres', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'lv',
          numDp: 'BRA-123456789',
        }).validateForTest(),
      ).not.toThrow();
    });

    it('deve rejeitar BRA com menos de 12 caracteres', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'lv',
          numDp: 'BRA-123456',
        }).validateForTest(),
      ).toThrow(BRA_FORMAT_ERROR);
    });

    // DP + BRA
    it.each([
      '12345678-123456789121',
      '12345678/123456789121',
      '12345678 - 123456789121',
      '12345678 / 123456789121',
    ])('deve aceitar DP e BRA separados para "dp + lv": "%s"', (numDp) => {
      expect(() =>
        makeSchedule({ serviceType: 'dp + lv', numDp }).validateForTest(),
      ).not.toThrow();
    });

    it('deve separar apenas no primeiro separador (o BRA pode conter "-" ou "/")', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: '12345678-BRA-12345678',
        }).validateForTest(),
      ).not.toThrow();
    });

    it.each(['12345678', 'BRA123456789', '12345678123456789121'])(
      'deve rejeitar valor sem separador para "dp + lv": "%s"',
      (numDp) => {
        expect(() =>
          makeSchedule({ serviceType: 'dp + lv', numDp }).validateForTest(),
        ).toThrow(DP_AND_BRA_MISSING);
      },
    );

    it('deve indicar que falta o DP quando nada vem antes do separador', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: '-123456789121',
        }).validateForTest(),
      ).toThrow(DP_MISSING);
    });

    it('deve indicar que falta o BRA quando nada vem depois do separador', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: '12345678-',
        }).validateForTest(),
      ).toThrow(BRA_MISSING);
    });

    it('deve rejeitar DP com formato inválido em "dp + lv"', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: '1234567-123456789121',
        }).validateForTest(),
      ).toThrow(DP_FORMAT_ERROR);
    });

    it('deve rejeitar BRA curto em "dp + lv"', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: '12345678-12345',
        }).validateForTest(),
      ).toThrow(BRA_FORMAT_ERROR);
    });

    it('deve rejeitar a ordem invertida (BRA antes do DP)', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: '123456789121-12345678',
        }).validateForTest(),
      ).toThrow(DP_FORMAT_ERROR);
    });

    // Vazios e espaços
    it('deve ignorar espaços à volta do valor antes de validar', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp',
          numDp: ' 12345678 ',
        }).validateForTest(),
      ).not.toThrow();
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: ` ${VALID_DP_AND_BRA} `,
        }).validateForTest(),
      ).not.toThrow();
    });

    it.each(['', '  ', '0'])(
      'deve ignorar o formato quando o número está vazio: "%s"',
      (numDp) => {
        expect(() =>
          makeSchedule({ serviceType: 'dp', numDp }).validateForTest(),
        ).not.toThrow();
      },
    );

    it('não deve validar o formato para tipos fora da lista', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'outro serviço',
          numDp: 'qualquer',
        }).validateForTest(),
      ).not.toThrow();
    });
  });

  // ─── requireDpNumber() ──────────────────────────────────────────────
  describe('requireDpNumber()', () => {
    // DP
    it('deve exigir DP para o serviço "dp"', () => {
      expect(() =>
        makeSchedule({ serviceType: 'dp', numDp: undefined }).requireDpNumber(),
      ).toThrow(DP_MISSING);
    });

    it('deve considerar "0" como DP em falta', () => {
      expect(() =>
        makeSchedule({ serviceType: 'dp', numDp: '0' }).requireDpNumber(),
      ).toThrow(DP_MISSING);
    });

    it('deve aceitar DP válido', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp',
          numDp: '12345678',
        }).requireDpNumber(),
      ).not.toThrow();
    });

    it('deve rejeitar DP com formato inválido', () => {
      expect(() =>
        makeSchedule({ serviceType: 'dp', numDp: '1234567' }).requireDpNumber(),
      ).toThrow(DP_FORMAT_ERROR);
    });

    it('deve aceitar espaços à volta de um DP válido', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp',
          numDp: ' 12345678 ',
        }).requireDpNumber(),
      ).not.toThrow();
    });

    // BRA
    it('deve exigir BRA para o serviço "lv"', () => {
      expect(() =>
        makeSchedule({ serviceType: 'lv', numDp: undefined }).requireDpNumber(),
      ).toThrow(BRA_MISSING);
    });

    it('deve aceitar BRA com pelo menos 12 caracteres', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'lv',
          numDp: 'BRA-123456789',
        }).requireDpNumber(),
      ).not.toThrow();
    });

    it('deve rejeitar BRA com menos de 12 caracteres', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'lv',
          numDp: 'BRA-123456',
        }).requireDpNumber(),
      ).toThrow(BRA_FORMAT_ERROR);
    });

    // DP + BRA
    it.each([undefined, '', '  ', '0'])(
      'deve exigir DP e BRA para "dp + lv" quando o valor está em falta: %s',
      (numDp) => {
        expect(() =>
          makeSchedule({ serviceType: 'dp + lv', numDp }).requireDpNumber(),
        ).toThrow(DP_AND_BRA_MISSING);
      },
    );

    it('deve aceitar DP e BRA válidos para "dp + lv"', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: VALID_DP_AND_BRA,
        }).requireDpNumber(),
      ).not.toThrow();
    });

    it('deve rejeitar só o DP para "dp + lv"', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: '12345678',
        }).requireDpNumber(),
      ).toThrow(DP_AND_BRA_MISSING);
    });

    it('deve rejeitar só o BRA para "dp + lv"', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: '123456789121',
        }).requireDpNumber(),
      ).toThrow(DP_AND_BRA_MISSING);
    });

    it('deve rejeitar DP inválido para "dp + lv"', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: '1234567-123456789121',
        }).requireDpNumber(),
      ).toThrow(DP_FORMAT_ERROR);
    });

    it('deve rejeitar BRA curto para "dp + lv"', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: '12345678-12345',
        }).requireDpNumber(),
      ).toThrow(BRA_FORMAT_ERROR);
    });

    it('deve rejeitar o valor antigo só com zeros para "dp + lv"', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'dp + lv',
          numDp: LEGACY_NUM_DP,
        }).requireDpNumber(),
      ).toThrow(DP_AND_BRA_MISSING);
    });

    // Fora da lista
    it('não deve exigir documento para tipos fora da lista', () => {
      expect(() =>
        makeSchedule({
          serviceType: 'outro serviço',
          numDp: undefined,
        }).requireDpNumber(),
      ).not.toThrow();
    });
  });
});
