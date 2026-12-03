export function remainingAccountCapacity(input: {
  maxAccounts: number;
  existingConnectedKeys: string[];
  selectedKeys: string[];
}) {
  const existingSet = new Set(input.existingConnectedKeys);
  const netNew = input.selectedKeys.filter((key) => !existingSet.has(key)).length;
  const totalAfter = existingSet.size + netNew;
  return {
    allowed: totalAfter <= input.maxAccounts,
    currentCount: existingSet.size,
    netNew,
    totalAfter,
    maxAccounts: input.maxAccounts,
  };
}
