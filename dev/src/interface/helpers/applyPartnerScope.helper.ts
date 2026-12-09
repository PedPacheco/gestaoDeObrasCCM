import {
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { TipoUsuario } from 'src/domain/entities/user.entity';
import { AuthenticatedRequest, JwtPayload, PartnerScope } from '../types';

/** ID da parceira "NÃO DEFINIDO": não é uma parceira válida para restrição */
export const PARTNER_NOT_DEFINED = 1;

/** Regra única: decide a restrição a partir do utilizador. Usada pelo guard. */
export function resolvePartnerScope(user: JwtPayload): PartnerScope {
  if (user.userType !== TipoUsuario.PARCEIRA) {
    return {}; // internos e restantes: sem restrição
  }

  const { partnerId } = user;

  // Correção 2: compara o partnerId com a constante (antes era sempre true)
  if (
    typeof partnerId !== 'number' ||
    !Number.isInteger(partnerId) ||
    partnerId === PARTNER_NOT_DEFINED
  ) {
    throw new ForbiddenException('Usuário parceiro sem parceira vinculada');
  }

  return { idParceira: [partnerId] };
}

/** Lê a restrição definida pelo guard e falha se o guard não tiver corrido */
export function getPartnerScope(req: AuthenticatedRequest): PartnerScope {
  if (!req.partnerScope) {
    throw new InternalServerErrorException(
      'Restrição de parceira não resolvida: falta o AreaViewGuard no endpoint',
    );
  }

  return req.partnerScope;
}

/** Restringe os filtros à parceira do utilizador, quando existe restrição */
export function applyPartnerScope<T extends { idParceira?: number | number[] }>(
  filters: T,
  req: AuthenticatedRequest,
): T {
  const { idParceira } = getPartnerScope(req);

  return idParceira ? { ...filters, idParceira } : filters;
}

/** Usada só onde o DTO tem insufficientPermission */
export function applyInsufficientPermission<
  T extends { insufficientPermission?: boolean },
>(filters: T, req: AuthenticatedRequest): T {
  const { idParceira } = getPartnerScope(req);

  // Utilizador restrito a uma parceira = sem permissão para dados reservados
  return idParceira ? { ...filters, insufficientPermission: true } : filters;
}
