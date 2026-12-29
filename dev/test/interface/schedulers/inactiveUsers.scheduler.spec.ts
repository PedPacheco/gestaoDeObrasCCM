import { Logger } from '@nestjs/common';
import 'reflect-metadata';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';

import type { UsersService } from 'src/application/usecases/users.service';
import { User } from 'src/domain/entities/user.entity';
import type { MetricsService } from 'src/infra/observability/metrics.service';
import { InactiveUsersScheduler } from 'src/interface/schedulers/inactiveUsers.scheduler';
// Adjust the path to where the scheduler actually lives

describe('InactiveUsersScheduler', () => {
  let scheduler: InactiveUsersScheduler;
  let usersService: { deactivateInactiveUsers: ReturnType<typeof vi.fn> };
  let metrics: { trackJob: ReturnType<typeof vi.fn> };
  let logSpy: MockInstance<Logger['log']>;
  let errorSpy: MockInstance<Logger['error']>;

  beforeEach(() => {
    usersService = { deactivateInactiveUsers: vi.fn() };
    metrics = {
      trackJob: vi.fn((_job, fn) => fn()),
    };
    scheduler = new InactiveUsersScheduler(
      usersService as unknown as UsersService,
      metrics as unknown as MetricsService,
    );

    logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // -------------------------------------------------------------------------
  // Cron configuration
  // -------------------------------------------------------------------------
  describe('cron configuration', () => {
    const handler =
      InactiveUsersScheduler.prototype.handleDeactivateInactiveUsers;

    it('should be scheduled every day at 03:00 in the America/Sao_Paulo timezone', () => {
      const options = Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', handler);

      expect(options).toMatchObject({
        cronTime: '0 3 * * *',
        timeZone: 'America/Sao_Paulo',
      });
    });

    it('should register the job under the "deactivate-inactive-users" name', () => {
      expect(Reflect.getMetadata('SCHEDULER_NAME', handler)).toBe(
        'deactivate-inactive-users',
      );
    });
  });

  // -------------------------------------------------------------------------
  // handleDeactivateInactiveUsers
  // -------------------------------------------------------------------------
  describe('handleDeactivateInactiveUsers', () => {
    it('should deactivate inactive users and log the total', async () => {
      usersService.deactivateInactiveUsers.mockResolvedValue(5);

      await scheduler.handleDeactivateInactiveUsers();

      expect(usersService.deactivateInactiveUsers).toHaveBeenCalledTimes(1);
      expect(metrics.trackJob).toHaveBeenCalledWith(
        'deactivate-inactive-users',
        expect.any(Function),
      );
      expect(logSpy).toHaveBeenCalledWith(
        `5 usuário(s) desativado(s) por ${User.INACTIVITY_LIMIT_DAYS} dias sem login`,
      );
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('should log a total of zero when no user is deactivated', async () => {
      usersService.deactivateInactiveUsers.mockResolvedValue(0);

      await scheduler.handleDeactivateInactiveUsers();

      expect(logSpy).toHaveBeenCalledWith(
        `0 usuário(s) desativado(s) por ${User.INACTIVITY_LIMIT_DAYS} dias sem login`,
      );
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('should log the error stack when the service throws an Error', async () => {
      const error = new Error('Database unavailable');
      usersService.deactivateInactiveUsers.mockRejectedValue(error);

      await scheduler.handleDeactivateInactiveUsers();

      expect(errorSpy).toHaveBeenCalledWith(
        'Falha ao desativar usuários inativos',
        error.stack,
      );
      expect(logSpy).not.toHaveBeenCalled();
    });

    it('should stringify the error when the service throws a non-Error value', async () => {
      usersService.deactivateInactiveUsers.mockRejectedValue(
        'unexpected failure',
      );

      await scheduler.handleDeactivateInactiveUsers();

      expect(errorSpy).toHaveBeenCalledWith(
        'Falha ao desativar usuários inativos',
        'unexpected failure',
      );
      expect(logSpy).not.toHaveBeenCalled();
    });

    it('should not rethrow errors so the scheduler keeps running', async () => {
      usersService.deactivateInactiveUsers.mockRejectedValue(new Error('boom'));

      await expect(
        scheduler.handleDeactivateInactiveUsers(),
      ).resolves.toBeUndefined();
    });
  });
});
