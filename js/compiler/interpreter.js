/**
 * Client-Side Arduino & ESP32 C++ Subset Compiler + Cooperative AST Interpreter.
 * Supports:
 * - #include, #define macros (line-preserving)
 * - Types: void, int, long, unsigned long, float, double, bool, boolean, byte, char, uint8_t..32_t, String
 * - Arrays, C++ hardware objects (Servo, LiquidCrystal_I2C, Adafruit_SSD1306, Adafruit_NeoPixel, DHT)
 * - Control flow: if/else, for, while, do-while, switch/case/default, break, continue, return
 * - Arduino & ESP32 APIs: GPIO, PWM, LEDC, ADC, pulseIn, tone, Serial, WiFi, Virtual IoT Cloud
 */

const TYPE_NAMES = new Set([
  "void", "int", "long", "short", "float", "double", "bool", "boolean",
  "char", "byte", "word", "String", "size_t",
  "uint8_t", "uint16_t", "uint32_t", "int8_t", "int16_t", "int32_t"
]);

const CLASS_NAMES = new Set([
  "Servo", "LiquidCrystal_I2C", "DHT", "Adafruit_NeoPixel", "Adafruit_SSD1306",
  "MPU6050", "Encoder"
]);

const MODIFIERS = new Set(["const", "unsigned", "signed", "static", "volatile"]);

/**
 * Strip comments and expand simple #define macros while preserving exact 1-based line numbers.
 */
