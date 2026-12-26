/**
 * Parses JSON responses from LLMs and salvages valid partial arrays/objects
 * if a large multi-item fridge or pantry scan truncates at `max_tokens`.
 */
export function parseOrSalvageJson<T = unknown>(raw: string): T | null {
  if (!raw || typeof raw !== 'string') return null;

  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  if (!cleaned) return null;

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Continue to extraction & truncation salvage
  }

  const start = cleaned.indexOf('{');
  if (start === -1) return null;

  const slice = cleaned.slice(start);
  const lastBrace = slice.lastIndexOf('}');
  if (lastBrace > 0) {
    try {
      return JSON.parse(slice.slice(0, lastBrace + 1)) as T;
    } catch {
      // Fall through to structural truncation salvage
    }
  }

  return salvageTruncatedObject<T>(slice);
}

function salvageTruncatedObject<T>(src: string): T | null {
  const stack: ('{' | '[')[] = [];
  let inString = false;
  let escaped = false;

  // Track safe cut checkpoints right after a complete array element or top-level value
  const safeCheckpoints: { index: number; stackSnapshot: ('{' | '[')[] }[] = [];

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === '{' || ch === '[') {
      stack.push(ch);
      continue;
    }

    if (ch === '}' || ch === ']') {
      const expected = ch === '}' ? '{' : '[';
      if (stack.length > 0 && stack[stack.length - 1] === expected) {
        stack.pop();
        // Whenever an object/value inside an array closes (or a complete nested structure closes), record a checkpoint
        if (stack.length > 0) {
          safeCheckpoints.push({
            index: i + 1,
            stackSnapshot: [...stack],
          });
        } else {
          try {
            return JSON.parse(src.slice(0, i + 1)) as T;
          } catch {
            // keep scanning
          }
        }
      }
      continue;
    }

    // Comma outside strings inside an array of primitives (e.g. "detectedItems":["Tomatoes","Eggs","Lem)
    if (ch === ',' && stack.length > 0 && stack[stack.length - 1] === '[') {
      safeCheckpoints.push({
        index: i,
        stackSnapshot: [...stack],
      });
    }
  }

  // Try checkpoints from latest to earliest so we keep every completed item
  for (let c = safeCheckpoints.length - 1; c >= 0; c--) {
    const cp = safeCheckpoints[c];
    let candidate = src.slice(0, cp.index).replace(/,\s*$/, '');
    const closers = cp.stackSnapshot
      .slice()
      .reverse()
      .map((open) => (open === '{' ? '}' : ']'))
      .join('');
    candidate += closers;
    try {
      return JSON.parse(candidate) as T;
    } catch {
      // try earlier checkpoint
    }
  }

  return null;
}
