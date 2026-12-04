import type { User } from '../entities/user.entity';
import {
  UserListItemRecord,
  UserRecord,
  UserWithPasswordRecord,
} from '../types';

export interface IUserRepository {
  findByUsernameWithPassword(
    username: string,
  ): Promise<UserWithPasswordRecord | null>;
  findById(id: number): Promise<User | null>;
  findAll(): Promise<UserListItemRecord[]>;
  existsByUsername(username: string): Promise<boolean>;
  create(user: User): Promise<UserRecord>;
  updatePermissions(user: User): Promise<UserRecord>;
  updateStatus(id: number, active: boolean): Promise<void>;
  updateLastAccess(id: number, lastAccess: Date): Promise<void>;
  deactivateInactiveUsers(cutoffDate: Date): Promise<number>;
}

export const USER_REPOSITORY = Symbol('UserRepository');
