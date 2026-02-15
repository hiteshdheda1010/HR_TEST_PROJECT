export function capitalizeWord(word: string) {
  if (!word) return '';
  const s = word.trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatName(name: string) {
  if (!name) return '';
  // Collapse whitespace and split into words
  const cleaned = name.replace(/\s+/g, ' ').trim();
  return cleaned
    .split(' ')
    .map(w => capitalizeWord(w))
    .join(' ');
}

export function formatDepartment(dept?: string) {
  if (!dept) return undefined;
  const cleaned = String(dept).replace(/\s+/g, ' ').trim();
  if (!cleaned) return undefined;
  return capitalizeWord(cleaned);
}