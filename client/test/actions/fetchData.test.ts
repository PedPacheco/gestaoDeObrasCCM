import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { fetchData } from "@/actions/fetchData.action";

const mockToken = "mock-token";
const mockBaseUrl = "https://api.exemplo.com/data";
const mockParams = { q: "teste" };
const mockUrl = `${mockBaseUrl}?q=teste`;

vi.mock("@/utils/mountUrl", () => ({
  mountUrl: vi.fn(() => mockUrl),
}));

describe("fetchData", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Deve retornar os dados corretamente quando a resposta for bem-sucedida", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: { nome: "João" } }), {
          status: 200,
        }),
      ),
    );

    const result = await fetchData(mockBaseUrl, mockParams, mockToken);

    expect(result).toEqual({
      success: true,
      token: mockToken,
      data: { nome: "João" },
    });

    expect(global.fetch).toHaveBeenCalledWith(
      mockUrl,
      expect.objectContaining({
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${mockToken}`,
        },
      })
    );
  });

  it("Deve lançar o erro se o token não for encontrado", async () => {
    await expect(fetchData(mockBaseUrl)).rejects.toThrow(
      "Token não foi encontrada"
    );
  });

  it("Deve retornar uma mensagem genérica para respostas HTTP 500", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "Erro interno" }), {
          status: 500,
        }),
      ),
    );

    const result = await fetchData(mockBaseUrl, mockParams, mockToken);

    expect(result).toEqual({
      success: false,
      message: "Erro ao buscar os dados",
      token: "mock-token",
    });
  });

  it.each([
    [400, "Parâmetros inválidos"],
    [403, "Acesso negado"],
    [429, "Muitas requisições"],
    [502, "Serviço indisponível"],
  ])("Deve tratar HTTP %i como falha e preservar a mensagem", async (
    status,
    message,
  ) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message }), { status }),
      ),
    );

    const result = await fetchData(mockBaseUrl, mockParams, mockToken);

    expect(result).toEqual({
      success: false,
      message,
      token: mockToken,
    });
  });

  it("Deve usar o status como mensagem quando o corpo de erro não for JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("<html>Bad Gateway</html>", {
          status: 502,
          headers: { "Content-Type": "text/html" },
        }),
      ),
    );

    const result = await fetchData(mockBaseUrl, mockParams, mockToken);

    expect(result).toEqual({
      success: false,
      message: "Erro ao buscar os dados (HTTP 502)",
      token: mockToken,
    });
  });
});
