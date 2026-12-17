import { FiltersService } from 'src/application/usecases/filters.service';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------
const mocks = vi.hoisted(() => ({
  resolveOrdemDiagrama: vi.fn(),
  toWorkOrderNumbers: vi.fn(),
}));

vi.mock('src/domain/services/workOrder.rules', () => ({
  resolveOrdemDiagrama: mocks.resolveOrdemDiagrama,
}));

vi.mock('src/infra/shared/workOrderNumbers', () => ({
  toWorkOrderNumbers: mocks.toWorkOrderNumbers,
}));

// ---------------------------------------------------------------------------
// Types and helpers
// ---------------------------------------------------------------------------
type Input = Parameters<FiltersService['getFilters']>[0];
type Condition = Parameters<FiltersService['getFilters']>[1];

const TTL_MS = 2 * 60 * 1000;

const input = (flags: Record<string, unknown>): Input =>
  flags as unknown as Input;

const asCondition = (value: unknown): Condition => value as Condition;

function createCacheMock() {
  const store = new Map<string, unknown>();
  return {
    store,
    get: vi.fn(async (key: string) => store.get(key)),
    set: vi.fn(async (key: string, value: unknown, _ttl?: number) => {
      store.set(key, value);
    }),
  };
}

function createRepositoryMock() {
  return {
    // Each table returns a recognizable payload
    getData: vi.fn(async (table: string) => [{ table }]),
  };
}

let cache: ReturnType<typeof createCacheMock>;
let repository: ReturnType<typeof createRepositoryMock>;
let service: FiltersService;

beforeEach(() => {
  cache = createCacheMock();
  repository = createRepositoryMock();
  service = new FiltersService(cache as never, repository as never);

  mocks.toWorkOrderNumbers.mockReset();
  mocks.resolveOrdemDiagrama.mockReset();
});

// ---------------------------------------------------------------------------
// Expected behaviour of each "simple" filter
// ---------------------------------------------------------------------------
interface FilterCase {
  flag: string;
  key: (scope: string) => string;
  args: (condition: unknown) => unknown[];
}

const FILTER_CASES: FilterCase[] = [
  {
    flag: 'regional',
    key: (s) => `regionais:${s}`,
    args: (c) => ['regionais', ['id', 'regional'], { id: c }],
  },
  {
    flag: 'parceira',
    key: (s) => `parceiras:${s}`,
    args: (c) => [
      'turmas',
      ['id', 'turma'],
      { id_regional: c, id: { not: 15 } },
    ],
  },
  {
    flag: 'tipo',
    key: () => 'tiposObra',
    args: () => ['tipos', ['id', 'tipo_obra', 'id_grupo']],
  },
  {
    flag: 'municipio',
    key: (s) => `municipios:${s}`,
    args: (c) => [
      'municipios',
      ['id', 'municipio', 'id_regional'],
      { id_regional: c },
    ],
  },
  {
    flag: 'grupo',
    key: () => 'grupos',
    args: () => ['grupos', ['id', 'grupo']],
  },
  {
    flag: 'circuito',
    key: () => 'circuitos',
    args: () => ['circuitos', ['id', 'circuito']],
  },
  {
    flag: 'status',
    key: () => 'status',
    args: () => ['status', ['id', 'status'], { onde: 'EXECUCAO' }],
  },
  {
    flag: 'statusProgramacao',
    key: () => 'status_programacao',
    args: () => ['status_programacao', ['id', 'status_programacao']],
  },
  {
    flag: 'conjunto',
    key: () => 'conjunto',
    args: () => ['conjuntos', ['id', 'conjunto']],
  },
  {
    flag: 'equipes',
    key: () => 'equipes',
    args: () => ['equipes', ['id', 'equipe', 'id_turma']],
  },
  {
    flag: 'notaD5',
    key: (s) => `notaD5:${s}`,
    args: (c) => [
      'notas_d5',
      ['id', 'nota_d5'],
      { municipios: { id_regional: c } },
    ],
  },
  {
    flag: 'empreendimento',
    key: (s) => `empreendimento:${s}`,
    args: (c) => [
      'empreendimento',
      ['id', 'empreendimento', 'id_regional', 'id_grupo'],
      { id_regional: c },
    ],
  },
  {
    flag: 'tecnico',
    key: (s) => `tecnicos:${s}`,
    args: (c) => ['tecnicos', ['id', 'tecnico'], { id_regional: c }],
  },
  {
    flag: 'statusSap',
    key: () => 'status_sap',
    args: () => ['status_sap', ['id', 'codigo_sap']],
  },
  {
    flag: 'area',
    key: () => 'areas',
    args: () => ['areas', ['id', 'nome']],
  },
];

