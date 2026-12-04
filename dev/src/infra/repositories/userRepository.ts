import { Injectable } from '@nestjs/common';
import { IUserRepository } from 'src/domain/contracts/IUserRepository';
import { User } from 'src/domain/entities/user.entity';
import { ValidationError } from 'src/domain/errors/domain.error';
import type {
  UserListItemRecord,
  UserRecord,
  UserWithPasswordRecord,
} from 'src/domain/types';
import {
  toUserDomain,
  toUserListItemRecord,
  toUserRecord,
  toUserWithPasswordRecord,
} from '../mappers/user.mapper';
import { PrismaService } from '../prisma/prisma.service';
import {
  userListSelect,
  userSelect,
  userWithPasswordSelect,
} from '../types/repositories/users.types';

@Injectable()
export class UserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUsernameWithPassword(
    username: string,
  ): Promise<UserWithPasswordRecord | null> {
    const row = await this.prisma.novo_tabela_usuarios.findFirst({
      where: { username },
      select: userWithPasswordSelect,
    });
    return row ? toUserWithPasswordRecord(row) : null;
  }

  async findById(id: number): Promise<User | null> {
    const row = await this.prisma.novo_tabela_usuarios.findUnique({
      where: { id },
      select: userWithPasswordSelect,
    });
    return row ? toUserDomain(row) : null;
  }

  async findAll(): Promise<UserListItemRecord[]> {
    const rows = await this.prisma.novo_tabela_usuarios.findMany({
      select: userListSelect,
    });
    return rows.map(toUserListItemRecord);
  }

  async existsByUsername(username: string): Promise<boolean> {
    const count = await this.prisma.novo_tabela_usuarios.count({
      where: { username },
    });
    return count > 0;
  }

  async create(user: User): Promise<UserRecord> {
    const row = await this.prisma.novo_tabela_usuarios.create({
      data: {
        username: user.username,
        senha: user.password,
        nome: user.name,
        email: user.email,
        tipo_usuario: user.userType,
        is_admin: user.isAdmin,
        permissao_edicao: user.editPermission,
        id_regional: user.regionalId,
        id_turma: user.partnerId,
        id_area: user.areaId,
      },
      select: userSelect,
    });
    return toUserRecord(row);
  }

  /** Grava só os campos de permissão; senha, e-mail, estado e último acesso não são alterados. */
  async updatePermissions(user: User): Promise<UserRecord> {
    if (user.id === undefined) {
      throw new ValidationError('Não é possível atualizar um usuário sem id.');
    }

    const row = await this.prisma.novo_tabela_usuarios.update({
      where: { id: user.id },
      data: {
        tipo_usuario: user.userType,
        is_admin: user.isAdmin,
        permissao_edicao: user.editPermission,
        id_regional: user.regionalId,
        id_turma: user.partnerId,
        id_area: user.areaId,
      },
      select: userSelect, // seguro: sem senha, com ultimo_acesso
    });
    return toUserRecord(row);
  }

  async updateStatus(id: number, active: boolean): Promise<void> {
    await this.prisma.novo_tabela_usuarios.update({
      where: { id },
      data: { ativo: active, ...(active && { ultimo_acesso: new Date() }) },
    });
  }

  async deactivateInactiveUsers(cutoffDate: Date): Promise<number> {
    const result = await this.prisma.novo_tabela_usuarios.updateMany({
      where: {
        ativo: true,
        ultimo_acesso: { lt: cutoffDate },
      },
      data: { ativo: false },
    });

    return result.count;
  }

  async updateLastAccess(id: number, lastAccess: Date): Promise<void> {
    await this.prisma.novo_tabela_usuarios.update({
      where: { id },
      data: { ultimo_acesso: lastAccess },
    });
  }
}
