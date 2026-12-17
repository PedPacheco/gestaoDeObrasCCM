import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { UsersService } from 'src/application/usecases/users.service';
import {
  AreaEditGuard,
  AreaViewGuard,
} from 'src/core/guards/newPermission.guard';
import {
  RegisterUserDTO,
  UpdateUserDTO,
  UpdateUserStatusDTO,
  UserSafeResponseDTO,
} from '../dtos/userDTO';

import {
  AuthenticatedRequest,
  UserAdminCreateResponse,
  UserDeactivateResponse,
  UserListResponse,
} from '../types';

@Controller('user')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get()
  @UseGuards(AreaViewGuard({ adminOnly: true }))
  async list(): Promise<UserListResponse> {
    const users = await this.usersService.listUsers();

    return {
      statusCode: HttpStatus.OK,
      message: 'Usuários listados com sucesso',
      data: users.map((user) =>
        plainToInstance(UserSafeResponseDTO, user, {
          excludeExtraneousValues: true,
        }),
      ),
    };
  }

  @Post()
  @UseGuards(AreaEditGuard({ adminOnly: true }))
  async create(@Body() dto: RegisterUserDTO): Promise<UserAdminCreateResponse> {
    const user = await this.usersService.createUser(dto);

    return {
      statusCode: HttpStatus.CREATED,
      message: 'Usuário cadastrado com sucesso',
      data: plainToInstance(UserSafeResponseDTO, user, {
        excludeExtraneousValues: true,
      }),
    };
  }

  @Patch('/:id/status')
  @UseGuards(AreaEditGuard({ adminOnly: true }))
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() { active }: UpdateUserStatusDTO,
    @Req() req: AuthenticatedRequest,
  ): Promise<UserDeactivateResponse> {
    await this.usersService.updateStatus(id, active, req.user.sub);

    return {
      statusCode: HttpStatus.OK,
      message: 'Usuário reativado com sucesso',
    };
  }

  @Patch('/:id')
  @UseGuards(AreaEditGuard({ adminOnly: true }))
  async updateUser(
    @Param('id', ParseIntPipe) id: number,
    @Body() data: UpdateUserDTO,
  ) {
    const user = await this.usersService.updateUserPermissions(id, data);

    return {
      statusCode: HttpStatus.OK,
      message: 'Permissão do usuário atualizada com sucesso',
      data: plainToInstance(UserSafeResponseDTO, user, {
        excludeExtraneousValues: true,
      }),
    };
  }
}
