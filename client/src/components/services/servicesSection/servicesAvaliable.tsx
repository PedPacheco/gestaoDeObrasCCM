import { useRouter } from "next/navigation";
import {
  Dispatch,
  SetStateAction,
  useEffect,
  useState,
  useTransition,
} from "react";

import { applyAdditonalPlanServices, deleteService } from "@/actions/services";
import { ButtonComponent } from "@/components/common/Button";
import { LoadingComponent } from "@/components/common/Loading";
import { useFeedback } from "@/hooks/useFeedback";
import { FormatCurrency } from "@/utils/formatValue";
import { PlusIcon, TrashIcon } from "@heroicons/react/20/solid";
import {
  Box,
  Checkbox,
  FormControl,
  IconButton,
  MenuItem,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";

import ConfirmationScheduleModalComponent from "@/components/common/confirmationScheduleModal";
import { MATERIAL_OR_SERVICE_OPTIONS } from "@/constants/services/services";
import { useUser } from "@/contexts/userContext";
import { useServicesFilters } from "@/hooks/services/useServicesFilters";
import { ServiceQuantityToBt0Modal } from "./serviceQuantityToBt0Modal";
import { TableFilter } from "./servicesFilters";
import { TeamModal } from "./teamsModal";

interface ServicesAvaliableProps {
  servicesData: any[];
  setServicesData: Dispatch<SetStateAction<any[]>>;
  setScheduledServices: Dispatch<SetStateAction<any[]>>;
  isInsert: boolean;
  statusSchedule: string;
  teams: any[];
  onError: (error: string) => void;
  onSuccess: (success: string, onClose?: () => void) => void;
  workId: number;
  hasOrdemDcim: boolean;
}

const serviceColumns = [
  { key: "material", label: "CÓDIGO" },
  { key: "textoBreve", label: "SERVIÇO/MATERIAL" },
  { key: "tipo", label: "TIPO" },
  { key: "operacao", label: "OPERAÇÃO" },
  { key: "numeroOperacao", label: "N° DA OPERAÇÃO" },
  { key: "descricaoOperacao", label: "DESCRIÇÃO DA OPERAÇÃO" },
  { key: "ponto", label: "PONTO" },
  { key: "qtdePlanejada", label: "PLAN" },
  { key: "viabilizado", label: "VIABILIZADO" },
  { key: "qtdeAdicional", label: "ADICIONAL" },
  { key: "saldoDisponivel", label: "DISPONÍVEL" },
  { key: "qtdeRealizada", label: "REAL" },
  { key: "valorUnit", label: "VALOR UNIT" },
  { key: "valorTotal", label: "VALOR TOTAL" },
];

export function NewServicesAvaliable({
  servicesData,
  setServicesData,
  setScheduledServices,
  statusSchedule,
  teams,
  onError,
  onSuccess,
  workId,
  hasOrdemDcim,
}: ServicesAvaliableProps) {
  const [selectedServices, setSelectedServices] = useState<any[]>([]);
  const [openTeamsModal, setOpenTeamsModal] = useState(false);
  const [openServiceQuantityBt0Modal, setOpenServiceQuantityBt0Modal] =
    useState(false);

  const handleOpenDeleteModal = (item: any) => {
    setItemToDelete(item);
  };

  const [itemToDelete, setItemToDelete] = useState<any | null>(null);

  const [editedServices, setEditedServices] = useState<any[]>([]);

  const [isPending, startTransition] = useTransition();

  const { showError, showSuccess } = useFeedback();

  const { permissions } = useUser();

  const router = useRouter();

  const isDisabled = statusSchedule
    ? ["Concluído", "Cancelado", "Parcial"].includes(statusSchedule)
    : false;

  const {
    materialOrService,
    setMaterialOrService,
    setTableFilters,
    filterOptions,
    applyFilters,
  } = useServicesFilters(editedServices);

  const filteredServicesData = applyFilters(editedServices);

  useEffect(() => {
    setEditedServices(servicesData);
  }, [servicesData]);

  const updateServiceQuantity = (id: number, value: string) => {
    if (!/^\d*([.]\d*)?$/.test(value)) return;

    setEditedServices((prev: any) =>
      prev.map((item: any) =>
        item.id === id
          ? { ...item, qtdeAdicional: value === "" ? null : value }
          : item,
      ),
    );
  };

  const applyAdditional = async () => {
    const data = filteredServicesData.map((service) => ({
      id: service.id,
      additional:
        service.qtdeAdicional == null || service.qtdeAdicional === ""
          ? null
          : Number(service.qtdeAdicional),
    }));

    const response = await applyAdditonalPlanServices(data, workId);

    if (!response.success) {
      onError(response.error);
      return;
    }

    if (response.message) {
      onSuccess(response.message);

      startTransition(() => {
        router.refresh();
      });
      7;
    }
  };

  const handleAddClick = () => {
    if (selectedServices.length === 0) {
      showError("Nenhum serviço selecionado.");
      return;
    }

    if (
      selectedServices.find(
        (item) => item.viabilizado === 0 && item.qtdeAdicional === null,
      )
    ) {
      showError("Serviço selecionado sem valores para execução");
      return;
    }

    if (hasOrdemDcim) {
      setOpenServiceQuantityBt0Modal(true);

      return;
    }

    setOpenTeamsModal(true);
  };

  const handleTeamConfirm = (team: any) => {
    setScheduledServices((prev: any[]) => {
      // adiciona equipa aos serviços selecionados
      const selectedWithTeam = selectedServices.map((service: any) => ({
        ...service,
        idTeam: team.id,
        equipe: team.equipe,
        prog: service.prog ?? null,
        additional: service.additional ?? null,
      }));

      // junta com os já programados
      const merged = [...prev, ...selectedWithTeam];

      // remove duplicados por id (mantém o último, ou seja, o recém-adicionado)
      const map = new Map<number | string, any>();
      merged.forEach((item) => map.set(item.id, item));

      return Array.from(map.values());
    });

    const selectedIds = new Set(selectedServices.map((s: any) => s.id));
    setServicesData((prev: any[]) =>
      prev.filter((service: any) => !selectedIds.has(service.id)),
    );

    setOpenTeamsModal(false);
    setSelectedServices([]); // opcional: limpa seleção após adicionar
  };

  const handleDeleteItem = async (id: number) => {
    const response = await deleteService(id, workId);

    if (!response.success) {
      showError(response.error);
      return;
    }

    showSuccess(response?.message || "Item removido com sucesso", () => {
      startTransition(() => {
        router.refresh();
        setItemToDelete(null);
      });
    });
  };

  const isDisableAfterChangeData = filteredServicesData.some((item) => {
    const original = servicesData.find((service) => service.id === item.id);

    return original?.qtdeAdicional !== item.qtdeAdicional;
  });

  const allSelected = selectedServices.length === filteredServicesData.length;

  const deleteButtonDisabled = (item: any) => {
    return item.qtdePlanejada > 0 && permissions?.tipo_usuario === "PARCEIRA";
  };

  return (
    <>
      <Paper className="flex h-full min-h-0 flex-col p-6">
        {/* Header com botões */}
        <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between">
          <Typography className="text-xl font-semibold text-gray-700">
            SERVIÇOS DISPONÍVEIS PARA PROGRAMAÇÃO
          </Typography>
        </div>

        {/* Filtros */}
        <div className="shrink-0">
          <TableFilter
            fields={[
              {
                label: "Serviço/Material",
                field: "textoBreve",
                options: filterOptions.textoBreve,
              },
              {
                label: "Família",
                field: "descricaoOperacao",
                options: filterOptions.descricaoOperacao,
              },
              {
                label: "Operação",
                field: "operacao",
                options: filterOptions.operacao,
                width: "w-1/6",
              },
              {
                label: "Ponto",
                field: "ponto",
                options: filterOptions.ponto,
                width: "w-32",
              },
            ]}
            onFilter={setTableFilters}
            setMaterialOrService={setMaterialOrService}
            extraFilters={
              <div className="min-w-[160px]">
                <label className="block text-sm font-medium text-gray-600 mb-1">
                  Tipo
                </label>
                <FormControl fullWidth size="small">
                  <Select
                    value={materialOrService}
                    onChange={(e) => setMaterialOrService(e.target.value)}
                    className="bg-white rounded-lg h-[38px]"
                  >
                    {MATERIAL_OR_SERVICE_OPTIONS.map((p) => (
                      <MenuItem key={p} value={p}>
                        {p}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </div>
            }
          />
        </div>

        {/* Tabela — cresce para preencher todo o espaço restante */}
        <TableContainer
          component={Paper}
          sx={{ flex: 1, minHeight: 0, overflow: "auto" }}
        >
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow>
                <TableCell
                  padding="checkbox"
                  sx={{
                    position: "sticky",
                    left: 0,
                    zIndex: 3, // maior que o stickyHeader padrão (z-index 2)
                    backgroundColor: "background.paper",
                  }}
                >
                  <Checkbox
                    checked={allSelected}
                    indeterminate={
                      selectedServices.length > 0 &&
                      selectedServices.length < filteredServicesData.length
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedServices(
                          filteredServicesData.map((s) => ({
                            ...s,
                            prog: Math.round(s.saldoDisponivel * 1000) / 1000,
                            additional: s.qtdeAdicional,
                          })),
                        );
                      } else {
                        setSelectedServices([]);
                      }
                    }}
                  />
                </TableCell>
                <TableCell
                  width={60}
                  className="!text-xs !font-semibold !text-zinc-500"
                >
                  AÇÕES
                </TableCell>
                {serviceColumns.map((header, index) => (
                  <TableCell key={index} className="text-nowrap">
                    {header.label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {isPending ? (
                <TableRow>
                  <TableCell colSpan={9} align="center">
                    <LoadingComponent color="text-black" />
                  </TableCell>
                </TableRow>
              ) : (
                filteredServicesData?.map((row, index) => (
                  <TableRow
                    key={index}
                    hover
                    selected={selectedServices.includes(index)}
                    className="cursor-pointer"
                  >
                    <TableCell
                      padding="checkbox"
                      sx={{
                        position: "sticky",
                        left: 0,
                        zIndex: 1,
                        backgroundColor: "background.paper",
                      }}
                    >
                      <Checkbox
                        checked={selectedServices.some(
                          (item: any) => item.id === row.id,
                        )}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedServices([
                              ...selectedServices,
                              {
                                ...row,
                                prog:
                                  Math.round(row.saldoDisponivel * 1000) / 1000,
                                qtdeAdicional: row.qtdeAdicional,
                              },
                            ]);
                          } else {
                            setSelectedServices(
                              selectedServices.filter(
                                (selected: any) => selected.id !== row.id,
                              ),
                            );
                          }
                        }}
                      />
                    </TableCell>

                    <TableCell>
                      <Tooltip title="Excluir Serviço/Material" placement="top">
                        <span style={{ display: "inline-flex" }}>
                          <IconButton
                            disabled={deleteButtonDisabled(row)}
                            size="small"
                            color="error"
                            onClick={() => handleOpenDeleteModal(row)}
                            sx={{
                              padding: "4px",
                              "&:hover": {
                                backgroundColor: "rgba(211, 47, 47, 0.08)",
                              },
                            }}
                          >
                            <TrashIcon width={24} height={24} />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>

                    {serviceColumns.map((col, index) => {
                      let value = row[col.key];

                      if (col.key === "qtdeAdicional") {
                        return (
                          <TableCell key={index}>
                            <input
                              type="text"
                              className="w-16 rounded border px-2 py-1 text-right"
                              value={value || ""}
                              onChange={(e) =>
                                updateServiceQuantity(row.id, e.target.value)
                              }
                            />
                          </TableCell>
                        );
                      }

                      if (["valorUnit", "valorTotal"].includes(col.key)) {
                        value = FormatCurrency(value);
                      }

                      return (
                        <TableCell key={index} className="text-nowrap">
                          {value}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Botões de ação */}
        <Box className="mt-4 flex justify-end">
          <ButtonComponent
            startIcon={<PlusIcon className="h-5 w-5 text-white" />}
            styled="!mr-4 rounded px-4 px-2 !text-sm "
            onClick={applyAdditional}
            disabled={!isDisableAfterChangeData}
            text="Aplicar Adicional"
          />

          <ButtonComponent
            startIcon={<PlusIcon className="h-5 w-5 " />}
            styled="rounded px-4 px-2 !text-sm"
            onClick={handleAddClick}
            disabled={isDisabled}
            text="Adicionar à programação"
          />
        </Box>
      </Paper>

      <ServiceQuantityToBt0Modal
        onClose={() => setOpenServiceQuantityBt0Modal(false)}
        onConfirm={() => {
          setOpenServiceQuantityBt0Modal(false);
          setOpenTeamsModal(true);
        }}
        open={openServiceQuantityBt0Modal}
        selectedServices={selectedServices}
        onQuantityChange={setSelectedServices}
      />

      <TeamModal
        open={openTeamsModal}
        onClose={() => setOpenTeamsModal(false)}
        onConfirm={handleTeamConfirm}
        teams={teams}
      />

      <ConfirmationScheduleModalComponent
        open={Boolean(itemToDelete)}
        onClose={() => setItemToDelete(null)}
        onConfirm={handleDeleteItem}
        idSchedule={itemToDelete?.id ?? 0}
        title="Excluir serviço/material"
        message={`Deseja realmente excluir "${
          itemToDelete?.textoBreve ?? ""
        }"? Esta ação não poderá ser desfeita.`}
      />
    </>
  );
}
