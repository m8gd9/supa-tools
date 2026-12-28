import {
  AppWindow, ArrowDownAZ, Binary, Blend, BookOpen, Braces, CalendarClock, Clock, Code, FileText,
  Fingerprint, GitCompare, Hash, Image, KeyRound, Link, ListFilter, Network, Palette, QrCode,
  Regex, Ruler, ScanText, Table, TextCursor,
} from '@lucide/svelte'
import { t } from '../shared/client.ts'

export const sections = {
  data: t('Форматы данных', 'Data formats'),
  code: t('Кодирование и генераторы', 'Encoding & generators'),
  text: t('Текст', 'Text'),
  calc: t('Расчёты', 'Calculators'),
  graphics: t('Графика', 'Graphics'),
}

function item(id: string, section: keyof typeof sections, icon: typeof Braces,
              ru: string, en: string, hintRu: string, hintEn: string, tags = '') {
  return {
    id, section, icon, name: t(ru, en), hint: t(hintRu, hintEn),
    index: [id, ru, en, hintRu, hintEn, tags, sections[section]].join(' ').toLowerCase(),
  }
}

export const catalog = [
  item('json', 'data', Braces, 'JSON', 'JSON', 'Проверка, отступы и сжатие', 'Validate, indent or minify', 'formatter форматирование'),
  item('yaml', 'data', FileText, 'YAML', 'YAML', 'Форматирование с комментариями', 'Format and keep comments', 'formatter yml'),
  item('xml', 'data', Code, 'XML', 'XML', 'Проверка, отступы и сжатие', 'Validate, indent or minify', 'formatter форматирование'),
  item('csv', 'data', Table, 'CSV ↔ JSON', 'CSV ↔ JSON', 'Таблицы, разделители и заголовки', 'Tables, delimiters and headers', 'tsv'),
  item('jwt', 'data', ScanText, 'Просмотр JWT', 'JWT viewer', 'Заголовок, данные и срок действия', 'Header, payload and expiry', 'token токен decode'),
  item('base64', 'code', Binary, 'Base64', 'Base64', 'Текст UTF-8 и Base64URL', 'UTF-8 text and Base64URL', 'encode decode кодирование декодирование'),
  item('url', 'code', Link, 'URL', 'URL', 'Кодирование и декодирование ссылок', 'Encode or decode link components', 'uri percent'),
  item('uuid', 'code', Fingerprint, 'UUID v4', 'UUID v4', 'Случайные идентификаторы', 'Generate random identifiers', 'guid генератор'),
  item('password', 'code', KeyRound, 'Генератор паролей', 'Password generator', 'Длина и наборы символов', 'Length and character sets', 'пароль secure random'),
  item('hash', 'code', Hash, 'Хеши', 'Hashes', 'SHA для текста и файлов', 'SHA checksums for text and files', 'хэш sha1 sha256 sha384 sha512'),
  item('regex', 'text', Regex, 'Регулярные выражения', 'Regex tester', 'Совпадения и группы JavaScript', 'JavaScript matches and groups', 'regexp'),
  item('markdown', 'text', BookOpen, 'Markdown', 'Markdown', 'Предпросмотр разметки', 'Preview formatted text', 'md html'),
  item('diff', 'text', GitCompare, 'Сравнение текстов', 'Text diff', 'Изменения по строкам или словам', 'Compare lines or words', 'разница'),
  item('count', 'text', TextCursor, 'Слова и символы', 'Word & character count', 'Статистика текста и размер в UTF-8', 'Text statistics and UTF-8 size', 'счётчик счетчик'),
  item('sort', 'text', ArrowDownAZ, 'Сортировка строк', 'Sort lines', 'По алфавиту с учётом чисел', 'Alphabetical and natural order'),
  item('unique', 'text', ListFilter, 'Удаление дублей', 'Remove duplicates', 'Только первые вхождения строк', 'Keep the first occurrence of each line', 'дедуп dedup уникальные'),
  item('unix', 'calc', Clock, 'Время Unix', 'Unix time', 'Дата ↔ секунды и миллисекунды', 'Date ↔ seconds and milliseconds', 'timestamp epoch таймстамп'),
  item('units', 'calc', Ruler, 'Конвертер единиц', 'Unit converter', 'Длина, масса, температура и другие', 'Length, mass, temperature and more', 'вес площадь скорость объём время байт speed area size bytes'),
  item('cron', 'calc', CalendarClock, 'Расписание cron', 'Cron parser', 'Выражение простыми словами', 'Describe a schedule in plain words', 'крон'),
  item('subnet', 'calc', Network, 'Подсети IP', 'IP subnet', 'Маска и диапазон IPv4 и IPv6', 'IPv4 and IPv6 mask and range', 'cidr сеть'),
  item('color', 'graphics', Palette, 'Цвета', 'Colors', 'HEX ↔ RGB ↔ HSL', 'HEX ↔ RGB ↔ HSL', 'палитра picker'),
  item('gradient', 'graphics', Blend, 'Градиент CSS', 'CSS gradient', 'Линейный или радиальный', 'Linear or radial', 'фон background'),
  item('qr', 'graphics', QrCode, 'QR-код', 'QR code', 'Текст или ссылка в PNG', 'Turn text or a link into PNG', 'генератор'),
  item('favicon', 'graphics', AppWindow, 'Favicon', 'Favicon', 'Иконки сайта в ICO и PNG', 'Site icons in ICO and PNG', 'фавикон'),
  item('image', 'graphics', Image, 'Обработка изображений', 'Image converter', 'Сжатие, размер и формат', 'Compress, resize and convert', 'png jpg jpeg webp фото конвертация'),
]
