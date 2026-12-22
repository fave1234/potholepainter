// Resolves an image filename from src/data/site.js to an optimisable asset.
const files = import.meta.glob('../assets/plates/*.{jpg,jpeg,png,webp,avif}', {
  eager: true,
  import: 'default',
});

export function plate(name) {
  const hit = files[`../assets/plates/${name}`];
  if (!hit) throw new Error(`Missing image src/assets/plates/${name} (referenced in src/data/site.js)`);
  return hit;
}

export const asset = (path) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${path}`;
