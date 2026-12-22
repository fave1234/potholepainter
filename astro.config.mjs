import { defineConfig } from 'astro/config';

// Static output: the built `dist/` folder can be served by any static host.
export default defineConfig({
  output: 'static',
  devToolbar: { enabled: false },
});
