export function poll(run: () => Promise<unknown>, intervalMs: number) {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running: Promise<void>;

    async function tick() {
        try {
            await run();
        } catch (error) {
            console.error('Scheduled job poll failed', error);
        } finally {
            if (active)
                timer = setTimeout(() => {
                    running = tick();
                }, intervalMs);
        }
    }

    running = tick();

    return async () => {
        active = false;
        clearTimeout(timer);
        await running;
    };
}
