export type TipoUsuarioAdmin = "INTERNO" | "PARCEIRA";

export type UserActionType = "edit" | "deactivate" | "reactivate";

export interface AdminUser {
  id: number;
  username: string;
  name: string;
  email: string;
  userType: TipoUsuarioAdmin;
  isAdmin: boolean;
  editPermission: boolean;
  regionalId: number;
  partnerId: number;
  areaId: number | null;
  active: boolean;
  partner: string;
  regional: string;
  area: string;
  lastAccess: string | null;
}

export type AdminUserStatusFilter = "Todos" | "Ativos" | "Desativados";

export const ADMIN_USER_STATUS_OPTIONS: AdminUserStatusFilter[] = [
  "Todos",
  "Ativos",
  "Desativados",
];

export interface AdminUsersAppliedFilters {
  nome: string;
  regionais: string[];
  parceiras: string[];
  areas: string[];
  status: AdminUserStatusFilter;
}
