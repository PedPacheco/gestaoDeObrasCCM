import { Request } from 'express';

import { TipoUsuario } from 'src/domain/entities/user.entity';
import {
  LoginUserResponseDTO,
  RegisterUserResponseDTO,
} from 'src/interface/dtos/userDTO';
import { ApiResponse } from '../shared/apiResponse.types';

// ---------- request autenticado ----------
export interface JwtPayload {
  sub: number;
  username: string;
  userType: TipoUsuario;
  isAdmin: boolean;
  editPermission: boolean;
  partnerId: number;
  areaId: number | null;
}

/** Restrição de acesso por parceira, calculada pelo AreaViewGuard/AreaEditGuard */
export interface PartnerScope {
  /** Parceiras a que o utilizador está restrito. undefined = sem restrição */
  idParceira?: number[];
}

export interface AuthenticatedRequest extends Request {
  user: JwtPayload;
  /** Definido pelo guard. Se estiver ausente, o guard não correu. */
  partnerScope?: PartnerScope;
}

// ---------- respostas ----------
export type LoginResponse = ApiResponse<LoginUserResponseDTO>;
export type UserRegisterResponse = ApiResponse<RegisterUserResponseDTO>;
