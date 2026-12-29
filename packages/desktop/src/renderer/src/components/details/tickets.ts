/** Such as "#13, #14 and #15". */
export function listNumbers(numbers: number[]) {
  const names = numbers.map((number) => `#${number}`);
  const last = names.pop();
  return names.length > 0 ? `${names.join(", ")} and ${last}` : last;
}
