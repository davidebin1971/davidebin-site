import posts from '../data/posts.json';

export const CATEGORIES = ['Knowledge Management', 'Manifatturiero', 'AI', 'Passioni'];

export function allPosts() {
  return [...posts].sort((a, b) => (a.date < b.date ? 1 : -1));
}

// 2025-05-16 → 16.05.2025 (senza passare da Date, che sposterebbe il giorno per il fuso)
export function formatDate(iso = '') {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d && m && y ? `${d}.${m}.${y}` : '';
}
