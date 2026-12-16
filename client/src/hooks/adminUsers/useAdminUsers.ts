"use client";

import {
  createUserAction,
  getUsers,
  setUserStatusAction,
  updateUserAction,
} from "@/actions/adminUsers";
import { ActionResult } from "@/actions/serverApi";
import { AdminUser } from "@/types/adminUsers";
import {
  CreateUserFormData,
  UpdateUserFormData,
} from "@/validations/validationUser";
import { useCallback, useState } from "react";

export function useAdminUsers(initialUsers: AdminUser[] = []) {
  const [users, setUsers] = useState<AdminUser[]>(initialUsers);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  async function runMutation<T>(mutation: () => Promise<T>): Promise<T> {
    setIsMutating(true);
    try {
      return await mutation();
    } finally {
      setIsMutating(false);
    }
  }

  const refreshUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const result = await getUsers();

    if (!result.success) {
      setError(result.error);
    } else {
      setUsers(result.data ?? []);
    }

    setIsLoading(false);
  }, []);

  async function createUser(
    payload: CreateUserFormData,
  ): Promise<ActionResult<AdminUser>> {
    return runMutation(async () => {
      const result = await createUserAction(payload);

      if (result.success && result.data) {
        const createdUser = result.data;
        setUsers((prev) => [...prev, createdUser]);
      }

      return result;
    });
  }

  async function updateUser(
    id: number,
    payload: UpdateUserFormData,
  ): Promise<ActionResult<AdminUser>> {
    return runMutation(async () => {
      const result = await updateUserAction(id, payload);

      if (result.success) {
        await refreshUsers();
      }

      return result;
    });
  }

  async function setUserStatus(
    id: number,
    active: boolean,
  ): Promise<ActionResult<AdminUser>> {
    return runMutation(async () => {
      const result = await setUserStatusAction(id, active);

      if (result.success) {
        setUsers((prev) =>
          prev.map((existing) =>
            existing.id === id
              ? {
                  ...existing,
                  ...result.data,
                  active,
                  // ao reativar, o backend reinicia o último acesso
                  lastAccess: active
                    ? new Date().toISOString()
                    : existing.lastAccess,
                }
              : existing,
          ),
        );
      }

      return result;
    });
  }

  return {
    users,
    isLoading,
    isMutating,
    error,
    refreshUsers,
    createUser,
    updateUser,
    setUserStatus,
  };
}
