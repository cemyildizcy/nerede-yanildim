// Mistakes that have an animated explanation in public/films.
export const FILMS: Record<string, string> = {};
export const filmOf = (kind: string | undefined): string | null => (kind ? FILMS[kind] ?? null : null);
