/** Such as "#13, #14 and #15". */
export function listNumbers(numbers: number[]) {
  const names = numbers.map((number) => `#${number}`);
  const last = names.pop();
  return names.length > 0 ? `${names.join(", ")} and ${last}` : last;
}

/** Such as "#12, #13 and #15 to #17", from numbers in order. */
export function numberRanges(numbers: number[]) {
  const runs: number[][] = [];
  for (const number of numbers) {
    const run = runs.at(-1);
    if (run && number === (run.at(-1) ?? 0) + 1) run.push(number);
    else runs.push([number]);
  }
  const names = runs.flatMap((run) =>
    run.length > 2
      ? [`#${run[0]} to #${run.at(-1)}`]
      : run.map((number) => `#${number}`),
  );
  const last = names.pop();
  return names.length > 0 ? `${names.join(", ")} and ${last}` : `${last}`;
}
