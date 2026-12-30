import { type Selection, selectionId, useAppStore } from "../../store";

/** Whether the details of this part of the run are open. */
export function useIsSelected(item: Selection) {
  return useAppStore(
    (state) =>
      state.selection !== null &&
      selectionId(state.selection) === selectionId(item),
  );
}

/** A button over a part of the canvas, which opens its details. */
export function SelectButton({
  item,
  label,
  className,
}: {
  item: Selection;
  label: string;
  className: string;
}) {
  const selected = useIsSelected(item);
  const select = useAppStore((state) => state.select);

  return (
    <button
      type="button"
      aria-label={`Details of ${label}`}
      aria-pressed={selected}
      data-canvas-item={selectionId(item)}
      className={`absolute ${className}`}
      onClick={() => select(item)}
    />
  );
}
