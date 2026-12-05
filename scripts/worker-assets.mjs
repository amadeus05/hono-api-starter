import { copyFile, mkdir } from 'node:fs/promises';

const workspace = new URL('../.worker-assets/workspace/', import.meta.url);
await mkdir(workspace, { recursive: true });
await Promise.all(
    ['mark.svg', 'hero.webp'].map((file) =>
        copyFile(new URL('../web/' + file, import.meta.url), new URL(file, workspace)),
    ),
);
