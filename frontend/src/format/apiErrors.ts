import { readonly, ref } from 'vue';
import { asApiError, type ErrorParams, type ErrorText } from '../api/http';

type ErrorLanguage = 'ru' | 'en';
const storageKey = 'what-if-error-language';

function storedLanguage(): ErrorLanguage {
    try {
        return localStorage.getItem(storageKey) === 'en' ? 'en' : 'ru';
    } catch {
        return 'ru';
    }
}

const currentLanguage = ref<ErrorLanguage>(storedLanguage());
export const errorLanguage = readonly(currentLanguage);

export function toggleErrorLanguage() {
    currentLanguage.value = currentLanguage.value === 'ru' ? 'en' : 'ru';
    try {
        localStorage.setItem(storageKey, currentLanguage.value);
    } catch {
        // The preference remains active for this tab.
    }
}

const messages = {
    REQUEST_FAILED: ['Не удалось выполнить действие.', 'The action could not be completed.'],
    PAGE_LOAD_FAILED: ['Страница не загрузилась.', 'The page could not be loaded.'],
    LOAD_FAILED: ['Не удалось загрузить данные.', 'Could not load the data.'],
    SAVE_FAILED: ['Не удалось сохранить изменения.', 'Could not save the changes.'],
    UPLOAD_FAILED: ['Не удалось загрузить файл.', 'Could not upload the file.'],
    NETWORK_ERROR: ['Нет соединения с сервером.', 'Could not connect to the server.'],
    INTERNAL_SERVER_ERROR: ['На сервере произошла ошибка.', 'The server encountered an error.'],
    VALIDATION_FAILED: ['Проверь заполненные поля.', 'Check the information you entered.'],
    BAD_REQUEST: ['Проверь данные запроса.', 'Check the request data.'],
    UNAUTHORIZED: ['Войди, чтобы продолжить.', 'Sign in to continue.'],
    SESSION_EXPIRED: ['Сеанс завершился.', 'Your session expired.'],
    FORBIDDEN: ['Нет доступа к этому действию.', 'You do not have access to this action.'],
    REGISTRATION_DISABLED: ['Регистрация закрыта.', 'Registration is closed.'],
    RESOURCE_NOT_FOUND: ['Запись не найдена.', 'The record could not be found.'],
    CONFLICT: ['Данные изменились. Попробуй ещё раз.', 'The data changed. Try again.'],
    PAYLOAD_TOO_LARGE: [
        'Данные превышают допустимый размер.',
        'The request exceeds the size limit.',
    ],
    UNSUPPORTED_MEDIA_TYPE: [
        'Этот формат файла не поддерживается.',
        'This file format is not supported.',
    ],
    UNPROCESSABLE_ENTITY: ['Проверь введённые данные.', 'Check the information you entered.'],
    INVALID_CREDENTIALS: ['Проверь почту и пароль.', 'Check your email and password.'],
    EMAIL_ALREADY_REGISTERED: [
        'Эта почта уже зарегистрирована.',
        'This email is already registered.',
    ],
    TAG_NAME_CONFLICT: [
        'Тег с таким названием уже существует.',
        'A tag with this name already exists.',
    ],
    TAG_LIMIT: ['Можно прикрепить до 50 тегов.', 'You can attach up to 50 tags.'],
    FIELD_NAME_CONFLICT: [
        'Поле с таким названием уже существует.',
        'A field with this name already exists.',
    ],
    INVALID_FIELD_VALUE: [
        'Значение не подходит для этого поля.',
        'The value does not match this field.',
    ],
    FIELD_IN_USE: [
        'Изменение затронет заполненные значения. Сохрани используемые варианты или сначала обнови значения.',
        'This change conflicts with saved values. Keep the choices in use or update the saved values first.',
    ],
    FIELD_RANGE_UNSUPPORTED: [
        'Это поле не поддерживает диапазоны.',
        'This field does not support ranges.',
    ],
    FIELD_RANGE_NUMBER: ['Укажи числовые границы.', 'Enter numeric bounds.'],
    FIELD_FILTER_INVALID: [
        'Выбери поле и укажи значение или диапазон.',
        'Choose a field and provide a value or a range.',
    ],
    FIELD_CHOICES_REQUIRED: [
        'Добавь варианты выбора без повторов.',
        'Add choices without duplicates.',
    ],
    FIELD_CHOICES_UNSUPPORTED: [
        'Варианты доступны только для поля выбора.',
        'Choices are available only for selection fields.',
    ],
    FIELD_UPDATE_DUPLICATE: ['Укажи каждое поле один раз.', 'Provide each field only once.'],
    TAG_UPDATE_EMPTY: ['Укажи название или цвет тега.', 'Provide a tag name or color.'],
    SCRIPT_UPDATE_EMPTY: [
        'Укажи название или текст сценария.',
        'Provide a script name or draft text.',
    ],
    REVISION_CONFLICT: [
        'Сценарий изменился после открытия.',
        'The script changed after you opened it.',
    ],
    ATTACHMENT_FORMAT: [
        'Файл не соответствует поддерживаемому формату.',
        'The file does not match a supported format.',
    ],
    ATTACHMENT_FILENAME_INVALID: [
        'Укажи непустое имя файла без косых черт и управляющих символов, затем выбери файл заново.',
        'Give the file a non-empty name without slashes or control characters, then select it again.',
    ],
    ATTACHMENT_SCOPE_INVALID: [
        'Выбери сценарий заново или прикрепи файл к идее.',
        'Select a script again or attach the file to the idea.',
    ],
    ATTACHMENT_UPDATE_EMPTY: [
        'Укажи название файла, заметку или сценарий.',
        'Provide a file name, note, or script.',
    ],
    HTML_FORMAT: ['Файл не распознан как HTML.', 'The file could not be recognized as HTML.'],
    FILE_REQUIRED: ['Выбери файл.', 'Choose a file.'],
    HTML_REQUIRED: ['Выбери HTML-файл.', 'Choose an HTML file.'],
    HTML_FILENAME_INVALID: [
        'Выбери файл .html или .htm с названием до 180 символов.',
        'Choose an .html or .htm file with a name up to 180 characters.',
    ],
    MEDIA_STORAGE_UNAVAILABLE: [
        'Хранилище файлов временно недоступно.',
        'File storage is temporarily unavailable.',
    ],
    INVALID_MEDIA_LIST: ['Проверь список файлов.', 'Check the list of files.'],
    MEDIA_NOT_ATTACHABLE: [
        'Этот файл недоступен для прикрепления.',
        'This file cannot be attached.',
    ],
    REQUIRED: ['Заполни поле.', 'Fill in this field.'],
    INVALID_FIELD: ['Проверь значение поля.', 'Check the value of this field.'],
    INVALID_TYPE: ['Значение этого типа не подходит.', 'This type of value is not accepted.'],
    INVALID_EMAIL: ['Введи корректную почту.', 'Enter a valid email address.'],
    INVALID_URL: ['Введи корректную ссылку.', 'Enter a valid URL.'],
    INVALID_ENUM_VALUE: ['Выбери значение из списка.', 'Choose a value from the list.'],
    VALUE_NOT_FOUND: ['Выбранное значение не существует.', 'The selected value does not exist.'],
    VALUE_NOT_UNIQUE: ['Такое значение уже занято.', 'This value is already in use.'],
    MALFORMED_PAYLOAD: ['Не удалось прочитать данные запроса.', 'Could not read the request data.'],
} as const;

