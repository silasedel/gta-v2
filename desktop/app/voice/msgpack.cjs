// Minimal MessagePack encode / decode for the Fish Audio live TTS socket (the desktop app ships without node modules).
// Covers what the protocol uses: nil, booleans, numbers, strings, binary, arrays and maps.

function encode(value) {
  const parts = [];
  write(value, parts);
  return Buffer.concat(parts);
}

function header(parts, small, smallMax, codes, n) {
  if (small !== null && n <= smallMax) {
    parts.push(Buffer.from([small | n]));
    return;
  }
  const [c8, c16, c32] = codes;
  if (c8 !== null && n < 0x100) parts.push(Buffer.from([c8, n]));
  else if (n < 0x10000) {
    const b = Buffer.alloc(3);
    b[0] = c16;
    b.writeUInt16BE(n, 1);
    parts.push(b);
  } else {
    const b = Buffer.alloc(5);
    b[0] = c32;
    b.writeUInt32BE(n, 1);
    parts.push(b);
  }
}

function write(v, parts) {
  if (v === null || v === undefined) {
    parts.push(Buffer.from([0xc0]));
  } else if (v === true || v === false) {
    parts.push(Buffer.from([v ? 0xc3 : 0xc2]));
  } else if (typeof v === 'number') {
    writeNumber(v, parts);
  } else if (typeof v === 'string') {
    const s = Buffer.from(v, 'utf8');
    header(parts, 0xa0, 31, [0xd9, 0xda, 0xdb], s.length);
    parts.push(s);
  } else if (Buffer.isBuffer(v) || v instanceof Uint8Array) {
    header(parts, null, 0, [0xc4, 0xc5, 0xc6], v.length);
    parts.push(Buffer.from(v.buffer, v.byteOffset, v.byteLength));
  } else if (Array.isArray(v)) {
    header(parts, 0x90, 15, [null, 0xdc, 0xdd], v.length);
    for (const x of v) write(x, parts);
  } else if (typeof v === 'object') {
    const keys = Object.keys(v).filter((k) => v[k] !== undefined);
    header(parts, 0x80, 15, [null, 0xde, 0xdf], keys.length);
    for (const k of keys) {
      write(k, parts);
      write(v[k], parts);
    }
  } else throw new Error('msgpack: cannot encode ' + typeof v);
}

function writeNumber(n, parts) {
  if (Number.isInteger(n) && n >= 0 && n < 0x80) parts.push(Buffer.from([n]));
  else if (Number.isInteger(n) && n < 0 && n >= -32)
    parts.push(Buffer.from([0xe0 | (n + 32)]));
  else if (Number.isInteger(n) && n >= 0 && n <= 0xffffffff) {
    const b = Buffer.alloc(5);
    b[0] = 0xce;
    b.writeUInt32BE(n, 1);
    parts.push(b);
  } else if (Number.isInteger(n) && n < 0 && n >= -0x80000000) {
    const b = Buffer.alloc(5);
    b[0] = 0xd2;
    b.writeInt32BE(n, 1);
    parts.push(b);
  } else {
    const b = Buffer.alloc(9);
    b[0] = 0xcb;
    b.writeDoubleBE(n, 1);
    parts.push(b);
  }
}

function decode(buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  const st = { b, i: 0 };
  return read(st);
}

function read(st) {
  const b = st.b;
  const c = b[st.i++];
  if (c <= 0x7f) return c;
  if (c >= 0xe0) return c - 0x100;
  if ((c & 0xf0) === 0x80) return readMap(st, c & 0x0f);
  if ((c & 0xf0) === 0x90) return readArray(st, c & 0x0f);
  if ((c & 0xe0) === 0xa0) return readStr(st, c & 0x1f);
  switch (c) {
    case 0xc0:
      return null;
    case 0xc2:
      return false;
    case 0xc3:
      return true;
    case 0xc4:
      return readBin(st, b.readUInt8((st.i += 1) - 1));
    case 0xc5:
      return readBin(st, b.readUInt16BE((st.i += 2) - 2));
    case 0xc6:
      return readBin(st, b.readUInt32BE((st.i += 4) - 4));
    case 0xca:
      return b.readFloatBE((st.i += 4) - 4);
    case 0xcb:
      return b.readDoubleBE((st.i += 8) - 8);
    case 0xcc:
      return b.readUInt8((st.i += 1) - 1);
    case 0xcd:
      return b.readUInt16BE((st.i += 2) - 2);
    case 0xce:
      return b.readUInt32BE((st.i += 4) - 4);
    case 0xcf:
      return Number(b.readBigUInt64BE((st.i += 8) - 8));
    case 0xd0:
      return b.readInt8((st.i += 1) - 1);
    case 0xd1:
      return b.readInt16BE((st.i += 2) - 2);
    case 0xd2:
      return b.readInt32BE((st.i += 4) - 4);
    case 0xd3:
      return Number(b.readBigInt64BE((st.i += 8) - 8));
    case 0xd9:
      return readStr(st, b.readUInt8((st.i += 1) - 1));
    case 0xda:
      return readStr(st, b.readUInt16BE((st.i += 2) - 2));
    case 0xdb:
      return readStr(st, b.readUInt32BE((st.i += 4) - 4));
    case 0xdc:
      return readArray(st, b.readUInt16BE((st.i += 2) - 2));
    case 0xdd:
      return readArray(st, b.readUInt32BE((st.i += 4) - 4));
    case 0xde:
      return readMap(st, b.readUInt16BE((st.i += 2) - 2));
    case 0xdf:
      return readMap(st, b.readUInt32BE((st.i += 4) - 4));
    default:
      throw new Error('msgpack: unsupported type 0x' + c.toString(16));
  }
}

function readStr(st, n) {
  const s = st.b.toString('utf8', st.i, st.i + n);
  st.i += n;
  return s;
}

function readBin(st, n) {
  const out = st.b.subarray(st.i, st.i + n);
  st.i += n;
  return out;
}

function readArray(st, n) {
  const out = [];
  for (let k = 0; k < n; k++) out.push(read(st));
  return out;
}

function readMap(st, n) {
  const out = {};
  for (let k = 0; k < n; k++) {
    const key = read(st);
    out[key] = read(st);
  }
  return out;
}

module.exports = { encode, decode };
