// Reads the first sheet of an .xlsx workbook or a .csv file into rows of
// text cells, in the browser, without a spreadsheet library. Patient files
// never leave the device until the user confirms the import.

export class SpreadsheetError extends Error {
  code: 'type' | 'read' | 'empty'

  constructor(code: 'type' | 'read' | 'empty') {
    super(code)
    this.code = code
  }
}

/* ---------- CSV ---------- */

/** Excel's "CSV" in Arabic Windows is windows-1256, "CSV UTF-8" is UTF-8. */
function decodeText(bytes: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1256').decode(bytes)
  }
}

function detectDelimiter(text: string) {
  const firstLine = text.slice(0, text.search(/\r?\n|$/))
  const counts = [',', ';', '\t'].map((char) => [char, firstLine.split(char).length] as const)
  return counts.sort((a, b) => b[1] - a[1])[0][0]
}

function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '')
  const delimiter = detectDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      const next = text[index + 1]
      if (char === '"' && next === '"') {
        cell += '"'
        index += 1
      } else if (
        char === '"' &&
        (next === undefined ||
          next === delimiter ||
          // A line break after a quote ends the row only on its last column; before that it is text.
          ((next === '\n' || next === '\r') && (rows.length === 0 || row.length + 1 >= rows[0].length)))
      ) {
        quoted = false
      } else if (char === '"') {
        // Some systems (Dentolize among them) leave quotes inside a quoted cell unescaped.
        // A quote that is not followed by the end of the cell is kept as text.
        cell += '"'
      } else {
        cell += char
      }
    } else if (char === '"' && cell === '') {
      quoted = true
    } else if (char === delimiter) {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += char
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

/* ---------- XLSX (a zip of XML files) ---------- */

type ZipEntry = { method: number; size: number; offset: number }

function readZipDirectory(view: DataView<ArrayBuffer>) {
  // The end-of-central-directory record sits in the last 64 KB.
  let end = -1
  for (let index = view.byteLength - 22; index >= Math.max(0, view.byteLength - 65_558); index -= 1) {
    if (view.getUint32(index, true) === 0x06054b50) {
      end = index
      break
    }
  }
  if (end < 0) throw new SpreadsheetError('read')
  const count = view.getUint16(end + 10, true)
  let pointer = view.getUint32(end + 16, true)
  const entries = new Map<string, ZipEntry>()
  const names = new TextDecoder()
  for (let index = 0; index < count; index += 1) {
    if (view.getUint32(pointer, true) !== 0x02014b50) throw new SpreadsheetError('read')
    const method = view.getUint16(pointer + 10, true)
    const size = view.getUint32(pointer + 20, true)
    const nameLength = view.getUint16(pointer + 28, true)
    const extraLength = view.getUint16(pointer + 30, true)
    const commentLength = view.getUint16(pointer + 32, true)
    const offset = view.getUint32(pointer + 42, true)
    const name = names.decode(new Uint8Array(view.buffer, pointer + 46, nameLength))
    entries.set(name, { method, size, offset })
    pointer += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

async function readZipFile(view: DataView<ArrayBuffer>, entry: ZipEntry) {
  const nameLength = view.getUint16(entry.offset + 26, true)
  const extraLength = view.getUint16(entry.offset + 28, true)
  const start = entry.offset + 30 + nameLength + extraLength
  const bytes = new Uint8Array(view.buffer, start, entry.size)
  if (entry.method === 0) return new TextDecoder().decode(bytes)
  if (entry.method !== 8) throw new SpreadsheetError('read')
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Response(stream).text()
}

function xml(text: string) {
  return new DOMParser().parseFromString(text, 'application/xml')
}

function columnIndex(reference: string) {
  const letters = reference.replace(/\d+$/, '')
  let index = 0
  for (const char of letters) index = index * 26 + (char.charCodeAt(0) - 64)
  return index - 1
}

/** Text of an element's <t> runs, skipping phonetic hints. */
function runsText(node: Element) {
  return Array.from(node.getElementsByTagName('t'))
    .filter((item) => item.parentElement?.localName !== 'rPh')
    .map((item) => item.textContent ?? '')
    .join('')
}

async function parseXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const view = new DataView(buffer)
  const entries = readZipDirectory(view)
  const read = async (name: string) => {
    const entry = entries.get(name)
    return entry ? readZipFile(view, entry) : null
  }

  // The first sheet in the workbook's tab order.
  let sheetPath = 'xl/worksheets/sheet1.xml'
  const workbook = await read('xl/workbook.xml')
  const relations = await read('xl/_rels/workbook.xml.rels')
  if (workbook && relations) {
    const firstSheet = xml(workbook).getElementsByTagName('sheet')[0]
    const relationId = firstSheet?.getAttribute('r:id')
    const target = Array.from(xml(relations).getElementsByTagName('Relationship'))
      .find((item) => item.getAttribute('Id') === relationId)
      ?.getAttribute('Target')
    if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target}`
  }

  const sharedXml = await read('xl/sharedStrings.xml')
  const shared = sharedXml ? Array.from(xml(sharedXml).getElementsByTagName('si')).map(runsText) : []
  const sheetXml = await read(sheetPath)
  if (!sheetXml) throw new SpreadsheetError('read')

  const rows: string[][] = []
  for (const rowNode of Array.from(xml(sheetXml).getElementsByTagName('row'))) {
    const row: string[] = []
    for (const cellNode of Array.from(rowNode.getElementsByTagName('c'))) {
      const type = cellNode.getAttribute('t')
      const raw = cellNode.getElementsByTagName('v')[0]?.textContent ?? ''
      let value = raw
      if (type === 's') value = shared[Number(raw)] ?? ''
      else if (type === 'inlineStr') value = runsText(cellNode)
      const reference = cellNode.getAttribute('r')
      row[reference ? columnIndex(reference) : row.length] = value
    }
    const index = Number(rowNode.getAttribute('r')) - 1
    rows[Number.isInteger(index) && index >= 0 ? index : rows.length] = Array.from(row, (value) => value ?? '')
  }
  return Array.from(rows, (row) => row ?? [])
}

/** Rows of trimmed text cells, as they appear in the file (row 1 = index 0). */
export async function readSpreadsheet(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase()
  const buffer = await file.arrayBuffer()
  let rows: string[][]
  try {
    if (name.endsWith('.xlsx')) rows = await parseXlsx(buffer)
    else if (name.endsWith('.csv') || name.endsWith('.txt')) rows = parseCsv(decodeText(new Uint8Array(buffer)))
    else throw new SpreadsheetError('type')
  } catch (error) {
    throw error instanceof SpreadsheetError ? error : new SpreadsheetError('read')
  }
  const cleaned = rows.map((row) => row.map((cell) => cell.trim()))
  if (!cleaned.some((row) => row.some(Boolean))) throw new SpreadsheetError('empty')
  return cleaned
}
