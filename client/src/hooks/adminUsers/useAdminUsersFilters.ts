import { useMemo, useState } from "react";

import {
  AdminUser,
  AdminUserStatusFilter,
  AdminUsersAppliedFilters,
} from "@/types/adminUsers";

const EMPTY_FILTERS: AdminUsersAppliedFilters = {
  nome: "",
  regionais: [],
  parceiras: [],
  areas: [],
  status: "Todos",
};

export function useAdminUsersFilters(users: AdminUser[]) {
  const [nome, setNome] = useState("");
  const [selectedRegionais, setSelectedRegionais] = useState<string[]>([]);
  const [selectedParceiras, setSelectedParceiras] = useState<string[]>([]);
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [status, setStatus] = useState<AdminUserStatusFilter>("Todos");

  const [appliedFilters, setAppliedFilters] =
    useState<AdminUsersAppliedFilters>(EMPTY_FILTERS);

  function applyFilters() {
    setAppliedFilters({
      nome,
      regionais: selectedRegionais,
      parceiras: selectedParceiras,
      areas: selectedAreas,
      status,
    });
  }

  function clearFilters() {
    setNome("");
    setSelectedRegionais([]);
    setSelectedParceiras([]);
    setSelectedAreas([]);
    setStatus("Todos");
    setAppliedFilters(EMPTY_FILTERS);
  }

  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const matchesNome = appliedFilters.nome
        ? user.name.toLowerCase().includes(appliedFilters.nome.toLowerCase()) ||
          user.username
            .toLowerCase()
            .includes(appliedFilters.nome.toLowerCase())
        : true;

      const matchesRegional = appliedFilters.regionais.length
        ? appliedFilters.regionais.includes(user.regional)
        : true;

      const matchesParceira = appliedFilters.parceiras.length
        ? appliedFilters.parceiras.includes(user.partner)
        : true;

      const matchesAreas = appliedFilters.areas.length
        ? appliedFilters.areas.includes(user.area)
        : true;

      const matchesStatus = (() => {
        switch (appliedFilters.status) {
          case "Ativos":
            return user.active;
          case "Desativados":
            return !user.active;
          default:
            return true;
        }
      })();

      return (
        matchesNome &&
        matchesRegional &&
        matchesParceira &&
        matchesStatus &&
        matchesAreas
      );
    });
  }, [users, appliedFilters]);

  return {
    nome,
    setNome,
    selectedRegionais,
    setSelectedRegionais,
    selectedParceiras,
    setSelectedParceiras,
    setSelectedAreas,
    selectedAreas,
    status,
    setStatus,
    applyFilters,
    clearFilters,
    filteredUsers,
  };
}

export type UseAdminUsersFiltersReturn = ReturnType<
  typeof useAdminUsersFilters
>;