export function preprocessSource(raw) {
  // 1. Strip block & line comments while preserving '\n'
  let out = "";
  let i = 0;
  let inStr = false;
  let strCh = "";
  while (i < raw.length) {
    const ch = raw[i];
    const nxt = raw[i + 1];
    if (inStr) {
      out += ch;
      if (ch === "\\" && i + 1 < raw.length) {
        out += raw[i + 1];
        i += 2;
        continue;
      }
      if (ch === strCh) inStr = false;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = true;
      strCh = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && nxt === "/") {
      while (i < raw.length && raw[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && nxt === "*") {
      i += 2;
      while (i < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) {
        if (raw[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }

  // 2. Process #include and #define line by line
  const macros = new Map();
  const includes = [];
  const lines = out.split("\n");
  const processedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("#include")) {
      const m = trimmed.match(/[<"]([^>"]+)[>"]/);
      if (m) includes.push(m[1]);
      return "";
    }
    if (trimmed.startsWith("#define")) {
      const m = trimmed.match(/^#define\s+([A-Za-z_]\w*)\s+(.+)$/);
      if (m) {
        macros.set(m[1], m[2].trim());
      }
      return "";
    }
    if (trimmed.startsWith("#")) return "";

    let expanded = line;
    for (const [k, v] of macros.entries()) {
      expanded = expanded.replace(new RegExp(`\\b${k}\\b`, "g"), `(${v})`);
    }
    return expanded;
  });

  return {
    code: processedLines.join("\n"),
    includes
  };
}

export function tokenize(src) {
  const tokens = [];
  let i = 0;
  let line = 1;

  const multiOps = [
    "==", "!=", "<=", ">=", "&&", "||", "++", "--",
    "+=", "-=", "*=", "/=", "%=", "<<", ">>", "->", "::"
  ];

  while (i < src.length) {
    const ch = src[i];
    if (ch === "\n") {
      line++;
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // String literal
    if (ch === '"') {
      let val = "";
      const startLine = line;
      i++;
      while (i < src.length && src[i] !== '"') {
        if (src[i] === "\n") line++;
        if (src[i] === "\\" && i + 1 < src.length) {
          const esc = src[i + 1];
          if (esc === "n") val += "\n";
          else if (esc === "r") val += "\r";
          else if (esc === "t") val += "\t";
          else val += esc;
          i += 2;
        } else {
          val += src[i++];
        }
      }
      if (src[i] !== '"') {
        throw new SyntaxError(`Line ${startLine}: Unterminated string literal`);
      }
      i++;
      tokens.push({ type: "str", value: val, line: startLine });
      continue;
    }

    // Char literal
    if (ch === "'") {
      let val = "";
      const startLine = line;
      i++;
      if (src[i] === "\\" && i + 1 < src.length) {
        const esc = src[i + 1];
        if (esc === "n") val = "\n";
        else if (esc === "r") val = "\r";
        else if (esc === "t") val = "\t";
        else if (esc === "0") val = "\0";
        else val = esc;
        i += 2;
      } else {
        val = src[i++] || "";
      }
      if (src[i] === "'") i++;
      tokens.push({ type: "char", value: val, line: startLine });
      continue;
    }

    // Numbers (hex, binary, float, int)
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[i + 1] || ""))) {
      let rawNum = "";
      if (ch === "0" && (src[i + 1] === "x" || src[i + 1] === "X")) {
        rawNum = "0x";
        i += 2;
        while (i < src.length && /[0-9a-fA-F]/.test(src[i])) rawNum += src[i++];
        while (i < src.length && /[uUlL]/.test(src[i])) i++;
        tokens.push({ type: "num", value: parseInt(rawNum, 16), line });
        continue;
      }
      if (ch === "0" && (src[i + 1] === "b" || src[i + 1] === "B")) {
        i += 2;
        while (i < src.length && /[01]/.test(src[i])) rawNum += src[i++];
        tokens.push({ type: "num", value: parseInt(rawNum || "0", 2), line });
        continue;
      }
      while (i < src.length && /[0-9.]/.test(src[i])) rawNum += src[i++];
      while (i < src.length && /[fFuUlL]/.test(src[i])) i++;
      tokens.push({ type: "num", value: Number(rawNum), line });
      continue;
    }

    // Identifiers & Keywords
    if (/[A-Za-z_]/.test(ch)) {
      let id = "";
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) id += src[i++];
      tokens.push({ type: "id", value: id, line });
      continue;
    }

    // Multi-char operators
    const two = src.slice(i, i + 2);
    if (multiOps.includes(two)) {
      tokens.push({ type: "op", value: two, line });
      i += 2;
      continue;
    }

    // Single-char operators & punctuation
    tokens.push({ type: "sym", value: ch, line });
    i++;
  }

  tokens.push({ type: "eof", value: "", line });
  return tokens;
}

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }

  peek(offset = 0) {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  next() {
    return this.tokens[this.pos++];
  }

  match(val) {
    const t = this.peek();
    if (t.type !== "eof" && t.value === val) {
      this.pos++;
      return true;
    }
    return false;
  }

  expect(val) {
    const t = this.peek();
    if (t.value !== val) {
      throw new SyntaxError(`Line ${t.line}: Expected '${val}', found '${t.value || "end of file"}'`);
    }
    return this.next();
  }

  isTypeStart(offset = 0) {
    let k = offset;
    let sawMod = false;
    while (MODIFIERS.has(this.peek(k).value)) {
      sawMod = true;
      k++;
    }
    const tok = this.peek(k);
    if (TYPE_NAMES.has(tok.value) || CLASS_NAMES.has(tok.value)) return true;
    // "unsigned" alone acts as unsigned int
    if (sawMod && tok.type === "id") return true;
    return false;
  }

  consumeTypeSpec() {
    let isStatic = false;
    let isConst = false;
    while (MODIFIERS.has(this.peek().value)) {
      const m = this.next().value;
      if (m === "static") isStatic = true;
      if (m === "const") isConst = true;
    }
    let baseType = "int";
    if (TYPE_NAMES.has(this.peek().value) || CLASS_NAMES.has(this.peek().value)) {
      baseType = this.next().value;
      // Handle "long int"
      if (baseType === "long" && this.peek().value === "int") this.next();
    }
    while (this.peek().value === "*" || this.peek().value === "&") {
      this.next();
    }
    return { baseType, isStatic, isConst };
  }

  parseProgram() {
    const globals = [];
    const functions = new Map();

    while (this.peek().type !== "eof") {
      if (this.match(";")) continue;
      if (this.isTypeStart()) {
        const line = this.peek().line;
        const typeSpec = this.consumeTypeSpec();
        const nameTok = this.next();
        if (nameTok.type !== "id") {
          throw new SyntaxError(`Line ${nameTok.line}: Expected identifier after '${typeSpec.baseType}'`);
        }

        // Function definition or Class constructor variable!
        if (this.peek().value === "(" && !CLASS_NAMES.has(typeSpec.baseType)) {
          this.next(); // '('
          const params = [];
          if (this.peek().value !== ")") {
            do {
              const pType = this.consumeTypeSpec();
              let pName = "";
              if (this.peek().type === "id") {
                pName = this.next().value;
              }
              if (this.match("[")) this.expect("]");
              params.push({ type: pType.baseType, name: pName });
            } while (this.match(","));
          }
          this.expect(")");
          if (this.match(";")) {
            // Forward prototype declaration — ignore
            continue;
          }
          const body = this.parseBlock();
          functions.set(nameTok.value, {
            name: nameTok.value,
            returnType: typeSpec.baseType,
            params,
            body,
            line
          });
        } else {
          // Global variable, array, or C++ Hardware Object declaration
          const decls = this.parseVarDeclaratorsRest(typeSpec, nameTok.value, line);
          this.expect(";");
          globals.push(...decls);
        }
      } else {
        const bad = this.peek();
        throw new SyntaxError(`Line ${bad.line}: Unexpected top-level token '${bad.value}'`);
      }
    }

    return { globals, functions };
  }

  parseVarDeclaratorsRest(typeSpec, firstName, line) {
    const list = [];
    let currentName = firstName;

    while (true) {
      if (CLASS_NAMES.has(typeSpec.baseType)) {
        const ctorArgs = [];
        if (this.match("(")) {
          if (this.peek().value !== ")") {
            do {
              ctorArgs.push(this.parseExpression());
            } while (this.match(","));
          }
          this.expect(")");
        }
        list.push({
          kind: "ObjDecl",
          className: typeSpec.baseType,
          name: currentName,
          args: ctorArgs,
          line
        });
      } else {
        let isArray = false;
        let arraySizeExpr = null;
        if (this.match("[")) {
          isArray = true;
          if (this.peek().value !== "]") {
            arraySizeExpr = this.parseExpression();
          }
          this.expect("]");
        }

        let init = null;
        if (this.match("=")) {
          if (this.match("{")) {
            const items = [];
            if (this.peek().value !== "}") {
              do {
                if (this.peek().value === "}") break;
                items.push(this.parseExpression());
              } while (this.match(","));
            }
            this.expect("}");
            init = { kind: "ArrayInit", items };
          } else {
            init = this.parseExpression();
          }
        }

        list.push({
          kind: "VarDecl",
          varType: typeSpec.baseType,
          isStatic: typeSpec.isStatic,
          name: currentName,
          isArray,
          arraySizeExpr,
          init,
          line
        });
      }

      if (!this.match(",")) break;
      while (this.peek().value === "*" || this.peek().value === "&") this.next();
      const nextTok = this.next();
      if (nextTok.type !== "id") {
        throw new SyntaxError(`Line ${nextTok.line}: Expected variable name after ','`);
      }
      currentName = nextTok.value;
    }

    return list;
  }

  parseBlock() {
    const line = this.peek().line;
    this.expect("{");
    const stmts = [];
    while (this.peek().type !== "eof" && this.peek().value !== "}") {
      stmts.push(this.parseStatement());
    }
    this.expect("}");
    return { kind: "Block", stmts, line };
  }

  parseStatement() {
    const t = this.peek();
    if (t.value === "{") return this.parseBlock();
    if (this.match(";")) return { kind: "Empty", line: t.line };

    if (t.value === "if") {
      this.next();
      this.expect("(");
      const cond = this.parseExpression();
      this.expect(")");
      const thenBranch = this.parseStatement();
      let elseBranch = null;
      if (this.match("else")) {
        elseBranch = this.parseStatement();
      }
      return { kind: "If", cond, thenBranch, elseBranch, line: t.line };
    }

    if (t.value === "while") {
      this.next();
      this.expect("(");
      const cond = this.parseExpression();
      this.expect(")");
      const body = this.parseStatement();
      return { kind: "While", cond, body, line: t.line };
    }

    if (t.value === "do") {
      this.next();
      const body = this.parseStatement();
      this.expect("while");
      this.expect("(");
      const cond = this.parseExpression();
      this.expect(")");
      this.expect(";");
      return { kind: "DoWhile", cond, body, line: t.line };
    }

    if (t.value === "for") {
      this.next();
      this.expect("(");
      let init = null;
      if (!this.match(";")) {
        if (this.isTypeStart()) {
          const ts = this.consumeTypeSpec();
          const nm = this.next();
          init = { kind: "Decls", list: this.parseVarDeclaratorsRest(ts, nm.value, t.line) };
          this.expect(";");
        } else {
          init = this.parseExpression();
          this.expect(";");
        }
      }
      let cond = null;
      if (!this.match(";")) {
        cond = this.parseExpression();
        this.expect(";");
      }
      let step = null;
      if (this.peek().value !== ")") {
        step = this.parseExpression();
      }
      this.expect(")");
      const body = this.parseStatement();
      return { kind: "For", init, cond, step, body, line: t.line };
    }

    if (t.value === "switch") {
      this.next();
      this.expect("(");
      const disc = this.parseExpression();
      this.expect(")");
      this.expect("{");
      const cases = [];
      while (this.peek().type !== "eof" && this.peek().value !== "}") {
        if (this.match("case")) {
          const test = this.parseExpression();
          this.expect(":");
          const stmts = [];
          while (
            this.peek().value !== "case" &&
            this.peek().value !== "default" &&
            this.peek().value !== "}" &&
            this.peek().type !== "eof"
          ) {
            stmts.push(this.parseStatement());
          }
          cases.push({ test, stmts });
        } else if (this.match("default")) {
          this.expect(":");
          const stmts = [];
          while (
            this.peek().value !== "case" &&
            this.peek().value !== "}" &&
            this.peek().type !== "eof"
          ) {
            stmts.push(this.parseStatement());
          }
          cases.push({ test: null, stmts });
        } else {
          throw new SyntaxError(`Line ${this.peek().line}: Expected 'case' or 'default' in switch`);
        }
      }
      this.expect("}");
      return { kind: "Switch", disc, cases, line: t.line };
    }

    if (t.value === "return") {
      this.next();
      let expr = null;
      if (this.peek().value !== ";") {
        expr = this.parseExpression();
      }
      this.expect(";");
      return { kind: "Return", expr, line: t.line };
    }

    if (t.value === "break") {
      this.next();
      this.expect(";");
      return { kind: "Break", line: t.line };
    }

    if (t.value === "continue") {
      this.next();
      this.expect(";");
      return { kind: "Continue", line: t.line };
    }

    // Local variable declaration vs String(...) cast expression
    if (this.isTypeStart() && !(t.value === "String" && this.peek(1).value === "(")) {
      const ts = this.consumeTypeSpec();
      const nm = this.next();
      if (nm.type !== "id") {
        throw new SyntaxError(`Line ${nm.line}: Expected variable name`);
      }
      const list = this.parseVarDeclaratorsRest(ts, nm.value, t.line);
      this.expect(";");
      return { kind: "Decls", list, line: t.line };
    }

    const expr = this.parseExpression();
    this.expect(";");
    return { kind: "ExprStmt", expr, line: t.line };
  }

  parseExpression() {
    return this.parseAssignment();
  }

  parseAssignment() {
    const left = this.parseTernary();
    const opTok = this.peek();
    if (["=", "+=", "-=", "*=", "/=", "%="].includes(opTok.value)) {
      this.next();
      const right = this.parseAssignment();
      return { kind: "Assign", op: opTok.value, left, right, line: opTok.line };
    }
    return left;
  }

  parseTernary() {
    const cond = this.parseLogicalOr();
    if (this.match("?")) {
      const consequent = this.parseExpression();
      this.expect(":");
      const alternate = this.parseTernary();
      return { kind: "Ternary", cond, consequent, alternate, line: cond.line };
    }
    return cond;
  }

  parseLogicalOr() {
    let left = this.parseLogicalAnd();
    while (this.match("||")) {
      left = { kind: "Binary", op: "||", left, right: this.parseLogicalAnd(), line: left.line };
    }
    return left;
  }

  parseLogicalAnd() {
    let left = this.parseBitwiseOr();
    while (this.match("&&")) {
      left = { kind: "Binary", op: "&&", left, right: this.parseBitwiseOr(), line: left.line };
    }
    return left;
  }

  parseBitwiseOr() {
    let left = this.parseBitwiseXor();
    while (this.match("|")) {
      left = { kind: "Binary", op: "|", left, right: this.parseBitwiseXor(), line: left.line };
    }
    return left;
  }

  parseBitwiseXor() {
    let left = this.parseBitwiseAnd();
    while (this.match("^")) {
      left = { kind: "Binary", op: "^", left, right: this.parseBitwiseAnd(), line: left.line };
    }
    return left;
  }

  parseBitwiseAnd() {
    let left = this.parseEquality();
    while (this.match("&")) {
      left = { kind: "Binary", op: "&", left, right: this.parseEquality(), line: left.line };
    }
    return left;
  }

  parseEquality() {
    let left = this.parseRelational();
    while (this.peek().value === "==" || this.peek().value === "!=") {
      const op = this.next().value;
      left = { kind: "Binary", op, left, right: this.parseRelational(), line: left.line };
    }
    return left;
  }

  parseRelational() {
    let left = this.parseShift();
    while (["<", "<=", ">", ">="].includes(this.peek().value)) {
      const op = this.next().value;
      left = { kind: "Binary", op, left, right: this.parseShift(), line: left.line };
    }
    return left;
  }

  parseShift() {
    let left = this.parseAdditive();
    while (this.peek().value === "<<" || this.peek().value === ">>") {
      const op = this.next().value;
      left = { kind: "Binary", op, left, right: this.parseAdditive(), line: left.line };
    }
    return left;
  }

  parseAdditive() {
    let left = this.parseMultiplicative();
    while (this.peek().value === "+" || this.peek().value === "-") {
      const op = this.next().value;
      left = { kind: "Binary", op, left, right: this.parseMultiplicative(), line: left.line };
    }
    return left;
  }

  parseMultiplicative() {
    let left = this.parseUnary();
    while (["*", "/", "%"].includes(this.peek().value)) {
      const op = this.next().value;
      left = { kind: "Binary", op, left, right: this.parseUnary(), line: left.line };
    }
    return left;
  }

  parseUnary() {
    const t = this.peek();
    // C-style cast e.g. (int)x, (float)val
    if (t.value === "(" && TYPE_NAMES.has(this.peek(1).value) && this.peek(2).value === ")") {
      this.next();
      const castType = this.next().value;
      this.next();
      return { kind: "Cast", castType, arg: this.parseUnary(), line: t.line };
    }

    if (["!", "-", "+", "~", "&", "*", "++", "--"].includes(t.value)) {
      this.next();
      return { kind: "Unary", op: t.value, arg: this.parseUnary(), prefix: true, line: t.line };
    }
    return this.parsePostfix();
  }

  parsePostfix() {
    let expr = this.parsePrimary();
    while (true) {
      if (this.match("(")) {
        const args = [];
        if (this.peek().value !== ")") {
          do {
            args.push(this.parseExpression());
          } while (this.match(","));
        }
        this.expect(")");
        expr = { kind: "Call", callee: expr, args, line: expr.line };
      } else if (this.match("[")) {
        const index = this.parseExpression();
        this.expect("]");
        expr = { kind: "Index", object: expr, index, line: expr.line };
      } else if (this.match(".") || this.match("->") || this.match("::")) {
        const prop = this.next();
        expr = { kind: "Member", object: expr, property: prop.value, line: prop.line };
      } else if (this.peek().value === "++" || this.peek().value === "--") {
        const op = this.next().value;
        expr = { kind: "Unary", op, arg: expr, prefix: false, line: expr.line };
      } else {
        break;
      }
    }
    return expr;
  }

  parsePrimary() {
    const t = this.peek();
    if (t.type === "num") {
      this.next();
      return { kind: "Literal", value: t.value, line: t.line };
    }
    if (t.type === "str") {
      this.next();
      return { kind: "Literal", value: t.value, line: t.line };
    }
    if (t.type === "char") {
      this.next();
      return { kind: "Literal", value: t.value.length ? t.value.charCodeAt(0) : 0, isChar: true, ch: t.value, line: t.line };
    }
    if (t.value === "(") {
      this.next();
      const inner = this.parseExpression();
      this.expect(")");
      return inner;
    }
    if (t.type === "id") {
      this.next();
      if (t.value === "true") return { kind: "Literal", value: 1, line: t.line };
      if (t.value === "false") return { kind: "Literal", value: 0, line: t.line };
      return { kind: "Ident", name: t.value, line: t.line };
    }
    throw new SyntaxError(`Line ${t.line}: Unexpected token '${t.value || "EOF"}'`);
  }
}

export function compileSketch(rawSource) {
  const { code, includes } = preprocessSource(rawSource);
  const tokens = tokenize(code);
  const parser = new Parser(tokens);
  const ast = parser.parseProgram();
  if (!ast.functions.has("setup") && !ast.functions.has("loop")) {
    throw new SyntaxError("Line 1: Sketch must define void setup() and/or void loop().");
  }
  return { ast, includes };
}

// Control-flow signals inside generators
const SIG_BREAK = { sig: "break" };
const SIG_CONTINUE = { sig: "continue" };

class Scope {
  constructor(parent = null) {
    this.parent = parent;
    this.vars = new Map();
  }
  define(name, value) {
    this.vars.set(name, value);
  }
  hasLocal(name) {
    return this.vars.has(name);
  }
  get(name) {
    if (this.vars.has(name)) return this.vars.get(name);
    if (this.parent) return this.parent.get(name);
    return undefined;
  }
  set(name, val) {
    if (this.vars.has(name)) {
      this.vars.set(name, val);
      return true;
    }
    if (this.parent) return this.parent.set(name, val);
    return false;
  }
}

export class ArduinoRuntime {
  constructor(bus) {
    this.bus = bus;
    this.ast = null;
    this.running = false;
    this.simMillis = 0;
    this.waitUntilMillis = 0;
    this.currentLine = 0;
    this.speedMultiplier = 1;
    this.globalScope = null;
    this.staticVars = new Map();
    this.execIterator = null;
    this.onError = null;
    this.onLineChange = null;
  }

  loadAndStart(rawSource) {
    const compiled = compileSketch(rawSource);
    this.ast = compiled.ast;
    this.bus.resetMcuState();
    this.simMillis = 0;
    this.waitUntilMillis = 0;
    this.currentLine = 1;
    this.staticVars.clear();
    this.initGlobals();
    this.execIterator = this.mainCoroutine();
    this.running = true;
  }

  stop() {
    this.running = false;
    this.execIterator = null;
    this.bus.stopPinTone();
  }

  reset() {
    if (!this.ast) return;
    this.bus.resetMcuState();
    this.simMillis = 0;
    this.waitUntilMillis = 0;
    this.staticVars.clear();
    this.initGlobals();
    this.execIterator = this.mainCoroutine();
    this.running = true;
  }

  initGlobals() {
    const g = new Scope(null);
    // Standard Arduino & ESP32 Constants
    g.define("HIGH", 1);
    g.define("LOW", 0);
    g.define("INPUT", 0);
    g.define("OUTPUT", 1);
    g.define("INPUT_PULLUP", 2);
    g.define("LED_BUILTIN", this.bus.spec.builtinLedPin);
    g.define("A0", 14);
    g.define("A1", 15);
    g.define("A2", 16);
    g.define("A3", 17);
    g.define("A4", 18);
    g.define("A5", 19);
    g.define("PI", Math.PI);
    g.define("HALF_PI", Math.PI / 2);
    g.define("TWO_PI", Math.PI * 2);
    g.define("DEG_TO_RAD", Math.PI / 180);
    g.define("RAD_TO_DEG", 180 / Math.PI);
    g.define("DHT11", 11);
    g.define("DHT22", 22);
    g.define("WL_CONNECTED", 3);
    g.define("WL_IDLE_STATUS", 0);
    g.define("NEO_GRB", 1);
    g.define("NEO_KHZ800", 2);
    g.define("SSD1306_SWITCHCAPVCC", 2);
    g.define("WHITE", 1);
    g.define("BLACK", 0);
    g.define("SSD1306_WHITE", 1);
    g.define("SSD1306_BLACK", 0);
    g.define("Wire", { __type: "Wire" });
    g.define("Serial", this.createSerialObject());
    g.define("WiFi", this.createWiFiObject());
    g.define("IoT", this.createIoTObject());

    this.globalScope = g;
  }

  stepFrame(dtRealMs) {
    if (!this.running || !this.execIterator) return;
    const scaledDt = dtRealMs * this.speedMultiplier;
    this.simMillis += scaledDt;

    if (this.simMillis < this.waitUntilMillis) {
      return;
    }

    let budget = 550;
    try {
      while (budget-- > 0 && this.running) {
        if (this.simMillis < this.waitUntilMillis) break;
        const res = this.execIterator.next();
        if (res.done) {
          this.running = false;
          break;
        }
        if (res.value && res.value.delayMs > 0) {
          this.waitUntilMillis = this.simMillis + res.value.delayMs;
          break;
        }
      }
      if (this.onLineChange) {
        this.onLineChange(this.currentLine);
      }
    } catch (err) {
      this.running = false;
      if (this.onError) {
        this.onError(err);
      }
    }
  }

  *mainCoroutine() {
    // Evaluate global declarations
    for (const decl of this.ast.globals) {
      yield* this.evalDeclItem(decl, this.globalScope, "global");
    }

    const setupFn = this.ast.functions.get("setup");
    if (setupFn) {
      yield* this.callUserFunction(setupFn, []);
    }

    const loopFn = this.ast.functions.get("loop");
    if (loopFn) {
      while (true) {
        yield* this.callUserFunction(loopFn, []);
        // Tiny cooperative yield at end of each loop() pass so tight loops stay fluid
        yield { tick: true };
      }
    }
  }

  *evalDeclItem(d, scope, fnKey) {
    this.currentLine = d.line;
    if (d.kind === "ObjDecl") {
      const evaledArgs = [];
      for (const a of d.args) {
        evaledArgs.push(yield* this.evalExpr(a, scope));
      }
      scope.define(d.name, this.instantiateHardwareObject(d.className, evaledArgs));
      return;
    }

    if (d.isStatic) {
      const staticKey = `${fnKey}::${d.name}::${d.line}`;
      if (!this.staticVars.has(staticKey)) {
        const initVal = d.init ? yield* this.evalInit(d, scope) : this.defaultForType(d.varType);
        this.staticVars.set(staticKey, initVal);
      }
      // Proxy static var through global static map by binding getter reference
      scope.define(d.name, this.staticVars.get(staticKey));
      scope.vars.set(`__static_${d.name}`, staticKey);
      return;
    }

    const val = yield* this.evalInit(d, scope);
    scope.define(d.name, val);
  }

  *evalInit(d, scope) {
    if (d.isArray) {
      const size = d.arraySizeExpr ? Math.max(0, Math.trunc(yield* this.evalExpr(d.arraySizeExpr, scope))) : 0;
      if (d.init && d.init.kind === "ArrayInit") {
        const arr = [];
        for (const item of d.init.items) {
          arr.push(yield* this.evalExpr(item, scope));
        }
        while (arr.length < size) arr.push(0);
        return arr;
      }
      return new Array(size || 8).fill(0);
    }
    if (d.init) {
      const raw = yield* this.evalExpr(d.init, scope);
      return this.coerceType(d.varType, raw);
    }
    return this.defaultForType(d.varType);
  }

  defaultForType(t) {
    if (t === "String") return "";
    return 0;
  }

  coerceType(t, v) {
    if (t === "String") return String(v ?? "");
    if (["int", "long", "short", "byte", "uint8_t", "uint16_t", "uint32_t", "int8_t", "int16_t", "int32_t", "char"].includes(t)) {
      const n = Math.trunc(Number(v) || 0);
      if (t === "byte" || t === "uint8_t") return ((n % 256) + 256) % 256;
      return n;
    }
    if (t === "bool" || t === "boolean") return v ? 1 : 0;
    if (t === "float" || t === "double") return Number(v) || 0;
    return v;
  }

  *callUserFunction(fnDef, argValues) {
    const fnScope = new Scope(this.globalScope);
    for (let i = 0; i < fnDef.params.length; i++) {
      const p = fnDef.params[i];
      if (p.name) {
        fnScope.define(p.name, this.coerceType(p.type, argValues[i]));
      }
    }
    const res = yield* this.execBlock(fnDef.body, fnScope, fnDef.name);
    if (res && res.sig === "return") {
      return res.value;
    }
    return 0;
  }

  *execBlock(block, parentScope, fnKey) {
    const blockScope = new Scope(parentScope);
    for (const st of block.stmts) {
      const sig = yield* this.execStmt(st, blockScope, fnKey);
      // Persist any mutated static variables back
      for (const [k, v] of blockScope.vars.entries()) {
        if (k.startsWith("__static_")) {
          const varName = k.slice(9);
          this.staticVars.set(v, blockScope.vars.get(varName));
        }
      }
      if (sig) return sig;
    }
    return null;
  }

  *execStmt(st, scope, fnKey) {
    this.currentLine = st.line;
    yield { tick: true };

    switch (st.kind) {
      case "Empty":
        return null;

      case "Block":
        return yield* this.execBlock(st, scope, fnKey);

      case "Decls":
        for (const item of st.list) {
          yield* this.evalDeclItem(item, scope, fnKey);
        }
        return null;

      case "ExprStmt":
        yield* this.evalExpr(st.expr, scope);
        return null;

      case "If": {
        const c = yield* this.evalExpr(st.cond, scope);
        if (c) {
          return yield* this.execStmt(st.thenBranch, scope, fnKey);
        } else if (st.elseBranch) {
          return yield* this.execStmt(st.elseBranch, scope, fnKey);
        }
        return null;
      }

      case "While": {
        while (yield* this.evalExpr(st.cond, scope)) {
          const sig = yield* this.execStmt(st.body, scope, fnKey);
          if (sig === SIG_BREAK) break;
          if (sig === SIG_CONTINUE) {
            yield { tick: true };
            continue;
          }
          if (sig && sig.sig === "return") return sig;
          yield { tick: true };
        }
        return null;
      }

      case "DoWhile": {
        do {
          const sig = yield* this.execStmt(st.body, scope, fnKey);
          if (sig === SIG_BREAK) break;
          if (sig && sig.sig === "return") return sig;
          yield { tick: true };
        } while (yield* this.evalExpr(st.cond, scope));
        return null;
      }

      case "For": {
        const forScope = new Scope(scope);
        if (st.init) {
          if (st.init.kind === "Decls") {
            for (const d of st.init.list) yield* this.evalDeclItem(d, forScope, fnKey);
          } else {
            yield* this.evalExpr(st.init, forScope);
          }
        }
        while (st.cond ? yield* this.evalExpr(st.cond, forScope) : true) {
          const sig = yield* this.execStmt(st.body, forScope, fnKey);
          if (sig === SIG_BREAK) break;
          if (sig && sig.sig === "return") return sig;
          if (st.step) yield* this.evalExpr(st.step, forScope);
          yield { tick: true };
        }
        return null;
      }

      case "Switch": {
        const val = yield* this.evalExpr(st.disc, scope);
        let matched = false;
        const swScope = new Scope(scope);
        for (const c of st.cases) {
          if (!matched) {
            if (c.test === null) {
              matched = true;
            } else {
              const tVal = yield* this.evalExpr(c.test, swScope);
              if (tVal === val) matched = true;
            }
          }
          if (matched) {
            for (const s of c.stmts) {
              const sig = yield* this.execStmt(s, swScope, fnKey);
              if (sig === SIG_BREAK) return null;
              if (sig) return sig;
            }
          }
        }
        return null;
      }

      case "Break":
        return SIG_BREAK;

      case "Continue":
        return SIG_CONTINUE;

      case "Return": {
        const value = st.expr ? yield* this.evalExpr(st.expr, scope) : 0;
        return { sig: "return", value };
      }

      default:
        return null;
    }
  }

  writeLValue(target, val, scope) {
    if (target.kind === "Ident") {
      if (!scope.set(target.name, val)) {
        throw new ReferenceError(`Line ${target.line}: Undeclared variable '${target.name}'`);
      }
      // Also update static backing if static in enclosing scope
      let s = scope;
      while (s) {
        if (s.vars.has(`__static_${target.name}`)) {
          this.staticVars.set(s.vars.get(`__static_${target.name}`), val);
          break;
        }
        s = s.parent;
      }
      return val;
    }
    throw new SyntaxError(`Line ${target.line}: Invalid assignment target`);
  }

  *evalExpr(expr, scope) {
    this.currentLine = expr.line;

    switch (expr.kind) {
      case "Literal":
        return expr.value;

      case "Ident": {
        const v = scope.get(expr.name);
        if (v !== undefined) return v;
        throw new ReferenceError(`Line ${expr.line}: '${expr.name}' was not declared in this scope`);
      }

      case "Cast": {
        const v = yield* this.evalExpr(expr.arg, scope);
        return this.coerceType(expr.castType, v);
      }

      case "Ternary": {
        const c = yield* this.evalExpr(expr.cond, scope);
        return c ? yield* this.evalExpr(expr.consequent, scope) : yield* this.evalExpr(expr.alternate, scope);
      }

      case "Assign": {
        const rhs = yield* this.evalExpr(expr.right, scope);
        if (expr.left.kind === "Index") {
          const arr = yield* this.evalExpr(expr.left.object, scope);
          const idx = Math.trunc(yield* this.evalExpr(expr.left.index, scope));
          if (!Array.isArray(arr)) throw new TypeError(`Line ${expr.line}: Indexed target is not an array`);
          const cur = arr[idx] ?? 0;
          const nextVal = this.applyAssignOp(expr.op, cur, rhs);
          arr[idx] = nextVal;
          return nextVal;
        }
        const cur = yield* this.evalExpr(expr.left, scope);
        const nextVal = this.applyAssignOp(expr.op, cur, rhs);
        return this.writeLValue(expr.left, nextVal, scope);
      }

      case "Unary": {
        if (expr.op === "&") {
          // Address-of e.g. &Wire
          return yield* this.evalExpr(expr.arg, scope);
        }
        if (expr.op === "++" || expr.op === "--") {
          const delta = expr.op === "++" ? 1 : -1;
          if (expr.arg.kind === "Index") {
            const arr = yield* this.evalExpr(expr.arg.object, scope);
            const idx = Math.trunc(yield* this.evalExpr(expr.arg.index, scope));
            const old = Number(arr[idx] || 0);
            arr[idx] = old + delta;
            return expr.prefix ? arr[idx] : old;
          }
          const old = Number(yield* this.evalExpr(expr.arg, scope));
          const updated = old + delta;
          this.writeLValue(expr.arg, updated, scope);
          return expr.prefix ? updated : old;
        }
        const v = yield* this.evalExpr(expr.arg, scope);
        if (expr.op === "!") return v ? 0 : 1;
        if (expr.op === "-") return -Number(v);
        if (expr.op === "+") return +Number(v);
        if (expr.op === "~") return ~Math.trunc(Number(v));
        return v;
      }

      case "Binary": {
        if (expr.op === "&&") {
          const l = yield* this.evalExpr(expr.left, scope);
          if (!l) return 0;
          const r = yield* this.evalExpr(expr.right, scope);
          return r ? 1 : 0;
        }
        if (expr.op === "||") {
          const l = yield* this.evalExpr(expr.left, scope);
          if (l) return 1;
          const r = yield* this.evalExpr(expr.right, scope);
          return r ? 1 : 0;
        }
        const l = yield* this.evalExpr(expr.left, scope);
        const r = yield* this.evalExpr(expr.right, scope);
        switch (expr.op) {
          case "+":
            if (typeof l === "string" || typeof r === "string") return String(l) + String(r);
            return Number(l) + Number(r);
          case "-": return Number(l) - Number(r);
          case "*": return Number(l) * Number(r);
          case "/": return Number(r) === 0 ? 0 : Number(l) / Number(r);
          case "%": return Number(r) === 0 ? 0 : Math.trunc(Number(l)) % Math.trunc(Number(r));
          case "==": return l == r ? 1 : 0;
          case "!=": return l != r ? 1 : 0;
          case "<": return l < r ? 1 : 0;
          case "<=": return l <= r ? 1 : 0;
          case ">": return l > r ? 1 : 0;
          case ">=": return l >= r ? 1 : 0;
          case "&": return Math.trunc(l) & Math.trunc(r);
          case "|": return Math.trunc(l) | Math.trunc(r);
          case "^": return Math.trunc(l) ^ Math.trunc(r);
          case "<<": return Math.trunc(l) << Math.trunc(r);
          case ">>": return Math.trunc(l) >> Math.trunc(r);
          default: return 0;
        }
      }

      case "Index": {
        const obj = yield* this.evalExpr(expr.object, scope);
        const idx = Math.trunc(yield* this.evalExpr(expr.index, scope));
        if (typeof obj === "string") return obj.charCodeAt(idx) || 0;
        if (Array.isArray(obj)) return obj[idx] ?? 0;
        return 0;
      }

      case "Member": {
        const obj = yield* this.evalExpr(expr.object, scope);
        if (typeof obj === "string") {
          return this.bindStringMethod(obj, expr.property);
        }
        if (obj && typeof obj === "object") {
          const val = obj[expr.property];
          if (typeof val === "function") return val.bind(obj);
          return val;
        }
        return undefined;
      }

      case "Call": {
        const argVals = [];
        for (const a of expr.args) {
          argVals.push(yield* this.evalExpr(a, scope));
        }

        // Direct global / user function call
        if (expr.callee.kind === "Ident") {
          const fnName = expr.callee.name;
          if (this.ast.functions.has(fnName)) {
            return yield* this.callUserFunction(this.ast.functions.get(fnName), argVals);
          }
          return yield* this.callBuiltinFunction(fnName, argVals, expr.line);
        }

        // Method call e.g. Serial.println(...), lcd.print(...), WiFi.begin(...)
        const fn = yield* this.evalExpr(expr.callee, scope);
        if (typeof fn === "function") {
          const res = fn(...argVals);
          if (res && typeof res === "object" && res.__delayMs) {
            yield { delayMs: res.__delayMs };
            return res.returnValue ?? 0;
          }
          return res ?? 0;
        }
        throw new TypeError(`Line ${expr.line}: Attempted to call unknown method or function`);
      }

      default:
        return 0;
    }
  }

  applyAssignOp(op, cur, rhs) {
    switch (op) {
      case "=": return rhs;
      case "+=": return (typeof cur === "string" || typeof rhs === "string") ? String(cur) + String(rhs) : Number(cur) + Number(rhs);
      case "-=": return Number(cur) - Number(rhs);
      case "*=": return Number(cur) * Number(rhs);
      case "/=": return Number(rhs) === 0 ? 0 : Number(cur) / Number(rhs);
      case "%=": return Number(rhs) === 0 ? 0 : Math.trunc(cur) % Math.trunc(rhs);
      default: return rhs;
    }
  }

  *callBuiltinFunction(name, args, line) {
    switch (name) {
      case "pinMode":
        this.bus.pinMode(args[0], args[1]);
        return 0;
      case "digitalWrite":
        this.bus.digitalWrite(args[0], args[1]);
        return 0;
      case "digitalRead":
        return this.bus.digitalRead(args[0]);
      case "analogRead":
        return this.bus.analogRead(args[0]);
      case "analogWrite":
      case "dacWrite":
        this.bus.analogWrite(args[0], args[1]);
        return 0;
      case "ledcSetup":
        this.bus.ledcSetup(args[0], args[1], args[2]);
        return 0;
      case "ledcAttachPin":
        this.bus.ledcAttachPin(args[0], args[1]);
        return 0;
      case "ledcAttach":
        this.bus.ledcSetup(0, args[1] || 5000, args[2] || 8);
        this.bus.ledcAttachPin(args[0], 0);
        return 1;
      case "ledcWrite":
        this.bus.ledcWrite(args[0], args[1]);
        return 0;
      case "delay": {
        const ms = Math.max(0, Number(args[0]) || 0);
        if (ms > 0) yield { delayMs: ms };
        return 0;
      }
      case "delayMicroseconds": {
        const us = Math.max(0, Number(args[0]) || 0);
        if (us >= 1000) yield { delayMs: us / 1000 };
        return 0;
      }
      case "millis":
        return Math.floor(this.simMillis);
      case "micros":
        return Math.floor(this.simMillis * 1000);
      case "pulseIn":
        yield { delayMs: 4 };
        return this.bus.measureUltrasonicPulse(args[0]);
      case "tone":
        this.bus.playPinTone(args[0], args[1], args[2] || 0);
        return 0;
      case "noTone":
        this.bus.stopPinTone();
        return 0;
      case "map": {
        const [x, inMin, inMax, outMin, outMax] = args.map(Number);
        if (inMax === inMin) return outMin;
        return Math.trunc(((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin);
      }
      case "constrain":
        return Math.min(Number(args[2]), Math.max(Number(args[1]), Number(args[0])));
      case "min":
        return Math.min(Number(args[0]), Number(args[1]));
      case "max":
        return Math.max(Number(args[0]), Number(args[1]));
      case "abs":
        return Math.abs(Number(args[0]));
      case "sq":
        return Number(args[0]) * Number(args[0]);
      case "sqrt":
        return Math.sqrt(Math.max(0, Number(args[0])));
      case "pow":
        return Math.pow(Number(args[0]), Number(args[1]));
      case "sin":
        return Math.sin(Number(args[0]));
      case "cos":
        return Math.cos(Number(args[0]));
      case "tan":
        return Math.tan(Number(args[0]));
      case "round":
        return Math.round(Number(args[0]));
      case "floor":
        return Math.floor(Number(args[0]));
      case "ceil":
        return Math.ceil(Number(args[0]));
      case "isnan":
        return Number.isNaN(Number(args[0])) ? 1 : 0;
      case "random": {
        if (args.length === 1) return Math.floor(Math.random() * Math.max(1, Number(args[0])));
        const lo = Number(args[0]) || 0;
        const hi = Number(args[1]) || 1;
        return Math.floor(lo + Math.random() * Math.max(0, hi - lo));
      }
      case "randomSeed":
        return 0;
      case "String": {
        const val = args[0];
        if (typeof val === "number" && args.length >= 2) {
          const arg2 = Number(args[1]);
          if (arg2 === 16) return Math.trunc(val).toString(16).toUpperCase();
          if (arg2 === 2) return Math.trunc(val).toString(2);
          return val.toFixed(Math.max(0, Math.min(6, arg2)));
        }
        return String(val ?? "");
      }
      default:
        throw new ReferenceError(`Line ${line}: Unknown function '${name}()'`);
    }
  }

  bindStringMethod(str, prop) {
    switch (prop) {
      case "length": return () => str.length;
      case "toInt": return () => parseInt(str, 10) || 0;
      case "toFloat": return () => parseFloat(str) || 0;
      case "trim": return () => str.trim();
      case "toUpperCase": return () => str.toUpperCase();
      case "toLowerCase": return () => str.toLowerCase();
      case "substring": return (a, b) => str.substring(a, b);
      case "indexOf": return (sub) => str.indexOf(String(sub));
      case "startsWith": return (sub) => (str.startsWith(String(sub)) ? 1 : 0);
      case "equalsIgnoreCase": return (other) => (str.toLowerCase() === String(other).toLowerCase() ? 1 : 0);
      default: return () => 0;
    }
  }

  createSerialObject() {
    const formatArg = (val, fmt) => {
      if (typeof val === "number" && typeof fmt === "number") {
        if (!Number.isInteger(val)) return val.toFixed(Math.max(0, Math.min(6, fmt)));
      }
      if (typeof val === "number" && !Number.isInteger(val) && fmt === undefined) {
        return Number(val.toFixed(2)).toString();
      }
      return String(val ?? "");
    };

    return {
      begin: (baud) => {
        this.bus.baudRate = Number(baud) || 9600;
      },
      print: (val, fmt) => {
        this.bus.emitSerial(formatArg(val, fmt));
      },
      println: (val, fmt) => {
        if (val === undefined) this.bus.emitSerial("\n");
        else this.bus.emitSerial(formatArg(val, fmt) + "\n");
      },
      printf: (fmt, ...rest) => {
        let idx = 0;
        const out = String(fmt ?? "").replace(/%(?:\.(\d+))?([dfsx%])/g, (_, prec, spec) => {
          if (spec === "%") return "%";
          const v = rest[idx++];
          if (spec === "d") return String(Math.trunc(Number(v) || 0));
          if (spec === "f") return Number(v || 0).toFixed(prec ? Number(prec) : 2);
          if (spec === "x") return Math.trunc(Number(v) || 0).toString(16);
          return String(v ?? "");
        });
        this.bus.emitSerial(out);
      },
      available: () => this.bus.serialRxBuffer.length,
      readString: () => {
        const s = this.bus.serialRxBuffer;
        this.bus.serialRxBuffer = "";
        return s.trim();
      },
      readStringUntil: (delimArg) => {
        const delim = typeof delimArg === "number" ? String.fromCharCode(delimArg) : String(delimArg || "\n");
        const idx = this.bus.serialRxBuffer.indexOf(delim);
        if (idx === -1) {
          const all = this.bus.serialRxBuffer;
          this.bus.serialRxBuffer = "";
          return all;
        }
        const chunk = this.bus.serialRxBuffer.slice(0, idx);
        this.bus.serialRxBuffer = this.bus.serialRxBuffer.slice(idx + delim.length);
        return chunk.trim();
      },
      parseInt: () => {
        const m = this.bus.serialRxBuffer.match(/-?\d+/);
        if (!m) return 0;
        this.bus.serialRxBuffer = this.bus.serialRxBuffer.slice(m.index + m[0].length);
        return parseInt(m[0], 10);
      },
      parseFloat: () => {
        const m = this.bus.serialRxBuffer.match(/-?\d+(\.\d+)?/);
        if (!m) return 0;
        this.bus.serialRxBuffer = this.bus.serialRxBuffer.slice(m.index + m[0].length);
        return parseFloat(m[0]);
      }
    };
  }

  createWiFiObject() {
    return {
      begin: (ssid) => {
        if (this.bus.boardType !== "esp32") {
          this.bus.warnings.add("WiFi.begin() called on Arduino Uno — switch to ESP32 DevKit V1 for Wi-Fi!");
          return 0;
        }
        this.bus.wifi.ssid = String(ssid || "CircuitForge_WiFi");
        this.bus.wifi.connected = true;
        this.bus.wifi.ip = "192.168.4.42";
        this.bus.iotLogs.unshift({
          time: new Date().toLocaleTimeString(),
          dir: "WIFI",
          topic: "Associated",
          payload: `${this.bus.wifi.ssid} (${this.bus.wifi.ip})`
        });
        return { __delayMs: 180, returnValue: 3 };
      },
      status: () => (this.bus.wifi.connected ? 3 : 0),
      localIP: () => this.bus.wifi.ip,
      SSID: () => this.bus.wifi.ssid,
      RSSI: () => this.bus.wifi.rssi,
      disconnect: () => {
        this.bus.wifi.connected = false;
        this.bus.wifi.ip = "0.0.0.0";
      }
    };
  }

  createIoTObject() {
    return {
      begin: (deviceId) => {
        this.bus.iotDeviceName = String(deviceId || "esp32-node");
      },
      publish: (key, value) => {
        this.bus.publishIoT(key, value);
        return 1;
      },
      read: (controlKey) => {
        const k = String(controlKey);
        if (k in this.bus.iotControls) return this.bus.iotControls[k];
        return 0;
      }
    };
  }

  instantiateHardwareObject(className, args) {
    if (className === "Servo") {
      let pin = null;
      let currentAngle = 90;
      return {
        attach: (p) => {
          pin = p;
          this.bus.writeServo(pin, currentAngle);
        },
        write: (angle) => {
          currentAngle = Math.max(0, Math.min(180, Math.round(Number(angle) || 0)));
          if (pin !== null) this.bus.writeServo(pin, currentAngle);
        },
        read: () => currentAngle,
        detach: () => { pin = null; }
      };
    }

    if (className === "LiquidCrystal_I2C") {
      const cols = Number(args[1]) || 16;
      const rows = Number(args[2]) || 2;
      const getLcd = () => this.bus.components.find((c) => c.type === "lcd1602");

      const writeStr = (val) => {
        const lcd = getLcd();
        if (!lcd) return;
        const text = typeof val === "number" && !Number.isInteger(val) ? val.toFixed(1) : String(val ?? "");
        const rowIdx = Math.max(0, Math.min(rows - 1, lcd.state.cursorRow || 0));
        let colIdx = Math.max(0, Math.min(cols - 1, lcd.state.cursorCol || 0));
        const chars = lcd.state.lines[rowIdx].split("");
        for (let i = 0; i < text.length && colIdx < cols; i++, colIdx++) {
          chars[colIdx] = text[i];
        }
        lcd.state.lines[rowIdx] = chars.join("");
        lcd.state.cursorCol = colIdx;
      };

      return {
        init: () => {
          const lcd = getLcd();
          if (lcd) lcd.state.backlight = true;
        },
        begin: () => {
          const lcd = getLcd();
          if (lcd) lcd.state.backlight = true;
        },
        backlight: () => {
          const lcd = getLcd();
          if (lcd) lcd.state.backlight = true;
        },
        noBacklight: () => {
          const lcd = getLcd();
          if (lcd) lcd.state.backlight = false;
        },
        clear: () => {
          const lcd = getLcd();
          if (lcd) {
            lcd.state.lines = ["                ", "                "];
            lcd.state.cursorCol = 0;
            lcd.state.cursorRow = 0;
          }
        },
        home: () => {
          const lcd = getLcd();
          if (lcd) {
            lcd.state.cursorCol = 0;
            lcd.state.cursorRow = 0;
          }
        },
        setCursor: (c, r) => {
          const lcd = getLcd();
          if (lcd) {
            lcd.state.cursorCol = Math.max(0, Math.min(15, Math.trunc(Number(c) || 0)));
            lcd.state.cursorRow = Math.max(0, Math.min(1, Math.trunc(Number(r) || 0)));
          }
        },
        print: writeStr,
        println: writeStr
      };
    }

    if (className === "DHT") {
      const pin = args[0] ?? 4;
      return {
        begin: () => {},
        readTemperature: (isFahrenheit) => {
          const { temp } = this.bus.readDht(pin);
          return isFahrenheit ? temp * 1.8 + 32 : temp;
        },
        readHumidity: () => this.bus.readDht(pin).humidity
      };
    }

    if (className === "Adafruit_NeoPixel") {
      const count = Math.max(1, Math.min(16, Number(args[0]) || 8));
      const buffer = Array.from({ length: count }, () => [0, 0, 0]);
      let brightness = 255;
      const getRing = () => this.bus.components.find((c) => c.type === "neopixel");

      return {
        begin: () => {},
        numPixels: () => count,
        setBrightness: (b) => {
          brightness = Math.max(0, Math.min(255, Math.trunc(Number(b) || 255)));
        },
        Color: (r, g, b) => (((r & 255) << 16) | ((g & 255) << 8) | (b & 255)) >>> 0,
        setPixelColor: (idx, cOrR, g, b) => {
          const i = Math.trunc(Number(idx) || 0);
          if (i < 0 || i >= count) return;
          if (g !== undefined && b !== undefined) {
            buffer[i] = [cOrR & 255, g & 255, b & 255];
          } else {
            const packed = Number(cOrR) >>> 0;
            buffer[i] = [(packed >> 16) & 255, (packed >> 8) & 255, packed & 255];
          }
        },
        clear: () => {
          for (let i = 0; i < count; i++) buffer[i] = [0, 0, 0];
        },
        show: () => {
          const ring = getRing();
          if (ring) {
            ring.state.brightness = brightness;
            ring.state.pixels = buffer.map(([r, g, b]) => [
              Math.round((r * brightness) / 255),
              Math.round((g * brightness) / 255),
              Math.round((b * brightness) / 255)
            ]);
          }
        }
      };
    }

    if (className === "Adafruit_SSD1306") {
      let stagedCmds = [];
      let cursorX = 0;
      let cursorY = 0;
      let textSize = 1;
      const getOled = () => this.bus.components.find((c) => c.type === "oled");

      return {
        begin: () => 1,
        clearDisplay: () => {
          stagedCmds = [];
        },
        setCursor: (x, y) => {
          cursorX = Number(x) || 0;
          cursorY = Number(y) || 0;
        },
        setTextSize: (s) => {
          textSize = Math.max(1, Math.min(4, Math.trunc(Number(s) || 1)));
        },
        setTextColor: () => {},
        print: (val) => {
          const txt = typeof val === "number" && !Number.isInteger(val) ? val.toFixed(1) : String(val ?? "");
          stagedCmds.push({ op: "text", x: cursorX, y: cursorY, size: textSize, text: txt });
          cursorX += txt.length * 6 * textSize;
        },
        println: (val) => {
          const txt = typeof val === "number" && !Number.isInteger(val) ? val.toFixed(1) : String(val ?? "");
          stagedCmds.push({ op: "text", x: cursorX, y: cursorY, size: textSize, text: txt });
          cursorX = 0;
          cursorY += 9 * textSize;
        },
        drawRect: (x, y, w, h) => {
          stagedCmds.push({ op: "rect", x, y, w, h, fill: false });
        },
        fillRect: (x, y, w, h) => {
          stagedCmds.push({ op: "rect", x, y, w, h, fill: true });
        },
        drawCircle: (x, y, r) => {
          stagedCmds.push({ op: "circle", x, y, r, fill: false });
        },
        fillCircle: (x, y, r) => {
          stagedCmds.push({ op: "circle", x, y, r, fill: true });
        },
        drawLine: (x1, y1, x2, y2) => {
          stagedCmds.push({ op: "line", x1, y1, x2, y2 });
        },
        display: () => {
          const oled = getOled();
          if (oled) {
            oled.state.commands = [...stagedCmds];
            oled.state.dirty = true;
          }
        }
      };
    }

    if (className === "MPU6050") {
      return {
        begin: () => 1,
        update: () => {},
        getYaw: () => Number(this.bus.robotTelemetry.yaw.toFixed(2)),
        getPitch: () => Number(this.bus.robotTelemetry.pitch.toFixed(2)),
        getRoll: () => Number(this.bus.robotTelemetry.roll.toFixed(2)),
        getGyroZ: () => Number(this.bus.robotTelemetry.gyroZ.toFixed(2)),
        getAccX: () => Number(this.bus.robotTelemetry.accX.toFixed(2)),
        getAccY: () => Number(this.bus.robotTelemetry.accY.toFixed(2))
      };
    }

    if (className === "Encoder") {
      const pin = args[0] ?? 2;
      let zeroOffset = 0;
      return {
        read: () => this.bus.readEncoderTicks(pin) - zeroOffset,
        write: (val) => {
          zeroOffset = this.bus.readEncoderTicks(pin) - (Number(val) || 0);
        },
        reset: () => {
          zeroOffset = this.bus.readEncoderTicks(pin);
        }
      };
    }

    return {};
  }
}
