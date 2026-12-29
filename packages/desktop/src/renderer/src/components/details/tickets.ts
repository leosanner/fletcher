/** Such as "a, b and c". */
function listed(names: string[]) {
  const rest = [...names];
  const last = rest.pop() ?? "";
  return rest.length > 0 ? `${rest.join(", ")} and ${last}` : last;
}

/** Such as "#13, #14 and #15". */
export const listNumbers = (numbers: number[]) =>
  listed(numbers.map((number) => `#${number}`));

/** Such as "#12, #13 and #15 to #17", from numbers in order. */
export function numberRanges(numbers: number[]) {
  const ranges: number[][] = [];
  for (const number of numbers) {
    const range = ranges.at(-1);
    if (range && number === (range.at(-1) ?? 0) + 1) range.push(number);
    else ranges.push([number]);
  }
  return listed(
    ranges.flatMap((range) =>
      range.length > 2
        ? [`#${range[0]} to #${range.at(-1)}`]
        : range.map((number) => `#${number}`),
    ),
  );
}
