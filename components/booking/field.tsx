export type Errors = Partial<
  Record<"name" | "firmName" | "product" | "email" | "phone", string>
>;

/** Labelled text input with a reserved error slot under it. */
export function Field({
  id,
  label,
  value,
  error,
  onChange,
  onBlur,
  type = "text",
  inputMode,
  autoComplete,
  placeholder,
  optional,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  onChange: (v: string) => void;
  onBlur: () => void;
  type?: string;
  inputMode?: "text" | "email" | "tel";
  autoComplete?: string;
  placeholder?: string;
  optional?: boolean;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-semibold text-slate-700"
      >
        {label}
        {optional && (
          <span className="ml-1 font-normal text-slate-400">(optional)</span>
        )}
      </label>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-base outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 ${
          error ? "border-red-400" : "border-slate-200"
        }`}
      />
      <div className="mt-1.5 min-h-4">
        {error && (
          <p id={`${id}-err`} className="text-xs text-red-600">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
