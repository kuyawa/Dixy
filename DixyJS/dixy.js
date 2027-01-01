// dixy.js — Dixy 1.0 parser & serializer

const DEFAULT_INDENT = 1;

function measureIndent(line, tabWidth = DEFAULT_INDENT) {
  let indent = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === " ") indent += 1;
    else if (ch === "\t") indent += tabWidth;
    else break;
  }
  return indent;
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function normalizeBlock(entries) {
  if (entries.length === 0) return {};

  const keys = entries.map(([k]) => k);
  const allNonNegativeInts = keys.every((k) => /^(0|[1-9]\d*)$/.test(k));

  if (allNonNegativeInts) {
    const nums = keys.map(Number).sort((a, b) => a - b);
    const isContiguousArray = nums.every((n, idx) => n === idx);
    if (isContiguousArray) {
      const map = new Map(entries);
      return nums.map((n) => map.get(String(n)));
    }
  }

  const obj = {};
  for (const [k, v] of entries) {
    obj[k] = v;
  }
  return obj;
}

function coerceScalar(raw, { parseNull = true, coerce = false } = {}) {
  if (parseNull && raw === "?") return null;
  if (!coerce) return raw;

  if (raw === "true") return true;
  if (raw === "false") return false;
  if (/^[+-]?\d+$/.test(raw)) return Number(raw);
  if (/^[+-]?(\d+\.\d*|\.\d+)([eE][+-]?\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

/**
 * Parse Dixy 1.0 text into JS objects/arrays/primitives.
 * @param {string} text
 * @param {{ tabWidth?: number, parseNull?: boolean, coerce?: boolean }} [options]
 */
export function toDixy(text, options = {}) {
  const { tabWidth = DEFAULT_INDENT, parseNull = true, coerce = false } = options;
  const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
  let index = 0;

  function parseBlock(parentIndent) {
    const entries = [];
    let blockIndent = null;

    while (index < lines.length) {
      const rawLine = lines[index];
      const trimmed = rawLine.trim();

      // Ignore blank lines and full-line comments without breaking indentation
      if (trimmed.length === 0 || trimmed.startsWith("#")) {
        index += 1;
        continue;
      }

      const indent = measureIndent(rawLine, tabWidth);
      if (indent <= parentIndent) {
        break;
      }

      if (blockIndent === null) {
        blockIndent = indent;
      } else if (indent < blockIndent) {
        break;
      }

      const colonIdx = rawLine.indexOf(":");
      if (colonIdx === -1) {
        // Malformed line without colon: treat as comment/skip or preserve as key
        index += 1;
        continue;
      }

      const key = rawLine.slice(0, colonIdx).trim();
      const rawVal = rawLine.slice(colonIdx + 1).trim();
      index += 1;

      if (rawVal.length === 0) {
        // Nested block (object or array)
        const child = parseBlock(indent);
        entries.push([key, child]);
      } else {
        entries.push([key, coerceScalar(rawVal, { parseNull, coerce })]);
      }
    }

    return normalizeBlock(entries);
  }

  return parseBlock(-1);
}

/**
 * Serialize a JS value/object into Dixy 1.0 text.
 * @param {Record<string, any>} data
 * @param {{ tabWidth?: number, header?: string, nullToken?: string }} [options]
 */
export function toText(data, options = {}) {
  const {
    tabWidth = DEFAULT_INDENT,
    header = "# Dixy 1.0",
    nullToken = "?",
  } = options;

  function serializeEntries(entries, depth) {
    const pad = " ".repeat(depth * tabWidth);
    let out = "";

    for (const [key, value] of entries) {
      if (Array.isArray(value)) {
        if (value.length === 0) {
          out += `${pad}${key}:\n`;
        } else {
          out += `${pad}${key}:\n`;
          const listEntries = value.map((v, i) => [String(i), v]);
          out += serializeEntries(listEntries, depth + 1);
        }
      } else if (isPlainObject(value)) {
        out += `${pad}${key}:\n`;
        out += serializeEntries(Object.entries(value), depth + 1);
      } else if (value === null || value === undefined) {
        out += `${pad}${key}: ${nullToken}\n`;
      } else {
        out += `${pad}${key}: ${String(value)}\n`;
      }
    }

    return out;
  }

  const rootEntries = Array.isArray(data)
    ? data.map((v, i) => [String(i), v])
    : Object.entries(data ?? {});

  const prefix = header ? `${header}\n\n` : "";
  return prefix + serializeEntries(rootEntries, 0);
}

export async function loadDixyFile(filePath, options) {
  const { readFile } = await import("node:fs/promises");
  const text = await readFile(filePath, "utf8");
  return toDixy(text, options);
}

export async function saveDixyFile(filePath, data, options) {
  const { writeFile } = await import("node:fs/promises");
  await writeFile(filePath, toText(data, options), "utf8");
}

// END