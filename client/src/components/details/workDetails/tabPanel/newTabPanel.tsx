"use client";

import { useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { storeScheduleDataAction } from "@/actions/services";
import NewModalsManager, {
  NewModalsManagerRef,
} from "@/components/services/modalsManager";
import { useUser } from "@/contexts/userContext";
import { useScheduleHandlers } from "@/hooks/details/useScheduleHandlers";
import { useExecutionServiceForm } from "@/hooks/useExecutionServicesForm";
import { useFeedback } from "@/hooks/useFeedback";

import ExecutionReportPanelItem from "../panelItems/executionReportPanelItem";
import PublicationRestrictionsPanelItem from "../panelItems/publicationRestrictionsPanelItem";
import RejectionsOfSchedulesPanelItem from "../panelItems/rejectionsOfSchedulesPanelItem";
import SchedulePanelItem from "../panelItems/schedulePanelItem";
import { ServicesPanelItem } from "../panelItems/servicesPanelItem";
import WorkCostPanelItem from "../panelItems/workCostPanelItem";
import TabActions from "./tabsActions";

interface CustomTabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

interface NewTabPanelProps {
  workData: Record<string, any>;
  executionReportData: any;
  rejectionsData: Record<string, any>[];
  publicationRestrictionData: Record<string, any>[];
  options: any;
  id: string;
  feasibilityData: any;
}

function CustomTabPanel({
  children,
  value,
  index,
  ...other
}: CustomTabPanelProps) {
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`simple-tabpanel-${index}`}
      aria-labelledby={`simple-tab-${index}`}
      {...other}
      className="overflow-y-auto flex-1"
    >
      {value === index && children}
    </div>
  );
}

