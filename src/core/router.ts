import { Hono, MiddlewareHandler } from 'hono';
import { AppEnv } from '../env';

export interface RouteGroupOptions {
    prefix?: string;
    middleware?: MiddlewareHandler<AppEnv>[];
}

/**
 * Хелпер группировки маршрутов в стиле Laravel: Route::group(['prefix' => '...', 'middleware' => [...]], () => {})
 *
 * @param app Родительский Hono роутер
 * @param options Настройки группы: префикс URL и массив middleware
 * @param callback Функция описания маршрутов внутри группы
 */
export function group(
    app: Hono<AppEnv>,
    options: RouteGroupOptions,
    callback: (router: Hono<AppEnv>) => void,
): void {
    const subRouter = new Hono<AppEnv>();

    // 1. Применяем мидлвары группы (если переданы)
    if (options.middleware && options.middleware.length > 0) {
        for (const mw of options.middleware) {
            subRouter.use('*', mw);
        }
    }

    // 2. Выполняем коллбек регистрации маршрутов группы
    callback(subRouter);

    // 3. Монтируем суб-роутер в родительский с префиксом (или в корень)
    const prefix = options.prefix ?? '';
    if (prefix && prefix !== '/') {
        app.route(prefix, subRouter);
    } else {
        app.route('/', subRouter);
    }
}