type Message = readonly [string, string];
const pick = (text: Message, language: ErrorLanguage) => text[language === 'ru' ? 0 : 1];
const pluralRu = new Intl.PluralRules('ru');

function bounds(code: string, params: ErrorParams): Message {
    const minimum = code === 'TOO_SHORT' || code === 'TOO_SMALL';
    const limit = minimum ? params.min : params.max;
    if (typeof limit !== 'number')
        return ['Проверь значение поля.', 'Check the value of this field.'];

    const rule: Message = params.exact
        ? ['Ровно', 'Exactly']
        : minimum
          ? params.inclusive === false
              ? ['Больше', 'More than']
              : ['Минимум', 'At least']
          : params.inclusive === false
            ? ['Меньше', 'Fewer than']
            : ['Максимум', 'At most'];
    const length = code === 'TOO_SHORT' || code === 'TOO_LONG';
    if (!length && params.kind !== 'array' && params.kind !== 'set') {
        const english = rule[1] === 'Fewer than' ? 'less than' : rule[1].toLowerCase();
        return [
            `Значение — ${rule[0].toLowerCase()} ${limit}.`,
            `The value must be ${english} ${limit}.`,
        ];
    }

    const [one, few, many] = length
        ? ['символ', 'символа', 'символов']
        : ['элемент', 'элемента', 'элементов'];
    const plural = pluralRu.select(limit);
    const word = plural === 'one' ? one : plural === 'few' || plural === 'other' ? few : many;
    const unit = length ? 'character' : 'item';
    return [
        `${rule[0]} ${limit} ${word}.`,
        `${rule[1]} ${limit} ${unit}${limit === 1 ? '' : 's'}.`,
    ];
}