export default function NewTabPanel({
  workData,
  executionReportData,
  rejectionsData,
  publicationRestrictionData,
  options,
  id,
  feasibilityData,
}: NewTabPanelProps) {
  const router = useRouter();
  const { permissions } = useUser();
  const { showError } = useFeedback();
  const modalsRef = useRef<NewModalsManagerRef>(null);

  const [value, setValue] = useState<number>(1);
  const [data, setData] = useState<Record<string, any>>(workData);
  const [isOpeningSchedule, setIsOpeningSchedule] = useState(false);

  const [editingExecutionReport, setEditingExecutionReport] = useState<any>();

  const isAreaAllowed =
    permissions?.areaId != null && [8, 2].includes(Number(permissions.areaId));

  const canSeeTab = isAreaAllowed || permissions?.userType === "PARCEIRA";

  const executionForm = useExecutionServiceForm({
    enabled: false,
    executionReportDataExisting: editingExecutionReport,
  });

  const {
    handleConfirm,
    handleDelete,
    handleExecutionReportDelete,
    handleValidated,
    handleReject,
    rejectedSchedule,
    setConfirmedSchedule,
    setValidatedSchedule,
    setRejectedSchedule,
  } = useScheduleHandlers({
    data,
    workId: id,
  });

  useEffect(() => {
    if (workData) setData(workData);
  }, [workData]);

  useEffect(() => {
    if (!permissions) return;

    const tab = localStorage.getItem("tab");

    const defaultTab = canSeeTab && tab ? Number(tab) : 1;

    setValue(defaultTab);
    localStorage.setItem("tab", String(defaultTab));
  }, [permissions, canSeeTab]);

  const handleChange = (_: React.SyntheticEvent, newValue: number) => {
    const allowedTabs = [
      ...(canSeeTab ? [0] : []),
      1,
      2,
      3,
      4,
      ...(canSeeTab ? [5] : []),
    ];

    if (!allowedTabs.includes(newValue)) return;

    setValue(newValue);
    localStorage.setItem("tab", newValue.toString());
  };

  const openSchedule = async (
    scheduleData: any,
    statusSchedule: string,
    workId: string,
  ): Promise<void> => {
    if (isOpeningSchedule) return;

    setIsOpeningSchedule(true);

    try {
      const result = await storeScheduleDataAction(
        scheduleData,
        data.id_status,
        statusSchedule,
        data.ordem_dcim,
      );

      if (!result.success) {
        showError(result.error);
        return;
      }

      router.push(`/servicos/${workId}`);
    } catch (error: unknown) {
      showError(
        error instanceof Error
          ? error.message
          : "Não foi possível abrir a programação.",
      );
    } finally {
      setIsOpeningSchedule(false);
    }
  };

  const handleNewSchedule = () => {
    void openSchedule(null, "", workData.id);
  };

  const handleEditSchedule = (scheduleData: any) => {
    void openSchedule(
      scheduleData,
      scheduleData.status_programacao,
      workData.id,
    );
  };

  const handleEditExecutionReport = (executionData: any) => {
    modalsRef.current?.handleExecutionDialog(true);
    setEditingExecutionReport(executionData);
  };

  const handleCloseDialog = () => {
    executionForm.resetForm();
    modalsRef.current?.handleExecutionDialog(false);
  };

  return (
    <div className="w-full xl:h-full flex justify-center items-start pb-6">
      <div className="w-[95%] mx-auto max-h-[620px] min-h-[620px] xl:max-h-full xl:h-[90%] shadow-lg flex flex-col">
        <div className="border-b border-solid border-zinc-300">
          <TabActions
            onConfirm={handleConfirm}
            onValidate={handleValidated}
            onRejected={() => modalsRef.current?.handleRejectedModalOpen(true)}
            onNewSchedule={handleNewSchedule}
            isOpeningSchedule={isOpeningSchedule}
            permissions={permissions}
            statusWork={data?.id_status}
            valueTab={value}
            handleChange={handleChange}
            feasibilityData={feasibilityData}
            canSeeTabs={canSeeTab}
          />
        </div>

        <div className="flex flex-1 overflow-auto">
          <Suspense fallback={<p>carregando informações....</p>}>
            {canSeeTab && (
              <CustomTabPanel value={value} index={0}>
                <WorkCostPanelItem data={data} />
              </CustomTabPanel>
            )}

            <CustomTabPanel value={value} index={1}>
              <SchedulePanelItem
                data={data.programacoes}
                onEdit={handleEditSchedule}
                onDelete={(id) =>
                  modalsRef.current?.openConfirmDeleteSchedule(id)
                }
                statusWork={data.id_status}
                setConfirmedSchedule={setConfirmedSchedule}
                setValidatedSchedule={setValidatedSchedule}
                setRejectedSchedule={setRejectedSchedule}
                setData={setData}
              />
            </CustomTabPanel>

            <CustomTabPanel value={value} index={2}>
              <RejectionsOfSchedulesPanelItem data={rejectionsData} />
            </CustomTabPanel>

            <CustomTabPanel value={value} index={3}>
              <ExecutionReportPanelItem
                data={executionReportData}
                onDelete={(id) =>
                  modalsRef.current?.openConfirmDeleteExecution(id)
                }
                onEdit={handleEditExecutionReport}
              />
            </CustomTabPanel>

            <CustomTabPanel value={value} index={4}>
              <PublicationRestrictionsPanelItem
                data={publicationRestrictionData}
              />
            </CustomTabPanel>

            {canSeeTab && (
              <CustomTabPanel value={value} index={5}>
                <ServicesPanelItem services={workData.servicos} />
              </CustomTabPanel>
            )}
          </Suspense>
        </div>
      </div>

      <NewModalsManager
        ref={modalsRef}
        rejectedSchedule={rejectedSchedule}
        handleReject={handleReject}
        onConfirmDelete={handleDelete}
        onConfirmExecutionDelete={handleExecutionReportDelete}
        executionForm={executionForm}
        onCloseDialog={handleCloseDialog}
        options={options}
      />
    </div>
  );
}
