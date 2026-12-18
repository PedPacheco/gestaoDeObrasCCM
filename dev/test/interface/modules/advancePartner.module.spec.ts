import { PrismaModule } from 'src/infra/prisma/prisma.module';

import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from 'src/infra/generated/prisma/client';
import { DbSchema } from 'src/infra/prisma/dbSchema.provider';
import { AdvancePartnerModule } from 'src/interface/modules/advancePartner.module';
import { InactiveUsersScheduler } from 'src/interface/schedulers/inactiveUsers.scheduler';

describe('AdvancePartnerModule', () => {
  let module: TestingModule;
  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [AdvancePartnerModule, PrismaModule],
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
