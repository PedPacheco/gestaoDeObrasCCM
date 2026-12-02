"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Checkbox, FormControlLabel, MenuItem, TextField } from "@mui/material";
import { useEffect, useRef } from "react";
import { Controller, Resolver, useForm } from "react-hook-form";

import { ButtonComponent } from "@/components/common/Button";
import ModalComponent from "@/components/common/Modal";
import { AdminUser } from "@/types/adminUsers";

import { EXCLUDE_PARCEIRAS } from "@/constants/excludePartners";
import { FiltersInterface } from "@/types/genericFilterSchema";
import {
  CreateUserFormData,
  createUserSchema,
  UpdateUserFormData,
  updateUserSchema,
} from "@/validations/validationUser";

interface UserFormModalProps {
  open: boolean;
  isMutating: boolean;
  onClose: () => void;
  onCreate: (payload: CreateUserFormData) => void;
  onUpdate: (id: number, payload: UpdateUserFormData) => void;
  filters: FiltersInterface;
  user?: AdminUser | null;
}

const EMPTY_FORM: Partial<CreateUserFormData> = {
  username: "",
  name: "",
  email: "",
  password: "",
  userType: "INTERNO",
  regionalId: undefined,
  partnerId: undefined,
  areaId: undefined,
  isAdmin: false,
  editPermission: false,
};

function FormSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-l-2 border-[#53FF75] pl-4">
      <h3 className="text-sm font-semibold text-zinc-500 mb-3">{title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{children}</div>
    </div>
  );
}

