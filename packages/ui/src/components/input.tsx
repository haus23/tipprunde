import { Input as AriaInput, type InputProps } from "react-aria-components";

import { composeTailwindRenderProps } from "#/lib/compose.ts";

const inputStyles =
  "border-strong bg-surface text-app rounded-sm border px-2.5 py-1.5 text-sm placeholder:text-placeholder outline-none transition ease-out data-focused:ring-2 data-focused:ring-accent/60 data-invalid:border-error data-invalid:data-focused:ring-error";

export function Input({ className, ...props }: InputProps) {
  return <AriaInput className={composeTailwindRenderProps(className, inputStyles)} {...props} />;
}