const parameterized: Record<string, (params: ErrorParams) => Message> = {
    TOO_SHORT: (params) => bounds('TOO_SHORT', params),
    TOO_LONG: (params) => bounds('TOO_LONG', params),
    TOO_SMALL: (params) => bounds('TOO_SMALL', params),
    TOO_BIG: (params) => bounds('TOO_BIG', params),
    FIELD_RANGE_INVALID: ({ min, max }) =>
        min != null && max != null
            ? [
                  `Нижняя граница (${min}) должна быть не больше верхней (${max}).`,
                  `The lower bound (${min}) must not exceed the upper bound (${max}).`,
              ]
            : [
                  'Нижняя граница должна быть не больше верхней.',
                  'The lower bound must not exceed the upper bound.',
              ],
    ATTACHMENT_TOO_LARGE: ({ maxMiB }) =>
        typeof maxMiB === 'number'
            ? [`Лимит для этого файла — ${maxMiB} МБ.`, `The limit for this file is ${maxMiB} MB.`]
            : ['Файл слишком большой.', 'The file is too large.'],
    ATTACHMENT_FILENAME_TOO_LONG: ({ max }) =>
        typeof max === 'number'
            ? [
                  `Сократи имя файла до ${max} символов вместе с расширением и выбери его заново.`,
                  `Shorten the file name to ${max} characters including the extension, then select it again.`,
              ]
            : [
                  'Сократи имя файла и выбери его заново.',
                  'Shorten the file name and select it again.',
              ],
    TITLE_VARIANTS_LIMIT: ({ max = 100 }) => [
        `Можно сохранить до ${max} вариантов названия.`,
        `You can save up to ${max} title variants.`,
    ],
};

export function translateError(
    error: ErrorText,
    fallback: keyof typeof messages = 'REQUEST_FAILED',
) {
    const language = errorLanguage.value;
    const code = error.code ?? '';
    if (Object.hasOwn(parameterized, code))
        return pick(parameterized[code](error.params ?? {}), language);
    if (Object.hasOwn(messages, code))
        return pick(messages[code as keyof typeof messages], language);
    return error.message?.trim() || pick(messages[fallback], language);
}

export function describeError(
    failure: unknown,
    fallback: keyof typeof messages = 'REQUEST_FAILED',
): ErrorText {
    const api = asApiError(failure);
    if (api?.code || api?.message.trim())
        return { code: api.code, params: api.params, message: api.message };
    return { code: fallback };
}
