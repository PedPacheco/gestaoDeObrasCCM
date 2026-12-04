import { Prisma } from 'src/infra/generated/prisma/client';

// ---------- selects ----------

/** Select seguro: nunca inclui a senha. Usado nas leituras e nos retornos. */
export const userSelect = {
  id: true,
  username: true,
  nome: true,
  email: true,
  tipo_usuario: true,
  is_admin: true,
  permissao_edicao: true,
  ativo: true,
  id_regional: true,
  id_turma: true,
  id_area: true,
  ultimo_acesso: true,
} satisfies Prisma.novo_tabela_usuariosSelect;

/** Só para o login (comparação do hash). */
export const userWithPasswordSelect = {
  ...userSelect,
  senha: true,
} satisfies Prisma.novo_tabela_usuariosSelect;

/** Todos os campos necessários para reconstruir a entidade User. */
export const userDomainSelect = userWithPasswordSelect;

/** Listagem: select seguro + nomes das relações. */
export const userListSelect = {
  ...userSelect,
  regionais: { select: { regional: true } },
  turmas: { select: { turma: true } },
  areas: { select: { nome: true } },
} satisfies Prisma.novo_tabela_usuariosSelect;

// ---------- rows ----------
export type UserRow = Prisma.novo_tabela_usuariosGetPayload<{
  select: typeof userSelect;
}>;

export type UserWithPasswordRow = Prisma.novo_tabela_usuariosGetPayload<{
  select: typeof userWithPasswordSelect;
}>;

export type UserDomainRow = UserWithPasswordRow;

export type UserListRow = Prisma.novo_tabela_usuariosGetPayload<{
  select: typeof userListSelect;
}>;
