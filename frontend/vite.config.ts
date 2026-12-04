import vue from '@vitejs/plugin-vue';
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ command, mode }) => {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    const target = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8787';

    return {
        base: command === 'build' ? '/studio/' : '/',
        plugins: [vue()],
        server: {
            fs: {
                allow: [
                    searchForWorkspaceRoot(process.cwd()),
                    fileURLToPath(new URL('../web/', import.meta.url)),
                ],
            },
            proxy: {
                '/api/v1': target,
                '/workspace': target,
            },
        },
    };
});
