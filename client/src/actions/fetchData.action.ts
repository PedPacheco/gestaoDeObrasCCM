"use server";

import { observedBackendFetch } from "@/observability/metrics";
import { mountUrl } from "@/utils/mountUrl";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function getHttpErrorMessage(response: Response): Promise<string> {
  if (response.status === 500) {
    return "Erro ao buscar os dados";
  }

  const fallbackMessage = `Erro ao buscar os dados (HTTP ${response.status})`;
  const body = await response.text();

  if (!body.trim()) return fallbackMessage;

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch (error) {
    if (error instanceof SyntaxError) return fallbackMessage;
    throw error;
  }

  if (!isRecord(payload)) return fallbackMessage;

  if (typeof payload.message === "string" && payload.message.trim()) {
    return payload.message;
  }

  if (
    Array.isArray(payload.message) &&
    payload.message.every((message) => typeof message === "string")
  ) {
    const message = payload.message.join(", ");
    if (message.trim()) return message;
  }

  return fallbackMessage;
}

export async function fetchData<T>(
  baseUrl: string,
  params?: Record<string, string | boolean | null | number | string[]>,
  token?: string,
  cacheStrategy: { revalidate?: number; cache?: "force-cache" | "no-store" } = {
    revalidate: 1800,
  },
) {
  if (!token) {
    throw new Error("Token não foi encontrada");
  }

  const { cache, revalidate } = cacheStrategy;
  const url = mountUrl(baseUrl, params);

  try {
    const res = await observedBackendFetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      ...(cache ? { cache } : {}),
      ...(!cache && revalidate !== undefined ? { next: { revalidate } } : {}),
    });

    if (!res.ok) {
      return {
        success: false as const,
        message: await getHttpErrorMessage(res),
        token,
      };
    }

    const json = await res.json();
    return { success: true as const, data: json.data ?? json, token };
  } catch (error: unknown) {
    return {
      success: false as const,
      message:
        error instanceof Error ? error.message : "Erro ao buscar os dados",
      token,
    };
  }
}
