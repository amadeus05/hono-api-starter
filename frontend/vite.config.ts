import vue from '@vitejs/plugin-vue';
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ command, mode }) => {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    const target = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8787';

    return {
        base: command === 'build' ? '/studio/' : '/',
        plugins: [vue()],
        build: {
            rollupOptions: {
                preserveEntrySignatures: 'exports-only',
                input: {
                    index: fileURLToPath(new URL('./index.html', import.meta.url)),
                    'legacy-ui': fileURLToPath(new URL('./src/legacyUi.ts', import.meta.url)),
                },
                output: {
                    entryFileNames: (chunk) =>
                        chunk.name === 'legacy-ui'
                            ? 'assets/legacy-ui.js'
                            : 'assets/[name]-[hash].js',
                },
            },
        },
        server: {
            fs: {
                allow: [
                    searchForWorkspaceRoot(process.cwd()),
                    fileURLToPath(new URL('../web/', import.meta.url)),
                    fileURLToPath(new URL('../shared/', import.meta.url)),
                ],
            },
            proxy: {
                '/api/v1': target,
                '/workspace': target,
            },
        },
    };
});
