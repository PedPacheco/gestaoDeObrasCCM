import { ConflictException } from '@nestjs/common';
import { Prisma } from 'src/infra/generated/prisma/client';
import { PONTO_A_PONTO_PARTNER_ID } from 'src/utils/pointByPoint/serviceType.utils';

const isPointByPointPartner = (partnerId: number | null | undefined): boolean =>
  partnerId != null && PONTO_A_PONTO_PARTNER_ID.includes(Number(partnerId));

/**
 * O modelo de programação da obra (`programacao_ponto_a_ponto`) é derivado da
 * parceira (`id_turma`) e só era gravado na inserção. Ao trocar a parceira, o
 * flag precisa acompanhar — senão a obra passa a usar o fluxo errado (regra 5).
 *
 * Retorna o novo valor do flag (ou `undefined` quando a parceira não muda/não
 * foi informada). Trocar o modelo de uma obra que já tem programações é
 * bloqueado: os itens, contratos e equipes pertencem ao modelo anterior.
 */
export async function resolvePointByPointMode(
  client: Pick<Prisma.TransactionClient, 'obras' | 'programacoes'>,
  workId: number,
  newPartnerId: number,
): Promise<boolean | undefined> {
  const work = await client.obras.findUnique({
    where: { id: workId },
    select: { id_turma: true, programacao_ponto_a_ponto: true },
  });

  if (!work) return undefined;

  if (Number(work.id_turma) === newPartnerId || !newPartnerId) {
    return undefined;
  }

  const currentMode = Boolean(work.programacao_ponto_a_ponto);
  const pointByPointMode = isPointByPointPartner(newPartnerId);

  if (currentMode === pointByPointMode) return pointByPointMode;

  const schedules = await client.programacoes.count({
    where: { id_obra: workId },
  });

  if (schedules === 0) return pointByPointMode;

  // Troca dentro do mesmo grupo numa obra antiga: mantém o modelo atual.
  if (isPointByPointPartner(work.id_turma) === pointByPointMode)
    return undefined;

  throw new ConflictException(
    'Não é possível trocar para uma parceira de outro modelo de programação (ponto a ponto / tradicional) em uma obra que já possui programações.',
  );
}
