/**
 * Ends every superset left with one exercise, such as when its partner is removed: a workout is
 * only saved with groups of two or more. The same list when there is none.
 */
export function dissolveLoneSupersets<T extends { supersetKey: string | null }>(
  movements: T[],
): T[] {
  const isAlone = ({ supersetKey }: T) =>
    Boolean(supersetKey) &&
    movements.filter((movement) => movement.supersetKey === supersetKey).length < 2;
  return movements.some(isAlone)
    ? movements.map((movement) =>
        isAlone(movement) ? { ...movement, supersetKey: null } : movement,
      )
    : movements;
}
