import { TipoUsuario } from 'src/domain/entities/user.entity';

export type AuthLoginInput = {
  username: string;
  password: string;
};

export type AuthLoginOutput = {
  id: number;
  username: string;
  regionalId: number;
  name: string;
  email: string;
  accessToken: string;
  isAdmin: boolean;
  editPermission: boolean;
  partnerId: number;
  areaId: number;
  userType: TipoUsuario;
};
