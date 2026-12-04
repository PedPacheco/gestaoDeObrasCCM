import { TipoUsuario, User } from 'src/domain/entities/user.entity';
import {
  UserListItemRecord,
  UserRecord,
  UserWithPasswordRecord,
} from 'src/domain/types';
import {
  UserDomainRow,
  UserListRow,
  UserRow,
  UserWithPasswordRow,
} from '../types/repositories/users.types';

// ---------- mappers ----------
export function toUserRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    username: row.username,
    name: row.nome,
    email: row.email,
    userType: row.tipo_usuario as TipoUsuario,
    isAdmin: row.is_admin,
    editPermission: row.permissao_edicao,
    active: row.ativo,
    regionalId: row.id_regional,
    partnerId: row.id_turma,
    areaId: row.id_area,
    lastAccess: row.ultimo_acesso,
  };
}

export function toUserWithPasswordRecord(
  row: UserWithPasswordRow,
): UserWithPasswordRecord {
  return { ...toUserRecord(row), password: row.senha };
}

export function toUserListItemRecord(row: UserListRow): UserListItemRecord {
  return {
    ...toUserRecord(row),
    regional: row.regionais?.regional ?? null,
    partner: row.turmas?.turma ?? null,
    area: row.areas?.nome ?? null,
  };
}

/** BD → entidade. Reconstrói sem validar (aceita dados antigos e utilizadores inativos). */
export function toUserDomain(row: UserDomainRow): User {
  return User.restore({
    ...toUserWithPasswordRecord(row),
    lastAccess: row.ultimo_acesso,
  });
}
