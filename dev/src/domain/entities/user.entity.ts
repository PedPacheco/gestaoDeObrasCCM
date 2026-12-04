import { ValidationError } from '../errors/domain.error';

export enum TipoUsuario {
  INTERNO = 'INTERNO',
  PARCEIRA = 'PARCEIRA',
}

export interface UserProps {
  id?: number;
  username: string;
  password: string; // hash bcrypt
  name: string;
  email: string;
  userType: TipoUsuario;
  isAdmin: boolean;
  editPermission: boolean;
  regionalId: number;
  partnerId: number;
  areaId: number | null;
  active: boolean;
  lastAccess?: Date | null;
}

export type CreateUserProps = Pick<
  UserProps,
  | 'username'
  | 'password'
  | 'name'
  | 'email'
  | 'userType'
  | 'isAdmin'
  | 'editPermission'
  | 'regionalId'
  | 'partnerId'
> &
  Partial<Pick<UserProps, 'areaId'>>;

/** Campos que podem ser alterados na atualização de permissões. */
export type UpdatePermissionsProps = Pick<
  UserProps,
  'userType' | 'isAdmin' | 'editPermission' | 'regionalId' | 'partnerId'
> &
  Partial<Pick<UserProps, 'areaId'>>;

export class User {
  readonly id?: number;
  readonly username: string;
  readonly password: string;
  readonly name: string;
  readonly email: string;
  readonly userType: TipoUsuario;
  readonly isAdmin: boolean;
  readonly editPermission: boolean;
  readonly regionalId: number;
  readonly partnerId: number;
  readonly areaId: number | null;
  readonly active: boolean;
  readonly lastAccess?: Date | null;

  /** Só constrói; a validação é feita nas factories que recebem dados novos. */
  private constructor(props: UserProps) {
    this.id = props.id;
    this.username = props.username;
    this.password = props.password;
    this.name = props.name;
    this.email = props.email;
    this.userType = props.userType;
    this.isAdmin = props.isAdmin;
    this.editPermission = props.editPermission;
    this.regionalId = props.regionalId;
    this.partnerId = props.partnerId;
    this.active = props.active;
    this.lastAccess = props.lastAccess ?? null;
    this.areaId = props.userType === TipoUsuario.PARCEIRA ? null : props.areaId;
  }

  static readonly INACTIVITY_LIMIT_DAYS = 60;

  static inactivityCutoffDate(now: Date = new Date()): Date {
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - User.INACTIVITY_LIMIT_DAYS);
    return cutoff;
  }

  /** Novo utilizador: aplica valores por omissão, começa ativo e é validado. */
  static create(props: CreateUserProps): User {
    const user = new User({
      username: props.username,
      password: props.password,
      name: props.name,
      email: props.email,
      userType: props.userType,
      regionalId: props.regionalId,
      partnerId: props.partnerId,
      areaId: props.areaId ?? null,
      isAdmin: props.isAdmin ?? false,
      editPermission: props.editPermission ?? false,
      active: true,
    });

    user.validate();
    return user;
  }

  /** Reconstrói a partir da persistência, sem validar (aceita dados antigos e inativos). */
  static restore(props: UserProps): User {
    return new User(props);
  }

  /**
   * Nova instância com as permissões alteradas, totalmente validada.
   * Se o id_area não for enviado, mantém a área atual.
   */
  updatePermissions(changes: UpdatePermissionsProps): User {
    const user = new User({
      ...this.toProps(),
      ...changes,
      areaId: changes.areaId ?? this.areaId,
    });
    user.validate();
    return user;
  }

  /** Regra de autenticação: chamar no login. */
  assertCanAuthenticate(): void {
    if (!this.active) {
      throw new ValidationError('Usuário está inativo no sistema');
    }
  }

  private validate(): void {
    this.validateInternalUserArea();
  }

  private validateInternalUserArea(): void {
    if (this.userType === TipoUsuario.INTERNO && !this.areaId) {
      throw new ValidationError(
        'Usuários internos devem possuir uma área vinculada.',
      );
    }

    if (this.userType === TipoUsuario.PARCEIRA && !this.partnerId) {
      throw new ValidationError(
        'Usuários Parceiros devem possuir uma parceira vinculada.',
      );
    }
  }

  private toProps(): UserProps {
    return {
      id: this.id,
      username: this.username,
      password: this.password,
      name: this.name,
      email: this.email,
      userType: this.userType,
      isAdmin: this.isAdmin,
      editPermission: this.editPermission,
      regionalId: this.regionalId,
      partnerId: this.partnerId,
      areaId: this.areaId,
      active: this.active,
      lastAccess: this.lastAccess,
    };
  }
}
