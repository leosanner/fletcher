import type { ComponentProps } from "react";

const variants = {
  filled:
    "bg-border-strong px-3.5 py-2 text-text-on-fill disabled:bg-border-muted",
  outlined:
    "border border-border-muted px-3.5 py-2 text-text-primary disabled:text-text-muted",
  text: "text-text-muted hover:text-text-primary",
};

export function Button({
  variant,
  className = "",
  ...props
}: ComponentProps<"button"> & { variant: keyof typeof variants }) {
  return (
    <button
      // A button that submits a form overrides this with `type="submit"`.
      type="button"
      className={`text-label ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
