import { TipoUsuario } from 'src/domain/entities/user.entity';

export type RegisterUserInput = {
  username: string;
  password?: string;
  name: string;
  email: string;
  userType: TipoUsuario;
  isAdmin: boolean;
  editPermission: boolean;
  regionalId: number;
  partnerId: number;
  areaId?: number;
};

export type UpdateUserPermissionsInput = {
  editPermission: boolean;
  isAdmin: boolean;
  userType: TipoUsuario;
  partnerId: number;
  regionalId: number;
  areaId?: number;
};
