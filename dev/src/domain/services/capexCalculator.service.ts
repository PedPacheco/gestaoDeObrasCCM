import { Injectable } from '@nestjs/common';
import {
  CalculatedValue,
  GetAuxiliaryBaseMaterialsInterface,
} from 'src/domain/entities/capex.entity';
import {
  fatorKeyFrom,
  normalizeMaterial,
} from 'src/utils/factorKey.util';

/**
 * Regras de cálculo do CAPEX por obra. Serviço puro: sem I/O, sem progresso,
 * o que o torna trivial de testar e de reaproveitar.
 */
@Injectable()
export class CapexCalculatorService {
  private readonly CAPEX_DIAGRAM_PREFIXES = ['170', '180', '200'];

  /**
   * @param materialData      Linhas de cn52n já vinculadas a uma obra
   * @param fatorMap          Fator por material/PEP, específico ao tipo em RDA
   * @param contractMaterials Materiais de servicos_contratos (tratados como mão de obra)
   */
  calculate(
    materialData: GetAuxiliaryBaseMaterialsInterface[],
    fatorMap: Map<string, number>,
    contractMaterials: { material: string | null }[],
  ): CalculatedValue[] {
    const deletedSet = new Set<string>(
      contractMaterials
        .map((item) => normalizeMaterial(item.material))
        .filter((m): m is string => !!m),
    );

    const capexMap = new Map<number, CalculatedValue>();

    for (const material of materialData) {
      if (!material.id_obra) continue;

      const materialCode = normalizeMaterial(material.material);
      const key = fatorKeyFrom(
        material.material,
        material.def_proj,
        material.id_tipo,
      );
      const fator = key ? (fatorMap.get(key) ?? 0) : 0;

      // O material pode vir nulo da importação. Isso não deve parar o cálculo
      const isDeletedMaterial = !!materialCode && deletedSet.has(materialCode);
      const hasReserva = !!material.reserva?.trim();

      const current = this.getOrCreate(capexMap, material.id_obra);

      if (fator > 0) {
        current.qtde_calc += material.qtd_necessaria / fator;
        if (hasReserva) {
          current.qtde_pend +=
            (material.qtd_necessaria - material.qtd_retirada) / fator;
        }
      }

      const canIncludeCapex = this.canIncludeCapex(
        material.diagrama_rede,
        material.elemento_pep,
      );

      if (isDeletedMaterial && material.cti === 'N') {
        current.mo_calc += material.preco * material.qtd_necessaria;
        current.mo_exec += material.preco * material.qtd_recebida;
        current.mo_pend += material.preco * material.qtd_falta;

        if (canIncludeCapex) {
          current.capex_mo_plan += material.preco * material.qtd_necessaria;
          if (hasReserva) {
            current.capex_mo_pend += Math.max(
              0,
              material.preco * material.qtd_falta,
            );
          }
        }
      }

      if (material.cti === 'L' && canIncludeCapex) {
        current.capex_mat_plan += material.qtd_necessaria * material.preco;
        if (hasReserva) {
          current.capex_mat_pend += Math.max(
            0,
            material.preco * (material.qtd_necessaria - material.qtd_retirada),
          );
        }
      }
    }

    return Array.from(capexMap.values());
  }

  canIncludeCapex(diagramaRede: string, elementoPep?: string): boolean {
    if (!diagramaRede) return false;
    if (diagramaRede.startsWith('200')) {
      return !!elementoPep && elementoPep.includes('-2');
    }
    return this.CAPEX_DIAGRAM_PREFIXES.some((prefix) =>
      diagramaRede.startsWith(prefix),
    );
  }

  private getOrCreate(
    map: Map<number, CalculatedValue>,
    id: number,
  ): CalculatedValue {
    let current = map.get(id);
    if (!current) {
      current = {
        id,
        qtde_calc: 0,
        qtde_pend: 0,
        mo_calc: 0,
        mo_exec: 0,
        mo_pend: 0,
        capex_mat_plan: 0,
        capex_mo_plan: 0,
        capex_mo_pend: 0,
        capex_mat_pend: 0,
      };
      map.set(id, current);
    }
    return current;
  }
}
