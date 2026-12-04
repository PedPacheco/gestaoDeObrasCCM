import { z } from "zod";

// ─── Campos partilhados (iguais ao UpdateUserDTO) ─────────────────────
const permissionFields = {
  userType: z.enum(["INTERNO", "PARCEIRA"]),
  isAdmin: z.boolean(),
  editPermission: z.boolean(),
  regionalId: z.number({ message: "A regional é obrigatória" }).int(),
  partnerId: z.number({ message: "A turma é obrigatória" }).int(),
  areaId: z.number().int().optional(),
};

const passwordSchema = z
  .string()
  .min(8, "A senha deve conter no mínimo 8 caracteres")
  .refine((val) => /[A-Z]/.test(val), "A senha deve conter letra maiúscula")
  .refine((val) => /[a-z]/.test(val), "A senha deve conter letra minúscula")
  .refine((val) => /\d/.test(val), "A senha deve conter número");

// ─── Regra partilhada: INTERNO exige área ─────────────────────────────
function requireAreaForInternal(
  data: { userType: "INTERNO" | "PARCEIRA"; areaId?: number },
  ctx: z.RefinementCtx,
) {
  if (data.userType === "INTERNO" && !data.areaId) {
    ctx.addIssue({
      code: "custom",
      message: "A área é obrigatória para usuários internos",
      path: ["areaId"],
    });
  }
}

// ─── Criação ──────────────────────────────────────────────────────────
export const createUserSchema = z
  .object({
    username: z.string().min(1, "O usuário é obrigatório").max(30),
    password: passwordSchema,
    name: z.string().min(1, "O nome é obrigatório").max(100),
    email: z.string().email("E-mail inválido").max(100),
    ...permissionFields,
  })
  .superRefine(requireAreaForInternal);

// ─── Edição (só permissões) ───────────────────────────────────────────
export const updateUserSchema = z
  .object(permissionFields)
  .superRefine(requireAreaForInternal);

export type CreateUserFormData = z.infer<typeof createUserSchema>;
export type UpdateUserFormData = z.infer<typeof updateUserSchema>;
