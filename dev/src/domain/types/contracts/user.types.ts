import { TipoUsuario } from 'src/domain/entities/user.entity';

export interface UserRecord {
  id: number;
  username: string;
  name: string;
  email: string;
  userType: TipoUsuario;
  isAdmin: boolean;
  editPermission: boolean;
  active: boolean;
  regionalId: number;
  partnerId: number;
  areaId: number | null; // o RegisterUserInput tem id_area?, por isso é provável que aceite null. Confirme no schema
  lastAccess: Date;
}

/** Só para autenticação. Nunca deve chegar ao controller. */
export interface UserWithPasswordRecord extends UserRecord {
  password: string;
}

export interface UserListItemRecord extends UserRecord {
  regional: string | null;
  partner: string | null;
  area: string | null;
}
