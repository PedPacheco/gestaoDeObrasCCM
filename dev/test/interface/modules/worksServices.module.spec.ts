import { PrismaModule } from 'src/infra/prisma/prisma.module';
import { WorksServicesModule } from 'src/interface/modules/worksServices.module';

import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from 'src/infra/generated/prisma/client';
import { DbSchema } from 'src/infra/prisma/dbSchema.provider';
import { LoggerModule } from 'src/interface/modules/logger.module';
import { InactiveUsersScheduler } from 'src/interface/schedulers/inactiveUsers.scheduler';

vi.mock('src/shared/multer/multer.config', () => ({
  createMulterConfig: vi.fn().mockReturnValue({
    storage: { mock: true },
  }),
}));

describe('WorksModule', () => {
  let module: TestingModule;
  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [WorksServicesModule, PrismaModule, LoggerModule],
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
