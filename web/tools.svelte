<script lang="ts">
  import { ArrowLeft, ArrowLeftRight, Copy, Download, RefreshCw, Search, ShieldCheck, Star, Upload, X } from '@lucide/svelte'
  import { lang, markdown, notify, t } from '../shared/client.ts'
  import { catalog, sections } from './tools-catalog.ts'
  
  import {
    alphabets, base64, color, convert, digest, jwt, lines, localDate, password, statistics, subnet, units, unixDate,
  } from './tools-core.ts'
  import { type Change, compare, cron, csvJson, formatJson, formatXml, formatYaml, qr, regex } from './tools-data.ts'
  import { type Asset, type PhotoType, favicons, openImage, render, validSize } from './tools-images.ts'

  const id = location.pathname.split('/')[1]
  const tool = catalog.find(item => item.id === id)
  const storageKey = 'tools.favorites'
  const imageTool = id === 'image' || id === 'favicon'
  const formatter = ['json', 'yaml', 'xml'].includes(id)
  const reversible = ['base64', 'url', 'csv'].includes(id)
  const generator = id === 'password' || id === 'uuid'
  const singleLine = id === 'cron' || id === 'subnet'
  const reference = false
  const textTool = tool && !reference && !imageTool && !generator && !['unix', 'units', 'color', 'gradient'].includes(id)
  const local = t('Данные обрабатываются в браузере', 'Data stays in your browser')
  const copyLabel = t('Копировать', 'Copy')
  const clearLabel = t('Очистить', 'Clear')
  const downloadLabel = t('Скачать', 'Download')
  const swapLabel = t('Поменять местами', 'Swap')
  const invalid = t('Проверь введённые данные.', 'Check your input.')

  function readFavorites(): string[] {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || '[]')
      return catalog.filter(item => Array.isArray(saved) && saved.includes(item.id)).map(item => item.id)
    } catch { return [] }
  }
  let favorites = $state(readFavorites())
  $effect(() => {
    const refresh = () => { favorites = readFavorites() }
    window.addEventListener('pageshow', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('storage', refresh)
    }
  })
  let category = $state('all')
  let search = $state('')
  const matches = $derived(catalog.filter(item =>
    (category === 'all' || category === item.section || (category === 'star' && favorites.includes(item.id))) &&
    search.trim().toLowerCase().split(/\s+/).every(word => item.index.includes(word))))

  function toggleFavorite(key: string) {
    favorites = favorites.includes(key) ? favorites.filter(f => f !== key) : [...favorites, key]
    try { localStorage.setItem(storageKey, JSON.stringify(favorites)) }
    catch { notify(t('Избранное доступно до обновления страницы', 'Favorites will reset on reload')) }
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      notify(t('Скопировано', 'Copied'))
    } catch { notify(t('Выдели и скопируй текст вручную', 'Select and copy the text manually')) }
  }
  function saveText(value: string, extension: string) {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([value], { type: 'text/plain;charset=utf-8' }))
    link.download = `result.${extension}`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  function size(bytes: number) {
    return bytes < 1024 ? bytes + ' B' : bytes < 1048576 ? (bytes / 1024).toFixed(1) + ' KiB' : (bytes / 1048576).toFixed(2) + ' MiB'
  }

  let input = $state(''), after = $state(''), reverse = $state(false), indent = $state(2)
  let urlSafe = $state(false), uri = $state(false), delimiter = $state(''), header = $state(true)
  let algorithm = $state('SHA-256'), pattern = $state(''), flags = $state('g')
  let words = $state(false), descending = $state(false), ignoreCase = $state(false), trim = $state(false), skipEmpty = $state(false)
  let qrSize = $state(512), correction = $state<'L' | 'M' | 'Q' | 'H'>('M')
  let file = $state.raw<File | null>(null)
  const limit = id === 'qr' ? 8000 : singleLine ? 256 : ['markdown', 'diff', 'count'].includes(id) ? 200_000 : 1_000_000
  const tooLarge = t(`Лимит: ${limit.toLocaleString(lang)} символов`, `Limit: ${limit.toLocaleString(lang)} characters`)
  const placeholders: Record<string, string> = {
    json: '{"key": "value"}', yaml: 'key: value', xml: '<root>…</root>', regex: t('Текст для проверки', 'Text to test'),
    jwt: 'header.payload.signature', subnet: '192.168.1.25/24 · 2001:db8::1/64', cron: '*/15 * * * *',
    markdown: '# Markdown', qr: t('Ссылка или текст', 'Link or text'),
  }
  const sourceLabel = $derived(id === 'csv' ? reverse ? 'JSON' : 'CSV' : id === 'diff' ? t('До', 'Before') :
    singleLine ? (id === 'cron' ? t('Выражение', 'Expression') : 'IP / CIDR') : t('Исходные данные', 'Input'))
  let uploadId = 0
  async function upload(el: HTMLInputElement) {
    const selected = el.files?.[0]
    el.value = ''
    if (!selected) return
    if (imageTool || id === 'hash') {
      if (id === 'hash' && selected.size > 64 * 1024 ** 2) return notify(t('Лимит файла: 64 МиБ', 'File limit: 64 MiB'))
      file = selected
      return
    }
    const current = ++uploadId
    if (selected.size > limit * 4) return notify(tooLarge)
    try {
      const value = await selected.text()
      if (current !== uploadId) return
      if (value.length > limit) return notify(tooLarge)
      input = value
    } catch { notify(t('Не удалось прочитать файл', 'Cannot read this file')) }
  }

  type Pair = [string, string]
  type Result = { text?: string; pairs?: Pair[]; changes?: Change[]; html?: string; png?: string }
  const job = $derived({ input, after, reverse, indent, urlSafe, uri, delimiter, header, algorithm, file,
    pattern, flags, words, descending, ignoreCase, trim, skipEmpty, qrSize, correction })
  let result = $state.raw<Result>({})
  let busy = $state(false), error = $state('')

  async function transform(v: typeof job, signal: AbortSignal): Promise<Result> {
    const text = v.input
    switch (id) {
      case 'json': return { text: formatJson(text, v.indent) }
      case 'yaml': return { text: await formatYaml(text, v.indent) }
      case 'xml': return { text: await formatXml(text, v.indent) }
      case 'csv': return { text: await csvJson(text, v.reverse, v.delimiter, v.header) }
      case 'base64': return { text: base64(text, v.reverse, v.urlSafe) }
      case 'url': return { text: v.uri ? (v.reverse ? decodeURI(text) : encodeURI(text)) :
        (v.reverse ? decodeURIComponent(text) : encodeURIComponent(text)) }
      case 'hash': return { text: await digest(v.file ?? text, v.algorithm) }
      case 'qr': return { png: await qr(text, v.qrSize, v.correction) }
      case 'cron': return { text: await cron(text, lang) }
      case 'diff': return { changes: await compare(text, v.after, v.words) }
      case 'sort':
      case 'unique': return { text: lines(text, id === 'unique' ? 'unique' : v.descending ? 'desc' : 'asc',
        lang, v.ignoreCase, v.trim, v.skipEmpty) }
      case 'count': {
        const stats = statistics(text)
        return { pairs: [
          [t('Слова', 'Words'), String(stats.words)], [t('Символы', 'Characters'), String(stats.characters)],
          [t('Без пробелов', 'Without whitespace'), String(stats.visible)], [t('Строки', 'Lines'), String(stats.lines)],
          [t('Байты UTF-8', 'UTF-8 bytes'), String(stats.bytes)],
        ] }
      }
      case 'jwt': {
        const { header, payload } = jwt(text)
        const pairs: Pair[] = [['Header', JSON.stringify(header, null, 2)], ['Payload', JSON.stringify(payload, null, 2)]]
        for (const [key, label] of [['iat', t('Выпущен', 'Issued')], ['nbf', t('Действует с', 'Valid from')], ['exp', t('Истекает', 'Expires')]]) {
          const value = payload[key]
          if (typeof value === 'number' && Math.abs(value) <= 8.64e12) pairs.push([label, new Date(value * 1000).toISOString()])
        }
        return { pairs }
      }
      case 'subnet': {
        const net = subnet(text)
        const pairs: Pair[] = [[t('Сеть', 'Network'), net.network], [t('Маска', 'Mask'), net.mask],
          [t('Первый адрес', 'First host'), net.first], [t('Последний адрес', 'Last host'), net.last]]
        if (net.broadcast) pairs.push(['Broadcast', net.broadcast])
        if (!net.mask.includes(':')) pairs.push([t('Доступные узлы', 'Usable hosts'), net.usable])
        pairs.push([t('Всего адресов', 'Total addresses'), net.total])
        return { pairs }
      }
      case 'regex': {
        const { rows, limited } = await regex(text, v.pattern, v.flags, signal)
        const count = t('Совпадения', 'Matches') + `: ${rows.length}${limited ? '+' : ''}`
        return { text: [count, ...rows].join('\n') }
      }
      case 'markdown': return { html: markdown(text) }
    }
    return {}
  }
  function message(e: unknown) {
    if (e instanceof RangeError && id === 'regex') return t('Поиск остановлен через 1 секунду.', 'Search stopped after 1 second.')
    if (e instanceof RangeError && id === 'diff') return t('Слишком много изменений. Сравни меньшие фрагменты.', 'Too many changes. Compare smaller fragments.')
    if (id === 'qr') return t('Сократи текст или понизь коррекцию ошибок.', 'Shorten the text or lower error correction.')
    if (id === 'jwt') return t('Нужен JWT из трёх частей с заголовком и данными JSON.', 'Expected a three-part JWT with JSON header and payload.')
    if (id === 'subnet') return t('Введи адрес и длину префикса, например 10.0.0.1/24.', 'Enter an address and prefix, e.g. 10.0.0.1/24.')
    if (id === 'csv') return reverse ? t('Нужен JSON-массив простых объектов или строк таблицы.', 'Enter a JSON array of flat objects or rows.') :
      t('Проверь разделитель, уникальность заголовков и число столбцов.', 'Check the delimiter, unique headers and column counts.')
    if (id === 'base64') return t('Проверь Base64 и кодировку UTF-8.', 'Check Base64 and UTF-8 encoding.')
    const detail = e instanceof Error ? e.message : String(e)
    return `${invalid} ${detail.slice(0, 360)}`
  }
  $effect(() => {
    if (!textTool) return
    const data = job
    error = ''
    result = {}
    busy = false
    if ((!data.input && !data.after && !['count', 'hash', 'regex'].includes(id)) || (id === 'regex' && !data.pattern)) return
    if (data.input.length > limit || data.after.length > limit) { error = tooLarge; return }
    const controller = new AbortController()
    const { signal } = controller
    busy = true
    const timer = setTimeout(async () => {
      try {
        const next = await transform(data, signal)
        if (!signal.aborted) result = next
      } catch (e) {
        if (!signal.aborted) error = message(e)
      } finally {
        if (!signal.aborted) busy = false
      }
    }, 180)
    return () => { clearTimeout(timer); controller.abort() }
  })

  let amount = $state(1), length = $state(20), groups = $state([true, true, true, true]), generated = $state('')
  function generate() {
    if (id === 'uuid') {
      generated = Number.isInteger(amount) && amount >= 1 && amount <= 100 ?
        Array.from({ length: amount }, () => crypto.randomUUID()).join('\n') : ''
    } else {
      const chosen = alphabets.filter((_, i) => groups[i])
      generated = chosen.length ? password(length, chosen) : ''
    }
  }
  $effect(() => { if (generator) generate() })

  let stamp = $state(String(Math.floor(Date.now() / 1000))), stampUnit = $state('auto')
  const ms = $derived(stampUnit === 'ms' || (stampUnit === 'auto' && /^[+-]?\d{12,}$/.test(stamp.trim())))
  const date = $derived(unixDate(stamp, ms))
  function setDate(time: number) {
    if (Number.isFinite(time)) stamp = String(stampUnit === 'ms' ? time : time / 1000)
  }
  const quantities = {
    length: t('Длина', 'Length'), mass: t('Масса', 'Mass'), temperature: t('Температура', 'Temperature'),
    speed: t('Скорость', 'Speed'), area: t('Площадь', 'Area'), volume: t('Объём', 'Volume'),
    time: t('Время', 'Time'), data: t('Данные', 'Data'),
  }
  let quantity = $state('length'), from = $state('m'), to = $state('km'), number = $state('1')
  const unitList = $derived(Object.keys(units[quantity]))
  const converted = $derived(convert(Number(number.replace(',', '.')), quantity, from, to))
  function changeQuantity(key: string) {
    quantity = key
    ;[from, to] = Object.keys(units[key])
  }
  let colorText = $state('#287E89')
  const tone = $derived(color(colorText))
  let stops = $state(['#147383', '#8795EA', '#E69780']), three = $state(false), radial = $state(false), angle = $state(120)
  const gradient = $derived(`${radial ? 'radial-gradient(circle' : `linear-gradient(${angle}deg`}, ${stops[0]} 0%, ${three ? stops[1] + ' 50%, ' : ''}${stops[2]} 100%)`)

  let bitmap = $state.raw<ImageBitmap>()
  let width = $state(0), height = $state(0), locked = $state(true)
  let format = $state<PhotoType>('webp'), quality = $state(84), bits = $state(8)
  let assets = $state.raw<(Asset & { url: string })[]>([])
  let photoError = $state(''), renderError = $state(''), rendering = $state(false)
  const dimensions = t('До 32 Мп, не более 16 384 px по каждой стороне.', 'Up to 32 MP and 16,384 px per side.')
  function resize(value: number, byWidth: boolean) {
    if (!bitmap) return
    if (byWidth) width = value
    else height = value
    if (locked && value > 0) {
      if (byWidth) height = Math.max(1, Math.round(width * bitmap.height / bitmap.width))
      else width = Math.max(1, Math.round(height * bitmap.width / bitmap.height))
    }
  }
  $effect(() => {
    if (!imageTool) return
    const selected = file
    photoError = ''
    bitmap = undefined
    if (!selected) return
    let active = true, source: ImageBitmap | undefined
    openImage(selected).then(img => {
      if (!active) { img.close(); return }
      source = img
      bitmap = img
      width = img.width
      height = img.height
      format = selected.type.slice(6) as PhotoType
    }).catch(() => {
      if (active) photoError = t('Нужен PNG, JPEG или WebP до 32 МиБ. ', 'Choose a PNG, JPEG or WebP up to 32 MiB. ') + dimensions
    })
    return () => { active = false; source?.close() }
  })
  $effect(() => {
    if (!imageTool) return
    assets = []
    renderError = ''
    rendering = false
    const img = bitmap
    if (!img) return
    const opts = { width, height, format, quality, bits }
    if (!validSize(width, height)) { renderError = dimensions; return }
    const name = (file?.name.replace(/\.[^.]+$/, '') || 'image') + '.' + (format === 'jpeg' ? 'jpg' : format)
    let active = true
    const urls: string[] = []
    rendering = true
    const timer = setTimeout(async () => {
      try {
        const files = id === 'favicon' ? await favicons(img) : [{
          name, blob: await render(img, opts.width, opts.height, opts.format, opts.quality, opts.bits),
        }]
        if (active) assets = files.map(asset => {
          const url = URL.createObjectURL(asset.blob)
          urls.push(url)
          return { ...asset, url }
        })
      } catch {
        if (active) renderError = t('Не удалось сохранить. Уменьши размер или выбери другой формат.', 'Try a smaller size or another format.')
      } finally { if (active) rendering = false }
    }, 250)
    return () => { active = false; clearTimeout(timer); urls.forEach(url => URL.revokeObjectURL(url)) }
  })
</script>

{#snippet star(item: typeof catalog[number])}
  {@const marked = favorites.includes(item.id)}
  {@const action = marked ? t('Убрать из избранного', 'Remove from favorites') : t('В избранное', 'Add to favorites')}
  <button class="icon star" class:marked type="button" title={action} aria-label={`${action}: ${item.name}`}
    aria-pressed={marked} onclick={() => toggleFavorite(item.id)}>
    <Star size={19} fill={marked ? 'currentColor' : 'none'} />
  </button>
{/snippet}

{#snippet copyButton(value: string, label = copyLabel)}
  <button class="icon" type="button" aria-label={label} title={label} onclick={() => copy(value)}><Copy size={17} /></button>
{/snippet}

{#snippet pairs(values: Pair[])}
  <dl>
    {#each values as [label, value]}
      <div class="pair">
        <div><dt>{label}</dt><dd>{value}</dd></div>
        {@render copyButton(value, `${copyLabel}: ${label}`)}
      </div>
    {/each}
  </dl>
{/snippet}

{#snippet output(value: string, extension = '', label = t('Результат', 'Result'))}
  <div class="result">
    <div class="bar"><strong>{label}</strong>
      <div class="actions">
        {#if extension}
          <button type="button" class="icon" aria-label={downloadLabel} title={downloadLabel} onclick={() => saveText(value, extension)}><Download size={18} /></button>
        {/if}
        {@render copyButton(value)}
      </div>
    </div>
    <pre>{value}</pre>
  </div>
{/snippet}

{#snippet uploadButton()}
  <label class="picker" class:big={imageTool}>
    <Upload size={imageTool ? 24 : 17} />
    {imageTool ? t('Выбрать изображение', 'Choose image') : t('Файл', 'File')}
    {#if imageTool}<small>PNG · JPEG · WebP · ≤ 32 MiB</small>{/if}
    <input type="file" accept={imageTool ? 'image/png,image/jpeg,image/webp' : undefined} onchange={e => upload(e.currentTarget)} />
  </label>
{/snippet}

{#snippet progress()}
  <div class="muted note" role="status">{t('Обработка…', 'Processing…')}</div>
{/snippet}

<div class="tools stack">
  {#if !tool}
    <div class="finder">
      <div class="search">
        <Search size={20} />
        <input type="search" bind:value={search} placeholder={t('Найти инструмент', 'Search tools')} aria-label={t('Найти инструмент', 'Search tools')} autocomplete="off" />
      </div>
      <div class="privacy"><ShieldCheck size={17} />{t('Большинство инструментов работают в браузере','Most tools run in the browser')}</div>
    </div>
    <nav class="categories" aria-label={t('Категории', 'Categories')}>
      {#each Object.entries({ all: t('Все', 'All'), star: t('Избранное', 'Favorites'), ...sections }) as [key, name]}
        <button type="button" class:chosen={category === key} aria-pressed={category === key} onclick={() => category = key}>
          {#if key === 'star'}<Star size={15} />{/if}
          {name}
          {#if key === 'all' || key === 'star'}<span>{key === 'all' ? catalog.length : favorites.length}</span>{/if}
        </button>
      {/each}
    </nav>
    {#each Object.entries(sections) as [key, name]}
      {@const items = matches.filter(item => item.section === key)}
      {#if items.length}
        <section data-group={key}>
          <h2>{name}</h2>
          <div class="cards">
            {#each items as item (item.id)}
              {@const Icon = item.icon}
              <div class="card">
                <a href={'/' + item.id}>
                  <span class="tile"><Icon size={22} strokeWidth={1.8} /></span>
                  <span><strong>{item.name}</strong><small>{item.hint}</small></span>
                </a>
                {@render star(item)}
              </div>
            {/each}
          </div>
        </section>
      {/if}
    {/each}
    {#if !matches.length}
      <div class="empty" role="status">
        <p>{category === 'star' && !favorites.length ? t('Нажми звезду рядом с инструментом, чтобы добавить его сюда.', 'Star a tool to keep it here.') : t('Ничего не найдено', 'No matching tools')}</p>
        <button type="button" onclick={() => { search = ''; category = 'all' }}>{t('Все инструменты', 'All tools')}</button>
      </div>
    {/if}
  {:else}
    {@const Icon = tool.icon}
    <div class="bar top">
      <a href="/" class="back"><ArrowLeft size={17} />{t('Все инструменты', 'All tools')}</a>
      <span class="privacy"><ShieldCheck size={17} />{reference?t('Справочные данные с сервера','Reference data from the server'):local}</span>
    </div>
    <div class="heading" data-group={tool.section}>
      <span class="tile"><Icon size={23} /></span>
      <div><h1>{tool.name}</h1><small>{tool.hint}</small></div>
      {@render star(tool)}
    </div>
    {#if generator}
      <section class="panel stack compact">
        {#if id === 'uuid'}
          <label>{t('Количество', 'Quantity')} (1–100)
            <input type="number" min="1" max="100" step="1" inputmode="numeric" bind:value={amount} />
          </label>
        {:else}
          <label>{t('Длина', 'Length')}: {length}
            <input type="range" min="8" max="128" bind:value={length} />
          </label>
          <div class="row">
            {#each ['a–z', 'A–Z', '0–9', '! @ #'] as name, i}
              <label class="check"><input type="checkbox" bind:checked={groups[i]} />{name}</label>
            {/each}
          </div>
        {/if}
        {#if generated}
          {@render output(generated, id === 'uuid' ? 'txt' : '', id === 'uuid' ? 'UUID v4' : t('Пароль', 'Password'))}
        {:else}
          <span class="error" role="alert">{id === 'uuid' ? invalid : t('Выбери набор символов', 'Select a character set')}</span>
        {/if}
        <button type="button" class="primary" disabled={!generated} onclick={generate}><RefreshCw size={17} />{t('Сгенерировать ещё', 'Generate again')}</button>
      </section>
    {:else if id === 'unix'}
      <div class="split">
        <section class="panel stack">
          <div class="bar">
            <label for="timestamp">Unix</label>
            <button type="button" onclick={() => setDate(Date.now())}>{t('Сейчас', 'Now')}</button>
          </div>
          <div class="fields">
            <input id="timestamp" inputmode="decimal" bind:value={stamp} />
            <select aria-label={t('Единицы времени', 'Time units')} bind:value={stampUnit}>
              <option value="auto">{t('Авто', 'Auto')}</option>
              <option value="s">{t('Секунды', 'Seconds')}</option>
              <option value="ms">{t('Миллисекунды', 'Milliseconds')}</option>
            </select>
          </div>
          <label>{t('Местное время', 'Local time')} · {Intl.DateTimeFormat().resolvedOptions().timeZone}
            <input type="datetime-local" step="0.001" value={date ? localDate(date) : ''} onchange={e => setDate(new Date(e.currentTarget.value).getTime())} />
          </label>
        </section>
        {#if date}
          {@render pairs([[t('Секунды', 'Seconds'), String(date.getTime() / 1000)], [t('Миллисекунды', 'Milliseconds'), String(date.getTime())], ['UTC', date.toISOString()]])}
        {:else}<p class="error" role="alert">{invalid}</p>{/if}
      </div>
    {:else if id === 'units'}
      <section class="panel stack compact">
        <label>{t('Величина', 'Quantity')}
          <select value={quantity} onchange={e => changeQuantity(e.currentTarget.value)}>
            {#each Object.entries(quantities) as [value, name]}<option {value}>{name}</option>{/each}
          </select>
        </label>
        <div class="unit-select">
          <label>{t('Из', 'From')}<select bind:value={from}>{#each unitList as u}<option>{u}</option>{/each}</select></label>
          <button class="icon" type="button" title={swapLabel} aria-label={swapLabel} onclick={() => { [from, to] = [to, from] }}><ArrowLeftRight size={19} /></button>
          <label>{t('В', 'To')}<select bind:value={to}>{#each unitList as u}<option>{u}</option>{/each}</select></label>
        </div>
        <label>{t('Значение', 'Value')} · {from}<input inputmode="decimal" bind:value={number} /></label>
        {#if number.trim() && Number.isFinite(converted)}
          {@render output(String(converted), '', to)}
        {:else if number.trim()}<span class="error" role="alert">{invalid}</span>{/if}
      </section>
    {:else if id === 'color'}
      <div class="split">
        <section class="panel stack">
          <label>HEX / RGB / HSL<input bind:value={colorText} autocapitalize="off" spellcheck="false" /></label>
          <input class="swatch" type="color" aria-label={t('Выбрать цвет', 'Pick a color')} value={tone?.hex.toLowerCase() || '#000000'} oninput={e => colorText = e.currentTarget.value} />
        </section>
        {#if tone}
          {@render pairs([['HEX', tone.hex], ['RGB', tone.rgb], ['HSL', tone.hsl]])}
        {:else}<p class="error" role="alert">#33AABB · rgb(51, 170, 187) · hsl(188, 57%, 47%)</p>{/if}
      </div>
    {:else if id === 'gradient'}
      <div class="split">
        <section class="panel stack">
          <div class="row">
            <label class="check"><input type="checkbox" bind:checked={radial} />{t('Радиальный', 'Radial')}</label>
            <label class="check"><input type="checkbox" bind:checked={three} />{t('Три цвета', 'Three colors')}</label>
          </div>
          <div class="fields">
            {#each stops as stop, i}
              {#if i !== 1 || three}
                <label class="stop"><input type="color" bind:value={stops[i]} />{stop}</label>
              {/if}
            {/each}
          </div>
          {#if !radial}<label>{t('Угол', 'Angle')}: {angle}°<input type="range" min="0" max="360" bind:value={angle} /></label>{/if}
        </section>
        <div class="stack">
          <div class="gradient" style:background={gradient}></div>
          {@render output(`background: ${gradient};`, '', 'CSS')}
        </div>
      </div>
    {:else if imageTool}
      <div class="split">
        <section class="panel stack">
          {@render uploadButton()}
          {#if file}
            <div class="bar">
              <div><strong>{file.name}</strong><small>{size(file.size)} {bitmap ? `· ${bitmap.width} × ${bitmap.height}` : ''}</small></div>
              <button type="button" class="icon" aria-label={clearLabel} onclick={() => file = null}><X size={18} /></button>
            </div>
          {/if}
          {#if photoError}<span class="error" role="alert">{photoError}</span>
          {:else if file && !bitmap}{@render progress()}{/if}
          {#if bitmap && id === 'image'}
            <div class="fields">
              <label>{t('Ширина', 'Width')}, px<input type="number" min="1" max="16384" inputmode="numeric" value={width || ''} oninput={e => resize(+e.currentTarget.value, true)} /></label>
              <label>{t('Высота', 'Height')}, px<input type="number" min="1" max="16384" inputmode="numeric" value={height || ''} oninput={e => resize(+e.currentTarget.value, false)} /></label>
            </div>
            <label class="check"><input type="checkbox" checked={locked} onchange={e => { locked = e.currentTarget.checked; resize(width, true) }} />{t('Сохранять пропорции', 'Lock aspect ratio')}</label>
            <div class="row">
              {#each [25, 50, 75, 100] as scale}
                <button type="button" onclick={() => {
                  if (bitmap) {
                    width = Math.max(1, Math.round(bitmap.width * scale / 100))
                    height = Math.max(1, Math.round(bitmap.height * scale / 100))
                  }
                }}>{scale}%</button>
              {/each}
            </div>
            <label>{t('Формат', 'Format')}
              <select bind:value={format}><option value="webp">WebP</option><option value="jpeg">JPEG</option><option value="png">PNG</option></select>
            </label>
            {#if format === 'png'}
              <label>{t('Бит на канал RGB', 'Bits per RGB channel')}: {bits} {bits === 8 ? t('· без потерь цвета', '· full color') : ''}
                <input type="range" min="3" max="8" bind:value={bits} />
              </label>
            {:else}
              <label>{t('Качество', 'Quality')}: {quality}%<input type="range" min="1" max="100" bind:value={quality} /></label>
            {/if}
          {/if}
        </section>
        {#if renderError}<p class="error" role="alert">{renderError}</p>
        {:else if rendering}{@render progress()}
        {:else if assets.length && file}
          {@const preview = assets[assets.length - 1]}
          <div class="stack">
            <div class="preview"><img src={preview.url} alt={t('Результат', 'Result')} /></div>
            {#if id === 'image'}
              {@const change = Math.round((preview.blob.size / file.size - 1) * 100)}
              <div class="bar">
                <strong>{size(preview.blob.size)} · {change > 0 ? '+' : ''}{change}%</strong>
                <a class="save" href={preview.url} download={preview.name}><Download size={17} />{downloadLabel} {format.toUpperCase()}</a>
              </div>
            {:else}
              <div class="downloads">
                {#each assets as asset}
                  <a class="save" href={asset.url} download={asset.name}><Download size={16} />{asset.name}</a>
                {/each}
              </div>
            {/if}
          </div>
        {/if}
      </div>
    {:else}
      <div class="controls">
        {#if formatter}
          <label>{t('Отступ', 'Indent')}
            <select bind:value={indent}>
              <option value={2}>{t('2 пробела', '2 spaces')}</option><option value={4}>{t('4 пробела', '4 spaces')}</option>
              {#if id !== 'yaml'}<option value={0}>{t('Сжать', 'Minify')}</option>{/if}
            </select>
          </label>
        {:else if reversible}
          <div class="segments">
            <button type="button" class:chosen={!reverse} aria-pressed={!reverse} onclick={() => reverse = false}>{id === 'csv' ? 'CSV → JSON' : t('Кодировать', 'Encode')}</button>
            <button type="button" class:chosen={reverse} aria-pressed={reverse} onclick={() => reverse = true}>{id === 'csv' ? 'JSON → CSV' : t('Декодировать', 'Decode')}</button>
          </div>
          {#if id === 'csv'}
            <label>{t('Разделитель', 'Delimiter')}
              <select bind:value={delimiter}>
                <option value="">{reverse ? t('Запятая', 'Comma') : t('Авто', 'Auto')}</option>
                <option value=",">,</option><option value=";">;</option><option value={'\t'}>Tab</option><option value="|">|</option>
              </select>
            </label>
            <label class="check"><input type="checkbox" bind:checked={header} />{t('Заголовки', 'Headers')}</label>
          {:else if id === 'base64'}
            <label class="check"><input type="checkbox" bind:checked={urlSafe} disabled={reverse} />Base64URL</label>
          {:else}
            <label class="check"><input type="checkbox" bind:checked={uri} />{t('Целый URL', 'Whole URL')}</label>
          {/if}
        {:else if id === 'hash'}
          <label>{t('Алгоритм', 'Algorithm')}
            <select bind:value={algorithm}>
              {#each ['SHA-256', 'SHA-384', 'SHA-512', 'SHA-1'] as name}<option>{name}</option>{/each}
            </select>
          </label>
        {:else if id === 'regex'}
          <div class="regex">
            <label>{t('Выражение', 'Pattern')}<input bind:value={pattern} maxlength="4096" placeholder="\d+" spellcheck="false" autocapitalize="off" /></label>
            <label>{t('Флаги', 'Flags')}<input bind:value={flags} maxlength="8" spellcheck="false" autocapitalize="off" /></label>
          </div>
          <small>{t('Без /…/. Лимит 1 с. Показаны позиции, совпадение и до 32 групп.', 'Omit /…/. 1 s limit. Shows offsets, match and up to 32 groups.')}</small>
        {:else if id === 'diff'}
          <div class="segments">
            <button type="button" class:chosen={!words} aria-pressed={!words} onclick={() => words = false}>{t('По строкам', 'Lines')}</button>
            <button type="button" class:chosen={words} aria-pressed={words} onclick={() => words = true}>{t('По словам', 'Words')}</button>
          </div>
        {:else if id === 'sort' || id === 'unique'}
          {#if id === 'sort'}<label class="check"><input type="checkbox" bind:checked={descending} />{t('По убыванию', 'Descending')}</label>{/if}
          <label class="check"><input type="checkbox" bind:checked={ignoreCase} />{t('Без учёта регистра', 'Ignore case')}</label>
          <label class="check"><input type="checkbox" bind:checked={trim} />{t('Обрезать пробелы', 'Trim spaces')}</label>
          <label class="check"><input type="checkbox" bind:checked={skipEmpty} />{t('Без пустых строк', 'Skip empty lines')}</label>
        {:else if id === 'qr'}
          <label>{t('Размер', 'Size')}<select bind:value={qrSize}>{#each [256, 512, 1024, 2048] as n}<option value={n}>{n} px</option>{/each}</select></label>
          <label>{t('Коррекция ошибок', 'Error correction')}
            <select bind:value={correction}><option value="L">L · 7%</option><option value="M">M · 15%</option><option value="Q">Q · 25%</option><option value="H">H · 30%</option></select>
          </label>
        {:else if id === 'jwt'}
          <small>{t('Только чтение. Подпись токена не проверяется.', 'View only. The token signature is not verified.')}</small>
        {/if}
      </div>
      <div class="split">
        <div class="editor">
          <div class="bar">
            {#if id === 'hash' && file}<strong>{sourceLabel}</strong>{:else}<label for="source">{sourceLabel}</label>{/if}
            <div class="actions">
              {#if !singleLine && !['qr', 'jwt'].includes(id)}{@render uploadButton()}{/if}
              <button type="button" class="icon" title={clearLabel} aria-label={clearLabel} onclick={() => { uploadId++; input = ''; file = null }}><X size={18} /></button>
            </div>
          </div>
          {#if singleLine}
            <input id="source" placeholder={placeholders[id]} bind:value={input} autocomplete="off" autocapitalize="off" spellcheck="false" />
            {#if id === 'cron'}
              <small>{t('Минута · час · день · месяц · день недели', 'Minute · hour · day · month · day of week')}</small>
              <div class="row">
                {#each ['*/15 * * * *', '0 9 * * 1-5', '0 0 1 * *'] as example}
                  <button class="example" type="button" onclick={() => input = example}>{example}</button>
                {/each}
              </div>
            {/if}
          {:else if id === 'hash' && file}
            <div class="file"><strong>{file.name}</strong><small>{size(file.size)}</small></div>
          {:else}
            <textarea id="source" bind:value={input} rows={id === 'qr' || id === 'jwt' ? 5 : 10}
              placeholder={placeholders[id] || t('Введи или вставь текст', 'Type or paste text')}
              autocapitalize="off" spellcheck="false" autocomplete="off" oninput={() => uploadId++}></textarea>
          {/if}
        </div>
        {#if id === 'diff'}
          <div class="editor">
            <div class="bar">
              <label for="after">{t('После', 'After')}</label>
              <button type="button" class="icon" aria-label={clearLabel} title={clearLabel} onclick={() => after = ''}><X size={18} /></button>
            </div>
            <textarea id="after" rows="10" bind:value={after} placeholder={t('Новая версия текста', 'New text')} autocapitalize="off" spellcheck="false" autocomplete="off"></textarea>
          </div>
        {/if}
        <div class="stack" class:wide={id === 'diff'} aria-busy={busy}>
          {#if error}
            <div class="error note" role="alert">{error}</div>
          {:else if busy}
            {@render progress()}
          {:else if result.text !== undefined}
            {@render output(result.text, formatter ? id : id === 'csv' ? (reverse ? 'csv' : 'json') : 'txt')}
            {#if reversible}
              <button type="button" class="reuse" onclick={() => { input = result.text ?? ''; reverse = !reverse }}>
                <ArrowLeftRight size={16} />{t('Преобразовать обратно', 'Convert back')}
              </button>
            {/if}
          {:else if result.pairs}
            {@render pairs(result.pairs)}
          {:else if result.html !== undefined}
            <div class="result">
              <div class="bar"><strong>{t('Предпросмотр', 'Preview')}</strong>{@render copyButton(result.html, `${copyLabel} HTML`)}</div>
              <div class="markdown prose">{@html result.html}</div>
            </div>
          {:else if result.png}
            <div class="qr">
              <img src={result.png} alt={t('Созданный QR-код', 'Generated QR code')} />
              <a class="save" href={result.png} download="qr.png"><Download size={17} />{downloadLabel} PNG</a>
            </div>
          {:else if result.changes}
            <div class="result diff">
              <div class="bar"><strong>{t('Изменения', 'Changes')}</strong><span><del>{t('Удалено', 'Removed')}</del> <ins>{t('Добавлено', 'Added')}</ins></span></div>
              <pre>{#each result.changes as part}{#if part.added}<ins>{part.value}</ins>{:else if part.removed}<del>{part.value}</del>{:else}{part.value}{/if}{/each}</pre>
            </div>
          {:else if id !== 'diff'}
            <div class="waiting">{t('Здесь появится результат', 'Your result will appear here')}</div>
          {/if}
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .tools { overflow-wrap:anywhere; --tone:var(--accent); padding-bottom:16px }
  [data-group=code] { --tone:color-mix(in srgb,#9277d0 75%,var(--text)) }
  [data-group=text] { --tone:color-mix(in srgb,#5393dc 74%,var(--text)) }
  [data-group=calc] { --tone:color-mix(in srgb,#d28d45 74%,var(--text)) }
  [data-group=graphics] { --tone:color-mix(in srgb,#d07895 74%,var(--text)) }
  h1 { font-size:clamp(20px,4vw,25px) }
  h2 { font-size:17px; margin:9px 0 11px }
  small { display:block; line-height:1.45; color:var(--muted); margin-top:3px }
  strong,.bar label { font-weight:580 }
  .finder,.bar,.heading,.card,.card a,.privacy,.back,.categories,.controls,.actions,.segments,.save,.picker {
    display:flex; align-items:center; gap:9px
  }
  .finder,.bar { justify-content:space-between; flex-wrap:wrap }
  .bar > div:first-child { flex:1 }
  .privacy,.back { gap:6px; font-size:13px }
  .privacy { color:var(--muted) }
  .back { min-height:40px; font-weight:550 }
  .search { flex:1 1 270px; position:relative; max-width:540px }
  .search :global(svg) { position:absolute; top:50%; transform:translateY(-50%); left:15px; color:var(--muted) }
  .search input { width:100%; min-height:48px; padding-left:45px; border-radius:13px }
  .categories,.controls { flex-wrap:wrap; gap:8px }
  .categories button { border-radius:24px; padding-inline:13px }
  .categories span { opacity:.78; font-variant-numeric:tabular-nums }
  .chosen,.chosen:hover { background:var(--tint); color:var(--accent); border-color:color-mix(in srgb,var(--accent) 45%,var(--border)) }
  .cards { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr)); gap:10px }
  .card,.result,dl,.file { border:1px solid var(--border); background:var(--surface); border-radius:13px }
  .card { padding-right:5px; gap:0; transition:border-color .15s,background .15s }
  .card:hover,.card:focus-within { border-color:var(--tone); background:color-mix(in srgb,var(--tone) 5%,var(--surface)) }
  .card a { align-self:stretch; flex:1; min-width:0; gap:12px; color:var(--text); text-decoration:none; padding:16px 3px 16px 14px; border-radius:12px }
  .card strong { display:block; line-height:1.3 }
  .tile,.icon { display:inline-grid; place-items:center; width:44px; height:44px; flex:none; border-radius:11px }
  .tile { color:var(--tone); background:color-mix(in srgb,var(--tone) 14%,transparent) }
  .icon { padding:0; background:transparent; color:var(--muted); border-color:transparent }
  .icon:hover,.picker:hover { color:var(--text); background:var(--raised); border-color:var(--border) }
  .star.marked { color:var(--tone) }
  .heading { gap:13px; margin-bottom:5px }
  .heading .star { margin-left:auto }
  .compact { width:min(100%,620px) }
  .split { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:start; gap:16px }
  .wide { grid-column:1/-1 }
  .fields,.unit-select,.regex { display:grid; grid-auto-columns:minmax(0,1fr); grid-auto-flow:column; gap:10px; align-items:end }
  .unit-select { grid-template-columns:minmax(0,1fr) auto minmax(0,1fr) }
  .regex { grid-template-columns:minmax(0,1fr) 92px; width:100%; max-width:600px }
  .controls { gap:8px 16px; align-items:end }
  .controls:empty { display:none }
  .controls > label:not(.check) { flex:1 1 auto; max-width:215px }
  .check { font-weight:450; padding:2px; min-height:44px }
  .segments { gap:0 }
  .segments button:first-child { border-radius:10px 0 0 10px }
  .segments button:last-child { border-radius:0 10px 10px 0; margin-left:-1px }
  .editor { display:grid; gap:8px }
  .editor input,.editor textarea,.regex input,.example { font-family:var(--mono) }
  .editor textarea { min-height:154px; line-height:1.58; border-radius:12px; padding:14px; tab-size:2 }
  .actions { gap:1px }
  .picker { position:relative; flex-direction:row; justify-content:center; padding:8px 10px; min-height:44px; border-radius:9px; color:var(--muted); cursor:pointer; overflow:hidden }
  .picker input { position:absolute; inset:0; opacity:0; width:100%; height:100%; cursor:pointer }
  .picker:focus-within { outline:2px solid var(--accent) }
  .picker.big { flex-direction:column; padding:22px; border:1px dashed var(--accent); color:var(--accent); background:var(--tint); font-weight:560 }
  .waiting,.note { padding:16px; border-radius:12px; font-size:14px }
  .waiting { border:1px dashed var(--border); text-align:center; color:var(--muted) }
  .error { color:var(--danger); white-space:pre-wrap }
  .error.note { background:color-mix(in srgb,var(--danger) 8%,transparent) }
  .result .bar { padding:4px 5px 4px 15px; font-size:14px; min-height:50px; border-bottom:1px solid var(--border) }
  .result pre,.prose,.file { padding:15px; max-height:65svh; overflow:auto }
  .result pre,dd { font:14px/1.6 var(--mono); white-space:pre-wrap; overflow-wrap:anywhere }
  .result pre { user-select:text }
  .reuse { justify-self:start }
  dl { margin:0 }
  .pair { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:11px 6px 11px 15px }
  .pair + .pair { border-top:1px solid var(--border) }
  dt { color:var(--muted); font-size:13px }
  dd { margin:2px 0 0; max-height:48svh; overflow:auto }
  .prose :global(* + *) { margin-top:.8em }
  .prose :global(blockquote) { margin-inline:0; padding-left:1em; border-left:3px solid var(--accent) }
  .prose :global(pre) { padding:12px; border-radius:8px; background:var(--raised) }
  .prose :global(table) { border-collapse:collapse }
  .prose :global(td),.prose :global(th) { border:1px solid var(--border); padding:6px }
  .diff ins { background:color-mix(in srgb,#2cb675 23%,transparent); text-decoration:underline }
  .diff del { background:color-mix(in srgb,var(--danger) 21%,transparent) }
  .swatch,.gradient { width:100%; min-height:140px; border-radius:11px }
  input[type=color] { cursor:pointer; width:100% }
  .stop { text-align:center; font:13px var(--mono) }
  .stop input { min-height:68px }
  .preview,.qr { display:grid; gap:14px; justify-items:center; align-items:center }
  .preview { border-radius:13px; padding:12px; background:var(--raised) }
  .preview img { max-height:42svh; object-fit:contain; min-width:0 }
  .qr img { width:min(100%,330px); border-radius:10px; image-rendering:pixelated }
  .downloads { display:grid; gap:8px; grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr)) }
  .save { background:var(--tint); min-height:44px; justify-content:center; border-radius:10px; font-size:14px; padding:9px 13px; font-weight:560 }
  @media(max-width:740px) {
    .split { grid-template-columns:minmax(0,1fr); gap:13px }
    .tools { gap:13px }
    .top { gap:3px }
    .top .privacy { font-size:12px }
    .categories { flex-wrap:nowrap; overflow-x:auto; padding:4px; margin:-4px; scrollbar-width:thin }
    .categories button { flex:none; min-height:42px }
    .cards { gap:8px }
    .card a { padding-block:12px }
    .editor textarea { height:clamp(155px,24svh,240px) }
    .segments { width:100% }
    .segments button { flex:1; padding-inline:6px }
    .controls { gap:6px 10px }
    .controls > label:not(.check) { max-width:none }
    .panel .row { gap:6px }
    .panel .row button { padding-inline:10px; flex:1 }
    .fields { gap:7px }
    .privacy { line-height:1.3 }
    .waiting { padding:12px }
  }
</style>
