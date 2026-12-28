import { cn } from "@/lib/utils";

/** On/off applied at once; the state is written beside the knob */
export function ActiveSwitch({
  checked,
  label,
  text,
  disabled,
  onChange,
}: {
  checked: boolean;
  /** Read by screen readers */
  label: string;
  /** The state in words, so colour is not the only signal */
  text: string;
  disabled: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-1 text-sm font-medium disabled:opacity-50"
    >
      <span
        aria-hidden
        className={cn(
          "flex h-6 w-11 items-center rounded-full p-0.5 transition-colors",
          checked ? "bg-primary" : "bg-muted-foreground/60",
        )}
      >
        <span
          className={cn(
            "h-5 w-5 rounded-full bg-background transition-transform",
            checked && "translate-x-5",
          )}
        />
      </span>
      <span className="w-16 text-left">{text}</span>
    </button>
  );
}
