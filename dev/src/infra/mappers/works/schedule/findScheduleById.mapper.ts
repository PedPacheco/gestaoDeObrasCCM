import moment from 'moment';
import { WorkSchedule } from 'src/domain/entities/schedules/workSchedule.entity';
import { ScheduleSnapshotRow } from 'src/infra/types';

export function FindScheduleByIdToDomain(
  row: ScheduleSnapshotRow,
): WorkSchedule {
  return WorkSchedule.restore({
    id: row.id,
    workId: row.id_obra,
    statusId: row.id_status_programacao,
    dataProg: moment(row.data_prog).toDate(),
    startTime: moment(row.hora_ini).toDate(),
    finishTime: moment(row.hora_ter).toDate(),
    prog: row.prog,
    exec: row.exec ?? undefined,
    numDp: row.num_dp ?? undefined,
    equipment: row.equip_desligado ?? undefined,
    lvTeam: row.equipe_linha_viva,
    lmTeam: row.equipe_linha_morta,
    regulTeam: row.equipe_regularizacao,
    serviceType: row.tipo_servico ?? undefined,
    observation: row.observacao_programacao ?? undefined,
    rejected: row.reprovada,
  });
}
