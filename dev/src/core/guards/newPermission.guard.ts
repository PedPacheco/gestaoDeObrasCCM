import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Type,
  mixin,
} from '@nestjs/common';
import { resolvePartnerScope } from 'src/interface/helpers/applyPartnerScope.helper';
import { JwtPayload } from 'src/interface/types';
import { CONSTRUCTION_AREA_ID } from 'src/shared/costants';

interface AreaPermissionOptions {
  allowedAreas?: number[];
  blockPartner?: boolean;
  adminOnly?: boolean;
}

function validateBasePermissions(
  user: JwtPayload,
  options: AreaPermissionOptions,
): void {
  const {
    allowedAreas = [],
    blockPartner = false,
    adminOnly = false,
  } = options;

  if (!user) {
    throw new ForbiddenException('Usuário não autenticado');
  }

  if (adminOnly && !user.isAdmin) {
    throw new ForbiddenException(
      'Apenas administradores podem acessar este recurso',
    );
  }

  if (user.isAdmin) {
    return;
  }

  if (blockPartner && user.userType === 'PARCEIRA') {
    throw new ForbiddenException(
      'Usuários parceiros não têm acesso a este recurso',
    );
  }

  if (user.userType === 'INTERNO') {
    if (!user.areaId) {
      throw new ForbiddenException('Usuário interno sem área vinculada');
    }

    if (allowedAreas.length > 0 && !allowedAreas.includes(user.areaId)) {
      throw new ForbiddenException('Sua área não possui acesso a este recurso');
    }
  }
}

// Guard para endpoints de visualização
export function AreaViewGuard(
  options: AreaPermissionOptions = {},
): Type<CanActivate> {
  @Injectable()
  class AreaViewGuardMixin implements CanActivate {
    async canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest();
      const user = request.user;

      validateBasePermissions(user, options);

      request.partnerScope = resolvePartnerScope(user);

      return true;
    }
  }

  return mixin(AreaViewGuardMixin);
}

export function AreaEditGuard(
  options: AreaPermissionOptions = {},
): Type<CanActivate> {
  @Injectable()
  class AreaEditGuardMixin implements CanActivate {
    async canActivate(context: ExecutionContext): Promise<boolean> {
      const request = context.switchToHttp().getRequest();
      const user = request.user;

      validateBasePermissions(user, options);

      // Admin já foi liberado no validateBasePermissions
      if (
        !user.isAdmin &&
        user.areaId === CONSTRUCTION_AREA_ID &&
        !user.editPermission
      ) {
        throw new ForbiddenException(
          'Usuário da área de construção sem permissão de edição',
        );
      }

      return true;
    }
  }

  return mixin(AreaEditGuardMixin);
}
