import { PrismaModule } from 'src/infra/prisma/prisma.module';
import { WorksModule } from 'src/interface/modules/works.module';

import 'dotenv/config';

import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from 'src/infra/generated/prisma/client';
import { DbSchema } from 'src/infra/prisma/dbSchema.provider';
import { LoggerModule } from 'src/interface/modules/logger.module';
import { beforeEach } from 'vitest';
import { InactiveUsersScheduler } from 'src/interface/schedulers/inactiveUsers.scheduler';

process.env.MULTER_DESTINATION ??= './tmp/test-uploads';

describe('WorksModule', () => {
  let module: TestingModule;
  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [WorksModule, PrismaModule, LoggerModule],
    })
      .overrideProvider(InactiveUsersScheduler)
      .useValue({ handleDeactivateInactiveUsers: vi.fn() })
      .overrideProvider(DbSchema)
      .useValue({
        table: (name: string) => Prisma.raw(`schema_teste.${name}`),
      })

      .compile();
  });

  it('should be defined', () => {
    expect(module).toBeDefined();
  });
});
