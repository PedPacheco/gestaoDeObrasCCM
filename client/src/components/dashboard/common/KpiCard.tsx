import { ReactNode } from "react";

interface SubItens {
  subLabel: string;
  subValue: string;
}

export function KpiCard({
  label,
  sub,
  value,
  gradient,
  accent,
  onClick,
  ringCard,
  heightClass = "h-[120px]",
  contentJustify = "justify-between gap-4",
  contentAlign = "items-start",
  subEmphasis = false,
  valueSizeClass = "text-3xl",
  hoverFocus = false,
}: {
  label: string;
  sub?: SubItens[];
  value?: string | number;
  gradient: string;
  accent: string;
  onClick?: () => void;
  ringCard?: ReactNode;
  /** Sobrescreve a altura padrão do card (120px) quando o conteúdo precisa de mais espaço. */
  heightClass?: string;
  /** Sobrescreve o espaçamento entre label/value e o ringCard (ex.: "justify-start gap-10"). */
  contentJustify?: string;
  /** Sobrescreve o alinhamento vertical entre label/value e o ringCard (ex.: "items-center"). */
  contentAlign?: string;
  /** Quando não há `value`/`ringCard`, centraliza o `sub` e aumenta a fonte (ele vira o conteúdo principal do card). */
  subEmphasis?: boolean;
  /** Sobrescreve o tamanho da fonte do `value` (ex.: "text-2xl") quando o número é muito longo. */
  valueSizeClass?: string;
  /** Ao passar o mouse, o card cresce e sobe na frente dos vizinhos (independe de `onClick`). */
  hoverFocus?: boolean;
}) {
  const isClickable = !!onClick;

  const hasSubItems = !!sub?.length;

  return (
    <div
      onClick={onClick}
      className={`
        relative rounded-2xl p-4 flex flex-col gap-2 overflow-hidden shadow-lg ${heightClass}
        ${gradient}
        transition-all duration-200
        ${isClickable ? "cursor-pointer active:scale-[0.99]" : ""}
        ${hoverFocus ? "hover:z-20 hover:scale-[1.06] hover:shadow-2xl" : isClickable ? "hover:scale-[1.02] hover:shadow-2xl" : ""}
      `}
    >
      {/* Accent bar */}
      <div
        className="absolute top-0 left-0 w-1 h-full rounded-l-2xl"
        style={{ background: accent }}
      />

      <div className={`pl-3 flex ${contentAlign} ${contentJustify}`}>
        <div className="flex flex-col">
          <span className="text-white/60 text-sm uppercase tracking-widest font-medium">
            {label}
          </span>

          {value !== undefined && (
            <span
              className={`font-black ${valueSizeClass} text-white leading-none pt-2`}
            >
              {value}
            </span>
          )}
        </div>

        {ringCard}
      </div>

      {hasSubItems && (
        <div
          className={
            subEmphasis
              ? "grid grid-cols-2 gap-3 flex-1 place-items-center"
              : "grid grid-cols-2 gap-x-3 mt-auto"
          }
        >
          {sub.map((item, index) => (
            <div
              key={index}
              className={
                subEmphasis
                  ? "flex flex-col items-center text-center gap-1"
                  : "flex items-center gap-1 min-w-0"
              }
            >
              <span
                className={
                  subEmphasis
                    ? "text-xs uppercase tracking-widest text-white/60 font-medium"
                    : "text-sm text-white/60 truncate w-auto"
                }
              >
                {item.subLabel}
              </span>

              <span
                className={
                  subEmphasis
                    ? "text-2xl font-black text-white leading-none"
                    : "text-sm text-zinc-200 font-medium truncate"
                }
              >
                {item.subValue}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
