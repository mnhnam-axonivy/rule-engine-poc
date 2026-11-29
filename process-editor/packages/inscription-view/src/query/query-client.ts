export const genQueryKey = (...args: unknown[]) => {
  return ['process-inscription', ...args];
};
