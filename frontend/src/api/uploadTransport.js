export class ApiError extends Error {
    constructor(status, data) {
        super(data.message || 'Не удалось выполнить запрос.');
        this.status = status;
        this.data = data;
    }
}

export function uploadFile(url, token, file, onProgress, signal) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(signal.reason);
            return;
        }
        const xhr = new XMLHttpRequest();
        xhr.open('POST', url);
        xhr.setRequestHeader('Accept', 'application/json');
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.responseType = 'json';
        xhr.upload.addEventListener('progress', (event) => onProgress?.(event.loaded, false));
        xhr.upload.addEventListener('load', () => onProgress?.(file.size, true));
        xhr.addEventListener('load', () => {
            if (xhr.status >= 200 && xhr.status < 300 && xhr.response) resolve(xhr.response);
            else
                reject(
                    new ApiError(xhr.status, xhr.response || { message: 'Сервер не принял файл.' }),
                );
        });
        xhr.addEventListener('error', () =>
            reject(new Error('Связь прервалась при загрузке файла.')),
        );
        xhr.addEventListener('abort', () =>
            reject(signal?.reason ?? new Error('Загрузка файла прервана.')),
        );
        const abort = () => xhr.abort();
        signal?.addEventListener('abort', abort, { once: true });
        xhr.addEventListener('loadend', () => signal?.removeEventListener('abort', abort), {
            once: true,
        });
        xhr.send(file);
    });
}
