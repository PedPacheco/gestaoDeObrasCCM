import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule as NestScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';

import { CustomExceptionFilter } from './core/error/customExpection.filter';
import { AuthGuard } from './core/guards/auth.guard';
import { CustomValidationPipe } from './core/pipes/customValidation.pipe';
import { PrismaModule } from './infra/prisma/prisma.module';
import { AdvancePartnerModule } from './interface/modules/advancePartner.module';
import { AuthModule } from './interface/modules/auth.module';
import { AuxiliaryBaseModule } from './interface/modules/auxiliaryBase.module';
import { CapexModule } from './interface/modules/capex.module';
import { ContingencyModule } from './interface/modules/contingency.module';

import { SigoThrottlerGuard } from './core/guards/sigoThrottler.guard';
import { ObservabilityModule } from './infra/observability/observability.module';
import { complaintsAndOmbudsmansOfficeModule } from './interface/modules/complaintsAndOmbudsmansOffice.module';
import { D5NotesModule } from './interface/modules/d5Notes.module';
import { EntryModule } from './interface/modules/entry.module';
import { EquipmentsModule } from './interface/modules/equipments.module';
import { ErrorsReportModule } from './interface/modules/errorsReport.module';
import { ExecutionCapacityModule } from './interface/modules/executionCapacity.module';
import { ExecutionReportModule } from './interface/modules/executionReport.module';
import { ExportModule } from './interface/modules/export.module';
import { FeasibilityModule } from './interface/modules/feasibility.module';
import { FiltersModule } from './interface/modules/filters.module';
import { ForecastModule } from './interface/modules/forecast.module';
import { GoalsModule } from './interface/modules/goals.module';
import { LoggerModule } from './interface/modules/logger.module';
import { RestrictionsModule } from './interface/modules/restrictions.module';
import { ScheduleModule } from './interface/modules/schedule.module';
import { UsersModule } from './interface/modules/users.module';
import { WorksModule } from './interface/modules/works.module';
import { WorksServicesModule } from './interface/modules/worksServices.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: './.env',
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: Number(config.get('THROTTLE_TTL_MS') ?? 60000),
          limit: Number(config.get('THROTTLE_LIMIT') ?? 300),
        },
      ],
    }),
    NestScheduleModule.forRoot(),
    ObservabilityModule,
    WorksModule,
    PrismaModule,
    AuthModule,
    UsersModule,
    GoalsModule,
    FiltersModule,
    FeasibilityModule,
    EntryModule,
    ExportModule,
    ScheduleModule,
    WorksServicesModule,
    ExecutionReportModule,
    AuxiliaryBaseModule,
    CapexModule,
    ExecutionCapacityModule,
    ErrorsReportModule,
    RestrictionsModule,
    EquipmentsModule,
    ForecastModule,
    AdvancePartnerModule,
    ContingencyModule,
    LoggerModule,
    D5NotesModule,
    complaintsAndOmbudsmansOfficeModule,
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => {
        const secret = config.get<string>('JWT_SECRECT');
        return {
          secret,
          signOptions: { expiresIn: '6h' },
        };
      },
    }),
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: SigoThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_FILTER,
      useClass: CustomExceptionFilter,
    },
    {
      provide: APP_PIPE,
      useValue: new CustomValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    },
  ],
})
export class AppModule {}
