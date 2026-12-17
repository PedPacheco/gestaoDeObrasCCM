import { Cache } from 'cache-manager';

import {
  FilterCondition,
  GetFiltersInput,
  GetFiltersOutput,
  OvnotaFilterRow,
} from '../types';

import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import {
  FILTERS_REPOSITORY,
  IFiltersRepository,
} from 'src/domain/contracts/IFiltersRepository';
import { resolveOrdemDiagrama } from 'src/domain/services/workOrder.rules';
import { toWorkOrderNumbers } from 'src/infra/shared/workOrderNumbers';

// cache-manager >= 5 usa milissegundos (o valor antigo, 60 * 2, virava 120 ms).
// Se `npm ls cache-manager` mostrar versão 4, troque por 120 (segundos).
const FILTERS_CACHE_TTL_MS = 2 * 60 * 1000;

@Injectable()
export class FiltersService {
  constructor(
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    @Inject(FILTERS_REPOSITORY) private filtersRepository: IFiltersRepository,
  ) {}

  async getFilters(
    {
      parceira,
      regional,
      tipo,
      circuito,
      grupo,
      municipio,
      status,
      conjunto,
      ovnota,
      empreendimento,
      restricao,
      tecnico,
      statusProgramacao,
      tipoRestricao,
      statusSap,
      equipes,
      notaD5,
      area,
    }: GetFiltersInput,
    condition?: FilterCondition,
  ): Promise<GetFiltersOutput> {
    const result = {};

    condition =
      condition == null || condition === 'undefined' ? undefined : condition;

    // A chave precisa refletir os parâmetros que mudam o resultado; antes, a
    // primeira consulta (ex.: filtrada por uma regional) valia para todos.
    const scope = condition ?? 'all';
    const restrictionScope = String(tipoRestricao ?? 'all');

    if (regional) {
      result['regional'] = await this.getCachedData(`regionais:${scope}`, () =>
        this.filtersRepository.getData('regionais', ['id', 'regional'], {
          id: condition,
        }),
      );
    }

    if (parceira) {
      result['parceira'] = await this.getCachedData(`parceiras:${scope}`, () =>
        this.filtersRepository.getData('turmas', ['id', 'turma'], {
          id_regional: condition,
          id: { not: 15 },
        }),
      );
    }

    if (tipo) {
      result['tipo'] = await this.getCachedData('tiposObra', () =>
        this.filtersRepository.getData('tipos', [
          'id',
          'tipo_obra',
          'id_grupo',
        ]),
      );
    }

    if (municipio) {
      result['municipio'] = await this.getCachedData(
        `municipios:${scope}`,
        () =>
          this.filtersRepository.getData(
            'municipios',
            ['id', 'municipio', 'id_regional'],
            {
              id_regional: condition,
            },
          ),
      );
    }

    if (grupo) {
      result['grupo'] = await this.getCachedData('grupos', () =>
        this.filtersRepository.getData('grupos', ['id', 'grupo']),
      );
    }

    if (circuito) {
      result['circuito'] = await this.getCachedData('circuitos', () =>
        this.filtersRepository.getData('circuitos', ['id', 'circuito']),
      );
    }

    if (status) {
      result['status'] = await this.getCachedData('status', () =>
        this.filtersRepository.getData('status', ['id', 'status'], {
          onde: 'EXECUCAO',
        }),
      );
    }

    if (statusProgramacao) {
      result['statusProgramacao'] = await this.getCachedData(
        'status_programacao',
        () =>
          this.filtersRepository.getData('status_programacao', [
            'id',
            'status_programacao',
          ]),
      );
    }

    if (conjunto) {
      result['conjunto'] = await this.getCachedData('conjunto', () =>
        this.filtersRepository.getData('conjuntos', ['id', 'conjunto']),
      );
    }

    if (equipes) {
      result['equipes'] = await this.getCachedData('equipes', () =>
        this.filtersRepository.getData('equipes', ['id', 'equipe', 'id_turma']),
      );
    }

    if (ovnota) {
      result['ovnota'] = await this.getCachedData(
        `ovnota:${scope}`,
        async () => {
          const works = await this.filtersRepository.getData<OvnotaFilterRow>(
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
            { municipios: { id_regional: condition } },
          );

          return works.map((work) => ({
            id: work.id,
            ovnota: work.ovnota,
            concluida: work.data_conclusao !== null,
            ordemDiagrama: resolveOrdemDiagrama(toWorkOrderNumbers(work)),
          }));
        },
      );
    }

    if (notaD5) {
      result['notaD5'] = await this.getCachedData(`notaD5:${scope}`, () =>
        this.filtersRepository.getData('notas_d5', ['id', 'nota_d5'], {
          municipios: { id_regional: condition },
        }),
      );
    }

    if (empreendimento) {
      result['empreendimento'] = await this.getCachedData(
        `empreendimento:${scope}`,
        () =>
          this.filtersRepository.getData(
            'empreendimento',
            ['id', 'empreendimento', 'id_regional', 'id_grupo'],
            {
              id_regional: condition,
            },
          ),
      );
    }

    if (restricao) {
      result['restricao'] = await this.getCachedData(
        `restricao:${restrictionScope}`,
        () =>
          this.filtersRepository.getData(
            'restricoes',
            ['id', 'restricao', 'tipo_restricao', 'responsabilidade'],
            {
              tipo_restricao: { in: tipoRestricao },
            },
          ),
      );
    }

    if (tecnico) {
      result['tecnico'] = await this.getCachedData(`tecnicos:${scope}`, () =>
        this.filtersRepository.getData('tecnicos', ['id', 'tecnico'], {
          id_regional: condition,
        }),
      );
    }

    if (statusSap) {
      result['statusSap'] = await this.getCachedData('status_sap', () =>
        this.filtersRepository.getData('status_sap', ['id', 'codigo_sap']),
      );
    }

    if (area) {
      result['area'] = await this.getCachedData('areas', () =>
        this.filtersRepository.getData('areas', ['id', 'nome']),
      );
    }

    return result;
  }

  async getCachedData<T>(key: string, fetchData: () => Promise<T>): Promise<T> {
    const cachedData = await this.cacheManager.get<T>(key);

    if (cachedData) {
      return cachedData;
    }

    const data = await fetchData();

    await this.cacheManager.set(key, data, FILTERS_CACHE_TTL_MS);

    return data;
  }
}
