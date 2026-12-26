export interface EvalResult {
  value: number | null;
  isExpression: boolean;
  error: string | null;
}

/**
 * Normalizes friendly math symbols (*, /, ×, ÷, −) and strips commas/spaces.
 */
function normalizeExpression(raw: string): string {
  return raw
    .replace(/,/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/\s+/g, '');
}

/**
 * Formats an expression cleanly for display using ×, ÷, and −.
 */
export function formatExpressionDisplay(raw: string): string {
  return raw.replace(/\*/g, '×').replace(/\//g, '÷');
}

/**
 * Safe recursive-descent arithmetic evaluator supporting +, -, *, /, parentheses,
 * unary +/-, and decimals. Never uses eval or new Function.
 */
export function evaluateExpression(rawInput: string): EvalResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { value: null, isExpression: false, error: null };
  }

  let expr = normalizeExpression(trimmed);
  const isExpression = /[+\-*/()]/.test(expr.replace(/^-/, ''));

  // Tolerate trailing operators while typing (e.g. "120+" -> evaluate "120")
  while (/[+\-*/.(]$/.test(expr)) {
    expr = expr.slice(0, -1);
  }
  if (!expr) {
    return { value: null, isExpression, error: null };
  }

  // Validate allowed characters only
  if (!/^[0-9+\-*/().]+$/.test(expr)) {
    return { value: null, isExpression, error: 'Use numbers and + − × ÷ only.' };
  }

  // Auto-close unmatched opening parens while typing
  let openParens = 0;
  for (const ch of expr) {
    if (ch === '(') openParens++;
    else if (ch === ')') openParens--;
    if (openParens < 0) {
      return { value: null, isExpression, error: 'Check parentheses.' };
    }
  }
  if (openParens > 0) {
    expr += ')'.repeat(openParens);
  }

  let pos = 0;

  function peek(): string {
    return expr[pos] ?? '';
  }

  function consume(): string {
    return expr[pos++] ?? '';
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseFactor();
      if (op === '/') {
        if (right === 0) throw new Error('Cannot divide by zero.');
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  }

  function parseFactor(): number {
    if (peek() === '+') {
      consume();
      return parseFactor();
    }
    if (peek() === '-') {
      consume();
      return -parseFactor();
    }
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (peek() !== ')') throw new Error('Check parentheses.');
      consume();
      return val;
    }
    return parseNumber();
  }

  function parseNumber(): number {
    const start = pos;
    let seenDot = false;
    while (pos < expr.length) {
      const ch = expr[pos];
      if (ch >= '0' && ch <= '9') {
        pos++;
      } else if (ch === '.' && !seenDot) {
        seenDot = true;
        pos++;
      } else {
        break;
      }
    }
    if (start === pos) throw new Error('Incomplete calculation.');
    const num = Number(expr.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid number.');
    return num;
  }

  try {
    const result = parseExpression();
    if (pos !== expr.length) {
      return { value: null, isExpression, error: 'Check your formula.' };
    }
    if (!Number.isFinite(result)) {
      return { value: null, isExpression, error: 'Result is too large.' };
    }
    // Round to 2 decimals to prevent floating-point noise like 0.30000000000000004
    const rounded = Math.round((result + Number.EPSILON) * 100) / 100;
    return { value: rounded, isExpression, error: null };
  } catch (err) {
    return {
      value: null,
      isExpression,
      error: err instanceof Error ? err.message : 'Invalid calculation.',
    };
  }
}

export function formatNumericResult(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, '');
}