export function UserFormModal({
  open,
  isMutating,
  onClose,
  onCreate,
  onUpdate,
  filters,
  user,
}: UserFormModalProps) {
  const isEditing = !!user;

  const isEditingRef = useRef(isEditing);
  isEditingRef.current = isEditing;

  const resolver: Resolver<CreateUserFormData> = (values, context, options) => {
    const schema = isEditingRef.current ? updateUserSchema : createUserSchema;
    return (zodResolver(schema) as Resolver<CreateUserFormData>)(
      values,
      context,
      options,
    );
  };

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    setValue,
    formState: { errors },
  } = useForm<CreateUserFormData>({
    resolver,
    defaultValues: EMPTY_FORM,
  });

  const userType = watch("userType");
  const isPartner = userType === "PARCEIRA";

  useEffect(() => {
    if (!open) return;

    reset(
      user
        ? {
            username: user.username,
            name: user.name,
            email: user.email,
            password: "",
            userType: user.userType,
            regionalId: user.regionalId ?? undefined,
            partnerId: user.partnerId ?? undefined,
            areaId: user.areaId ?? undefined,
            isAdmin: user.isAdmin,
            editPermission: user.editPermission,
          }
        : EMPTY_FORM,
    );
  }, [open, user, reset]);
  useEffect(() => {
    if (isPartner) setValue("areaId", undefined, { shouldValidate: false });
  }, [isPartner, setValue]);

  function handleClose() {
    reset(EMPTY_FORM);
    onClose();
  }

  function handleFormSubmit(data: CreateUserFormData) {
    // Os mesmos campos nos dois modos
    const permissions: UpdateUserFormData = {
      userType: data.userType,
      isAdmin: data.isAdmin,
      editPermission: data.editPermission,
      regionalId: data.regionalId,
      partnerId: data.partnerId,
      areaId: data.userType === "INTERNO" ? data.areaId : undefined,
    };

    if (isEditing && user) {
      onUpdate(user.id, permissions);
      return;
    }

    onCreate({
      username: data.username,
      password: data.password,
      name: data.name,
      email: data.email,
      ...permissions,
    });
  }

  return (
    <ModalComponent
      open={open}
      onClose={handleClose}
      title={isEditing ? "Editar usuário" : "Novo usuário"}
    >
      <form
        onSubmit={handleSubmit(handleFormSubmit)}
        className="flex flex-col gap-6 pb-4"
      >
        <FormSection title="Dados pessoais">
          <div className="sm:col-span-2 grid grid-cols-1 gap-4 md:grid-flow-col md:auto-cols-fr">
            <TextField
              label="Usuário"
              {...register("username")}
              error={!!errors.username}
              helperText={errors.username?.message}
              disabled={isEditing}
              fullWidth
            />
            <TextField
              label="Nome"
              {...register("name")}
              error={!!errors.name}
              helperText={errors.name?.message}
              disabled={isEditing}
              fullWidth
            />
            <TextField
              label="E-mail"
              {...register("email")}
              error={!!errors.email}
              helperText={errors.email?.message}
              disabled={isEditing}
              fullWidth
            />
            {!isEditing && (
              <TextField
                label="Senha"
                type="password"
                autoComplete="new-password"
                {...register("password")}
                error={!!errors.password}
                helperText={errors.password?.message}
                fullWidth
              />
            )}
          </div>
        </FormSection>

        <FormSection title="Acesso e permissões">
          <div className="sm:col-span-2 grid grid-cols-1 gap-4 md:grid-flow-col md:auto-cols-fr">
            <Controller
              name="userType"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  select
                  label="Tipo de usuário"
                  error={!!errors.userType}
                  helperText={errors.userType?.message}
                  fullWidth
                >
                  <MenuItem value="INTERNO">Interno</MenuItem>
                  <MenuItem value="PARCEIRA">Parceira</MenuItem>
                </TextField>
              )}
            />

            <Controller
              name="regionalId"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  select
                  label="Regional"
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(Number(e.target.value))}
                  error={!!errors.regionalId}
                  helperText={errors.regionalId?.message}
                  fullWidth
                >
                  {(filters.regional ?? []).map((item: any) => (
                    <MenuItem key={item.id} value={Number(item.id)}>
                      {item.regional}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />

            <Controller
              name="partnerId"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  select
                  label="Turma / Parceira"
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(Number(e.target.value))}
                  error={!!errors.partnerId}
                  helperText={errors.partnerId?.message}
                  fullWidth
                >
                  {(
                    filters.parceira?.filter(
                      (item) =>
                        !EXCLUDE_PARCEIRAS.has(item.turma.toUpperCase().trim()),
                    ) ?? []
                  ).map((item: any) => (
                    <MenuItem key={item.id} value={Number(item.id)}>
                      {item.turma}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />

            <Controller
              name="areaId"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  select
                  label="Área"
                  value={field.value ?? ""}
                  onChange={(e) => field.onChange(Number(e.target.value))}
                  disabled={isPartner}
                  error={!!errors.areaId}
                  helperText={
                    errors.areaId?.message ??
                    (isPartner
                      ? "Não se aplica a usuários de parceira"
                      : undefined)
                  }
                  fullWidth
                >
                  {(filters.area ?? []).map((item: any) => (
                    <MenuItem key={item.id} value={Number(item.id)}>
                      {item.nome}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
          </div>

          <div className="sm:col-span-2 flex flex-col sm:flex-row gap-1 sm:gap-6 bg-zinc-50 rounded-md px-4 py-2">
            <Controller
              name="isAdmin"
              control={control}
              render={({ field }) => (
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                    />
                  }
                  label="Administrador"
                />
              )}
            />
            <Controller
              name="editPermission"
              control={control}
              render={({ field }) => (
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={!!field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                    />
                  }
                  label="Permissão de edição"
                />
              )}
            />
          </div>
        </FormSection>

        <div className="flex justify-end gap-3 mt-2 border-t border-zinc-200 pt-4">
          <ButtonComponent
            text="Cancelar"
            onClick={handleClose}
            type="button"
            styled="!bg-transparent !text-zinc-600 hover:!bg-zinc-100"
          />
          <ButtonComponent
            text={isMutating ? "Salvando..." : "Salvar"}
            type="submit"
            disabled={isMutating}
          />
        </div>
      </form>
    </ModalComponent>
  );
}