const ALL_FLAGS = [...FILTER_CASES.map((c) => c.flag), 'ovnota', 'restricao'];

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('FiltersService', () => {
  describe('getFilters', () => {
    it('returns an empty object when no filter is requested', async () => {
      const result = await service.getFilters(input({}));

      expect(result).toEqual({});
      expect(cache.get).not.toHaveBeenCalled();
      expect(repository.getData).not.toHaveBeenCalled();
    });

    it('ignores filters whose flag is falsy', async () => {
      const result = await service.getFilters(
        input({ regional: false, grupo: 0, area: undefined }),
      );

      expect(result).toEqual({});
      expect(repository.getData).not.toHaveBeenCalled();
    });

    describe.each([
      {
        label: 'without a condition',
        condition: undefined,
        scope: 'all',
        expected: undefined,
      },
      { label: 'with a condition', condition: 7, scope: '7', expected: 7 },
    ])('$label', ({ condition, scope, expected }) => {
      it.each(FILTER_CASES)(
        'loads "$flag" from the repository and caches it under the right key',
        async ({ flag, key, args }) => {
          const expectedArgs = args(expected);
          const expectedRows = [{ table: expectedArgs[0] }];

          const result = await service.getFilters(
            input({ [flag]: true }),
            asCondition(condition),
          );

          expect(result).toEqual({ [flag]: expectedRows });
          expect(repository.getData).toHaveBeenCalledTimes(1);
          expect(repository.getData).toHaveBeenCalledWith(...expectedArgs);
          expect(cache.get).toHaveBeenCalledWith(key(scope));
          expect(cache.set).toHaveBeenCalledWith(
            key(scope),
            expectedRows,
            TTL_MS,
          );
        },
      );
    });

    describe('condition normalization', () => {
      it.each([
        ['null', null],
        ['undefined', undefined],
        ['the "undefined" string', 'undefined'],
      ])('treats %s as no condition', async (_label, condition) => {
        await service.getFilters(
          input({ regional: true }),
          asCondition(condition),
        );

        expect(cache.get).toHaveBeenCalledWith('regionais:all');
        expect(repository.getData).toHaveBeenCalledWith(
          'regionais',
          ['id', 'regional'],
          {
            id: undefined,
          },
        );
      });

      it('keeps falsy but valid conditions such as 0 in the cache key', async () => {
        await service.getFilters(input({ regional: true }), asCondition(0));

        expect(cache.get).toHaveBeenCalledWith('regionais:0');
        expect(repository.getData).toHaveBeenCalledWith(
          'regionais',
          ['id', 'regional'],
          {
            id: 0,
          },
        );
      });

      it('isolates cached results per condition scope', async () => {
        await service.getFilters(input({ regional: true }), asCondition(1));
        await service.getFilters(input({ regional: true }), asCondition(2));
        await service.getFilters(input({ regional: true }), asCondition(1));

        expect(repository.getData).toHaveBeenCalledTimes(2);
        expect([...cache.store.keys()]).toEqual(['regionais:1', 'regionais:2']);
      });
    });

    describe('restricao filter', () => {
      it('scopes the cache key and query by tipoRestricao', async () => {
        const result = await service.getFilters(
          input({ restricao: true, tipoRestricao: ['A', 'B'] }),
          asCondition(3),
        );

        expect(result).toEqual({ restricao: [{ table: 'restricoes' }] });
        expect(cache.get).toHaveBeenCalledWith('restricao:A,B');
        expect(repository.getData).toHaveBeenCalledWith(
          'restricoes',
          ['id', 'restricao', 'tipo_restricao', 'responsabilidade'],
          { tipo_restricao: { in: ['A', 'B'] } },
        );
      });

      it('uses the "all" scope when tipoRestricao is not provided', async () => {
        await service.getFilters(input({ restricao: true }));

        expect(cache.get).toHaveBeenCalledWith('restricao:all');
        expect(repository.getData).toHaveBeenCalledWith(
          'restricoes',
          ['id', 'restricao', 'tipo_restricao', 'responsabilidade'],
          { tipo_restricao: { in: undefined } },
        );
      });

      it('ignores tipoRestricao when the restricao flag is not set', async () => {
        const result = await service.getFilters(
          input({ tipoRestricao: ['A'] }),
        );

        expect(result).toEqual({});
        expect(repository.getData).not.toHaveBeenCalled();
      });
    });

    describe('ovnota filter', () => {
      const works = [
        {
          id: 1,
          ovnota: 'OV-001',
          data_conclusao: null,
          diagrama: 'D1',
          ordem_dci: 10,
          ordem_dca: null,
          ordem_dcd: null,
          ordem_dcim: null,
        },
        {
          id: 2,
          ovnota: 'OV-002',
          data_conclusao: new Date('2026-01-10T00:00:00Z'),
          diagrama: 'D2',
          ordem_dci: null,
          ordem_dca: 20,
          ordem_dcd: null,
          ordem_dcim: null,
        },
      ];

      beforeEach(() => {
        repository.getData.mockResolvedValueOnce(works as never);
        mocks.toWorkOrderNumbers.mockImplementation((work: { id: number }) => ({
          fromWork: work.id,
        }));
        mocks.resolveOrdemDiagrama.mockImplementation(
          (numbers: { fromWork: number }) => `ORD-${numbers.fromWork}`,
        );
      });

      it('queries works filtered by the regional of the municipality', async () => {
        await service.getFilters(input({ ovnota: true }), asCondition(5));

        expect(cache.get).toHaveBeenCalledWith('ovnota:5');
        expect(repository.getData).toHaveBeenCalledWith(
          'obras',
          [
            'id',
            'ovnota',
            'data_conclusao',
            'diagrama',
            'ordem_dci',
            'ordem_dca',
            'ordem_dcd',
            'ordem_dcim',
          ],
          { municipios: { id_regional: 5 } },
        );
      });

      it('maps each work to the filter shape with completion flag and diagram order', async () => {
        const result = await service.getFilters(input({ ovnota: true }));

        expect(result).toEqual({
          ovnota: [
            {
              id: 1,
              ovnota: 'OV-001',
              concluida: false,
              ordemDiagrama: 'ORD-1',
            },
            {
              id: 2,
              ovnota: 'OV-002',
              concluida: true,
              ordemDiagrama: 'ORD-2',
            },
          ],
        });
        expect(mocks.toWorkOrderNumbers).toHaveBeenCalledTimes(2);
        expect(mocks.toWorkOrderNumbers).toHaveBeenNthCalledWith(1, works[0]);
        expect(mocks.toWorkOrderNumbers).toHaveBeenNthCalledWith(2, works[1]);
        expect(mocks.resolveOrdemDiagrama).toHaveBeenNthCalledWith(1, {
          fromWork: 1,
        });
        expect(mocks.resolveOrdemDiagrama).toHaveBeenNthCalledWith(2, {
          fromWork: 2,
        });
      });

      it('caches the mapped result instead of the raw rows', async () => {
        await service.getFilters(input({ ovnota: true }));

        expect(cache.set).toHaveBeenCalledWith(
          'ovnota:all',
          [
            {
              id: 1,
              ovnota: 'OV-001',
              concluida: false,
              ordemDiagrama: 'ORD-1',
            },
            {
              id: 2,
              ovnota: 'OV-002',
              concluida: true,
              ordemDiagrama: 'ORD-2',
            },
          ],
          TTL_MS,
        );
      });
    });

    it('returns every requested filter in a single call', async () => {
      repository.getData.mockImplementation(async (table: string) =>
        table === 'obras' ? [] : [{ table }],
      );

      const flags = Object.fromEntries(ALL_FLAGS.map((flag) => [flag, true]));
      const result = await service.getFilters(input(flags), asCondition(1));

      expect(Object.keys(result).sort()).toEqual([...ALL_FLAGS].sort());
      expect(repository.getData).toHaveBeenCalledTimes(ALL_FLAGS.length);
    });

    it('serves repeated requests from the cache', async () => {
      const flags = Object.fromEntries(FILTER_CASES.map((c) => [c.flag, true]));

      const first = await service.getFilters(input(flags), asCondition(1));
      const second = await service.getFilters(input(flags), asCondition(1));

      expect(second).toEqual(first);
      expect(repository.getData).toHaveBeenCalledTimes(FILTER_CASES.length);
    });
  });

  describe('getCachedData', () => {
    it('returns the cached value without calling the loader', async () => {
      cache.store.set('key', [{ id: 1 }]);
      const loader = vi.fn();

      const result = await service.getCachedData('key', loader);

      expect(result).toEqual([{ id: 1 }]);
      expect(loader).not.toHaveBeenCalled();
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('returns a cached empty array because it is truthy', async () => {
      cache.store.set('key', []);
      const loader = vi.fn();

      await expect(service.getCachedData('key', loader)).resolves.toEqual([]);
      expect(loader).not.toHaveBeenCalled();
    });

    it('loads and caches the value with a two-minute TTL on cache miss', async () => {
      const loader = vi.fn().mockResolvedValue([{ id: 2 }]);

      const result = await service.getCachedData('key', loader);

      expect(result).toEqual([{ id: 2 }]);
      expect(loader).toHaveBeenCalledTimes(1);
      expect(cache.set).toHaveBeenCalledWith('key', [{ id: 2 }], TTL_MS);
    });

    it.each([
      ['null', null],
      ['0', 0],
      ['an empty string', ''],
    ])('treats a cached %s as a miss and reloads', async (_label, value) => {
      cache.store.set('key', value);
      const loader = vi.fn().mockResolvedValue('fresh');

      await expect(service.getCachedData('key', loader)).resolves.toBe('fresh');
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('propagates loader errors and does not cache anything', async () => {
      const loader = vi
        .fn()
        .mockRejectedValue(new Error('database unavailable'));

      await expect(service.getCachedData('key', loader)).rejects.toThrow(
        'database unavailable',
      );
      expect(cache.set).not.toHaveBeenCalled();
    });

    it('propagates cache read errors without calling the loader', async () => {
      cache.get.mockRejectedValueOnce(new Error('cache down'));
      const loader = vi.fn();

      await expect(service.getCachedData('key', loader)).rejects.toThrow(
        'cache down',
      );
      expect(loader).not.toHaveBeenCalled();
    });
  });
});
