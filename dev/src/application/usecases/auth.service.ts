import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcrypt';
import type {
  AuthLoginInput,
  AuthLoginOutput,
  RegisterUserInput,
} from 'src/application/types';
import type { UserRecord } from 'src/domain/types';
import { UsersService } from './users.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async login({
    username,
    password,
  }: AuthLoginInput): Promise<AuthLoginOutput> {
    const user = await this.usersService.findUser(username);

    // Mesma mensagem para utilizador inexistente ou palavra-passe errada
    if (!user || !(await compare(password, user.password))) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    // Só depois de validar a palavra-passe, para não revelar contas inativas
    user.assertCanAuthenticate();

    await this.usersService.registerAccess(user.id);

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      username: user.username,
      userType: user.userType,
      isAdmin: user.isAdmin,
      editPermission: user.editPermission,
      partnerId: user.partnerId,
      areaId: user.areaId,
    });

    // Montado campo a campo: a senha nunca entra no retorno
    return {
      id: user.id!,
      username: user.username,
      regionalId: user.regionalId,
      name: user.name,
      email: user.email,
      accessToken,
      isAdmin: user.isAdmin,
      editPermission: user.editPermission,
      partnerId: user.partnerId,
      areaId: user.areaId, // ver nota abaixo
      userType: user.userType,
    };
  }

  async register(input: RegisterUserInput): Promise<UserRecord> {
    return this.usersService.createUser(input);
  }
}
