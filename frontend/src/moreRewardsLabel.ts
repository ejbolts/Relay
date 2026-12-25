/**
 * What is said about celebrations that were not shown one by one. Its last words stay together,
 * so on a narrow screen it breaks after "rewards" rather than leaving "Collection" by itself.
 */
export const moreRewardsLabel = (count: number): string =>
  `${count} more ${count === 1 ? 'reward' : 'rewards'} in\u00a0your\u00a0Collection`;
