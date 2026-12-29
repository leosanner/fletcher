import type { ComponentProps } from "react";

const variants = {
  filled: "bg-border-strong px-[14px] py-[8px] text-text-on-fill",
  outlined:
    "border border-border-muted px-[14px] py-[8px] text-text-primary disabled:text-text-muted",
  text: "text-text-muted hover:text-text-primary",
};

export function Button({
  variant,
  className = "",
  ...props
}: ComponentProps<"button"> & { variant: keyof typeof variants }) {
  return (
    <button
      type="button"
      className={`text-label ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
