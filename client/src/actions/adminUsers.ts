"use server";

import { AdminUser } from "@/types/adminUsers";
import {
  CreateUserFormData,
  UpdateUserFormData,
} from "@/validations/validationUser";
import { ActionResult, serverApiRequest } from "./serverApi";

export async function getUsers(): Promise<ActionResult<AdminUser[]>> {
  return serverApiRequest("/user");
}

export async function createUserAction(
  payload: CreateUserFormData,
): Promise<ActionResult<AdminUser>> {
  return serverApiRequest("/user", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateUserAction(
  id: number,
  payload: UpdateUserFormData,
): Promise<ActionResult<AdminUser>> {
  return serverApiRequest(`/user/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function setUserStatusAction(
  id: number,
  active: boolean,
): Promise<ActionResult<AdminUser>> {
  return serverApiRequest(`/user/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ active }),
  });
}
