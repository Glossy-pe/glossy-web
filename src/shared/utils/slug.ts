export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')      // quita tildes
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')          // todo lo demás -> guion
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}

/** 482 + "Labial Tint Rosa" -> "482-labial-tint-rosa" */
export function productSlug(p: { id: number; name: string }): string {
  const s = slugify(p.name ?? '');
  return s ? `${p.id}-${s}` : String(p.id);
}

/** "482-labial-tint-rosa" -> 482 | "482" -> 482 | inválido -> 0 */
export function parseProductId(param: string | null): number {
  const m = /^(\d+)/.exec(param ?? '');
  return m ? Number(m[1]) : 0;
}