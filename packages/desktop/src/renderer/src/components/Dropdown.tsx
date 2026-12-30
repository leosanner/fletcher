import * as Select from "@radix-ui/react-select";
import arrow from "../assets/dropdown-arrow.svg";

export type DropdownChoice = {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
};

/** One choice out of a few, shown closed until asked for. */
export function Dropdown({
  id,
  value,
  onChange,
  options,
  className,
  itemClassName,
  placeholder,
}: DropdownChoice & {
  id: string;
  /** Of the closed dropdown: its size and type. */
  className: string;
  itemClassName: string;
  /** What it says while nothing is chosen. */
  placeholder?: string;
}) {
  return (
    <Select.Root value={value} onValueChange={onChange}>
      <Select.Trigger
        id={id}
        className={`flex cursor-pointer items-center justify-between gap-2 bg-bg-raised pr-2.5 text-left ${className}`}
      >
        <Select.Value placeholder={placeholder} />
        <Select.Icon asChild>
          <img src={arrow} alt="" width={10} height={10} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          className="w-(--radix-select-trigger-width) border border-border-muted bg-bg-raised"
        >
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item
                key={option.value}
                value={option.value}
                className={`cursor-pointer data-highlighted:bg-border-hairline ${itemClassName}`}
              >
                <Select.ItemText>{option.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
