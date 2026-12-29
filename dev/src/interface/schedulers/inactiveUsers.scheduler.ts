import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { UsersService } from 'src/application/usecases/users.service';
import { User } from 'src/domain/entities/user.entity';
import { MetricsService } from 'src/infra/observability/metrics.service';

@Injectable()
export class InactiveUsersScheduler {
  private readonly logger = new Logger(InactiveUsersScheduler.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly metrics: MetricsService,
  ) {}

  /** Todo dia às 03:00 (horário de Brasília). */
  @Cron('0 3 * * *', {
    name: 'deactivate-inactive-users',
    timeZone: 'America/Sao_Paulo',
  })
  async handleDeactivateInactiveUsers(): Promise<void> {
    try {
      const total = await this.metrics.trackJob(
        'deactivate-inactive-users',
        () => this.usersService.deactivateInactiveUsers(),
      );
      this.logger.log(
        `${total} usuário(s) desativado(s) por ${User.INACTIVITY_LIMIT_DAYS} dias sem login`,
      );
    } catch (error) {
      this.logger.error(
        'Falha ao desativar usuários inativos',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
