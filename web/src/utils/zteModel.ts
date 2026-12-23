/**
 * Nome curto de um modelo ZTE: "ONU GPON WIFI ZTE F670L AC1200 2 ANTENAS V9.0 - RE947"
 * vira "F670L V9.0 RE947". Os nomes do ERP só diferem no fim, justamente o que
 * a lista e os chips cortavam. Fora desse formato, devolve o nome inteiro.
 */
export function zteModelLabel(title: string): string {
  const match = /\bZTE\s+(\S+)\s.*?\b(V\d.*)$/.exec(title);
  return match ? `${match[1]} ${(match[2] as string).replace(/\s+-\s+/g, ' ')}` : title;
}
