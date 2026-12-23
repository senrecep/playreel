import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained index.html. Files in public/ are not inlined: import assets from src/ instead.
export default defineConfig({ base: './', plugins: [viteSingleFile()] });
