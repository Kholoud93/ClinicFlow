export function fullName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`
}

export function findName(
  people: Array<{ id: string; firstName: string; lastName: string }> | undefined,
  id: string,
): string {
  const person = people?.find((item) => item.id === id)
  return person ? fullName(person) : ''
}
