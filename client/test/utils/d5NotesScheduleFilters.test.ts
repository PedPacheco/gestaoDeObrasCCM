import { buildD5NotesScheduleApiParams } from "@/utils/d5NotesScheduleFilters";

describe("buildD5NotesScheduleApiParams", () => {
  it("restores selection, status, booleans, and dates for a saved filter set", () => {
    expect(
      buildD5NotesScheduleApiParams(
        {
          selectedItems: { idParceira: ["2"] },
          extraFilters: {
            executado: "false",
            pendente: "true",
            reprovada: "false",
            dataInicial: "2026-12-01",
            dataFinal: "2026-12-22",
            statusSap: "Concluído",
          },
        },
        3,
      ),
    ).toEqual({
      idParceira: "2",
      page: "3",
      executado: "false",
      pendente: "true",
      reprovada: "false",
      dataInicial: "01/12/2026",
      dataFinal: "22/12/2026",
      statusSap: "Concluído",
    });
  });

  it("omits empty or unsupported optional values while retaining the page", () => {
    expect(
      buildD5NotesScheduleApiParams(
        {
          extraFilters: {
            executado: "",
            pendente: "invalid",
            dataInicial: "",
            dataFinal: "not-a-date",
            statusSap: "",
          },
        },
        0,
      ),
    ).toEqual({ page: "0" });
  });

  it("builds a page-only request when no filters are saved", () => {
    expect(buildD5NotesScheduleApiParams(undefined, 0)).toEqual({
      page: "0",
    });
  });
});
