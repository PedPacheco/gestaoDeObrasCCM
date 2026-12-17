import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { hash } from 'bcrypt';
import type {
  RegisterUserInput,
  UpdateUserPermissionsInput,
} from 'src/application/types';
import {
  IUserRepository,
  USER_REPOSITORY,
} from 'src/domain/contracts/IUserRepository';
import { User } from 'src/domain/entities/user.entity';
import type { UserListItemRecord, UserRecord } from 'src/domain/types';

const BCRYPT_SALT_ROUNDS = 10;

@Injectable()
export class UsersService {
  constructor(
    @Inject(USER_REPOSITORY) private readonly userRepository: IUserRepository,
  ) {}

  /** Inclui a senha (hash). Só para autenticação. */
  async findUser(username: string): Promise<User | null> {
    const record =
      await this.userRepository.findByUsernameWithPassword(username);
    return record ? User.restore(record) : null;
  }

  async listUsers(): Promise<UserListItemRecord[]> {
    return await this.userRepository.findAll();
  }

  async createUser(input: RegisterUserInput): Promise<UserRecord> {
    if (!input.password) {
      throw new BadRequestException('A senha do usuário tem que ser enviada.');
    }

    if (await this.userRepository.existsByUsername(input.username)) {
      throw new BadRequestException('Nome de usuário já está em uso.');
    }

    const hashedPassword = await hash(input.password, BCRYPT_SALT_ROUNDS);

    return await this.userRepository.create(
      User.create({ ...input, password: hashedPassword }),
    );
  }

  async updateUserPermissions(
    id: number,
    input: UpdateUserPermissionsInput,
  ): Promise<UserRecord> {
    const current = await this.userRepository.findById(id);
    if (!current) {
      throw new NotFoundException('Usuário não encontrado.');
    }

    // Lança ValidationError se a regra de área falhar → 400 no filter
    const updated = current.updatePermissions({
      userType: input.userType,
      isAdmin: input.isAdmin,
      editPermission: input.editPermission,
      regionalId: input.regionalId,
      partnerId: input.partnerId,
      areaId: input.areaId,
    });

    return await this.userRepository.updatePermissions(updated);
  }

  async updateStatus(
    id: number,
    active: boolean,
    requesterId: number,
  ): Promise<void> {
    if (id === requesterId) {
      throw new BadRequestException(
        'Você não pode desativar sua própria conta',
      );
    }

    const target = await this.userRepository.findById(id);
    if (!target) {
      throw new NotFoundException('Usuário não encontrado');
    }

    await this.userRepository.updateStatus(id, active);
  }

  async registerAccess(id: number) {
    await this.userRepository.updateLastAccess(id, new Date());
  }

  async deactivateInactiveUsers(): Promise<number> {
    return await this.userRepository.deactivateInactiveUsers(
      User.inactivityCutoffDate(),
    );
  }
}
