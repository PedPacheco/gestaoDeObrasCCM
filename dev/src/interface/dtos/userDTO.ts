import { Exclude, Expose } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TipoUsuario } from 'src/domain/entities/user.entity';

@Exclude()
export class RegisterUserResponseDTO {
  @Expose()
  id: number;

  @Expose()
  username: string;
}

@Exclude()
export class UserSafeResponseDTO {
  @Expose()
  id: number;

  @Expose()
  username: string;

  @Expose()
  name: string;

  @Expose()
  email: string;

  @Expose()
  userType: TipoUsuario;

  @Expose()
  isAdmin: boolean;

  @Expose()
  editPermission: boolean;

  @Expose()
  regionalId: number;

  @Expose()
  partnerId: number;

  @Expose()
  areaId: number | null;

  @Expose()
  active: boolean;

  @Expose()
  lastAccess: Date | null;

  @Expose()
  regional: string;

  @Expose()
  partner: string;

  @Expose()
  area: string | null;
}

@Exclude()
export class LoginUserResponseDTO {
  @Expose()
  id: number;

  @Expose()
  username: string;

  @Expose()
  regionalId: number;

  @Expose()
  name: string;

  @Expose()
  email: string;

  @Expose()
  userType: string;

  @Expose()
  isAdmin: boolean;

  @Expose()
  editPermission: boolean;

  @Expose()
  partnerId: number;

  @Expose()
  areaId: number;
}

export class LoginUserDTO {
  @IsString()
  @IsNotEmpty()
  user: string;

  @IsString()
  @IsNotEmpty()
  password: string;
}

export class RegisterUserDTO {
  @IsNotEmpty()
  @IsString()
  @MaxLength(30)
  username: string;

  @IsString()
  @MinLength(8)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message: 'A senha deve possuir letra maiúscula, minúscula e número',
  })
  password?: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  name: string;

  @IsNotEmpty()
  @IsEmail()
  @MaxLength(100)
  email: string;

  @IsNotEmpty()
  @IsEnum(TipoUsuario)
  userType: TipoUsuario;

  @IsBoolean()
  isAdmin: boolean = false;

  @IsBoolean()
  editPermission: boolean = false;

  @IsNotEmpty()
  @IsNumber()
  regionalId: number;

  @IsNotEmpty()
  @IsNumber()
  partnerId: number;

  @IsNumber()
  @IsOptional()
  areaId?: number;
}

export class UpdateUserDTO {
  @IsNotEmpty()
  @IsEnum(TipoUsuario)
  userType: TipoUsuario;

  @IsBoolean()
  isAdmin: boolean = false;

  @IsBoolean()
  editPermission: boolean = false;

  @IsNotEmpty()
  @IsNumber()
  regionalId: number;

  @IsNotEmpty()
  @IsNumber()
  partnerId: number;

  @IsNumber()
  @IsOptional()
  areaId?: number;
}

export class UpdateUserStatusDTO {
  @IsBoolean()
  active: boolean;
}
