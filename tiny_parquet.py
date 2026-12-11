# SPDX-License-Identifier: MIT
"""A small reader for Parquet files, in plain Python, for the one use Datasetup has for it: reading columns of
text out of a dataset file published on Hugging Face (a dictionary of tags), without asking the user to install
anything. It reads what such files use and no more: Snappy or no compression, data pages of the first and second
kind, PLAIN and dictionary encodings, and columns that are text or lists of text. Anything else raises ValueError
with what was met, so that a file this cannot read is refused instead of misread."""
import struct


class _Thrift:
    """Thrift's compact protocol, read into plain dicts {field id: value} and lists."""

    def __init__(self, data, pos=0):
        self.d, self.p = data, pos

    def varint(self):
        out = shift = 0
        while True:
            b = self.d[self.p]
            self.p += 1
            out |= (b & 0x7F) << shift
            if not b & 0x80:
                return out
            shift += 7

    def zigzag(self):
        n = self.varint()
        return (n >> 1) ^ -(n & 1)

    def value(self, kind):
        if kind in (1, 2):
            return kind == 1
        if kind == 3:
            self.p += 1
            return self.d[self.p - 1]
        if kind in (4, 5, 6):
            return self.zigzag()
        if kind == 7:
            self.p += 8
            return struct.unpack("<d", self.d[self.p - 8:self.p])[0]
        if kind == 8:
            n = self.varint()
            self.p += n
            return bytes(self.d[self.p - n:self.p])
        if kind in (9, 10):
            head = self.d[self.p]
            self.p += 1
            n, item = head >> 4, head & 15
            if n == 15:
                n = self.varint()
            if item in (1, 2):                             # booleans in a list take a byte each
                out = [self.d[self.p + i] == 1 for i in range(n)]
                self.p += n
                return out
            return [self.value(item) for _ in range(n)]
        if kind == 12:
            return self.struct()
        raise ValueError(f"a kind of field this reader does not know ({kind})")

    def struct(self):
        out, last = {}, 0
        while True:
            head = self.d[self.p]
            self.p += 1
            if head == 0:
                return out
            delta, kind = head >> 4, head & 15
            last = last + delta if delta else self.zigzag()
            out[last] = self.value(kind)


def _snappy(data):
    """Snappy's raw format, decompressed."""
    p = n = shift = 0
    while True:
        b = data[p]
        p += 1
        n |= (b & 0x7F) << shift
        if not b & 0x80:
            break
        shift += 7
    out = bytearray()
    end = len(data)
    while p < end:
        tag = data[p]
        p += 1
        kind = tag & 3
        if kind == 0:
            size = tag >> 2
            if size >= 60:
                extra = size - 59
                size = int.from_bytes(data[p:p + extra], "little")
                p += extra
            size += 1
            out += data[p:p + size]
            p += size
            continue
        if kind == 1:
            size, offset = ((tag >> 2) & 7) + 4, ((tag >> 5) << 8) | data[p]
            p += 1
        elif kind == 2:
            size, offset = (tag >> 2) + 1, data[p] | (data[p + 1] << 8)
            p += 2
        else:
            size, offset = (tag >> 2) + 1, int.from_bytes(data[p:p + 4], "little")
            p += 4
        start = len(out) - offset
        if offset <= 0 or start < 0:
            raise ValueError("the compressed data is damaged")
        if offset >= size:
            out += out[start:start + size]
        else:                                              # the copy overlaps what it writes: it repeats
            piece = out[start:]
            out += (piece * (size // offset + 1))[:size]
    if len(out) != n:
        raise ValueError("the compressed data is damaged")
    return bytes(out)


def _levels(data, pos, end, width, count):
    """Numbers in Parquet's mix of runs and bit-packed groups, `width` bits each: -> the first `count` of them."""
    out = []
    if width == 0:
        return [0] * count
    nbytes = (width + 7) // 8
    mask = (1 << width) - 1
    while len(out) < count and pos < end:
        head = shift = 0
        while True:
            b = data[pos]
            pos += 1
            head |= (b & 0x7F) << shift
            if not b & 0x80:
                break
            shift += 7
        if head & 1:
            groups = head >> 1
            size = groups * width                          # bytes: 8 values of `width` bits per group
            bits = int.from_bytes(data[pos:pos + size], "little")
            pos += size
            for _ in range(groups * 8):
                out.append(bits & mask)
                bits >>= width
        else:
            v = int.from_bytes(data[pos:pos + nbytes], "little")
            pos += nbytes
            out.extend([v] * (head >> 1))
    return out[:count]


def _strings(data, pos, count):
    out = []
    for _ in range(count):
        n = int.from_bytes(data[pos:pos + 4], "little")
        pos += 4
        out.append(data[pos:pos + n].decode("utf-8", "replace"))
        pos += n
    return out


def _width(n):
    return n.bit_length()


def read_columns(path, wanted):
    """The columns named in `wanted` (as "title", or "other_names.list.element" for what a list holds) of the
    Parquet file at `path`: -> {name: one value per row}. A text column gives a string or None per row; a column of
    lists gives a list of strings per row."""
    with open(path, "rb") as f:
        data = f.read()
    if data[:4] != b"PAR1" or data[-4:] != b"PAR1":
        raise ValueError("This is not a Parquet file.")
    flen = int.from_bytes(data[-8:-4], "little")
    meta = _Thrift(data, len(data) - 8 - flen).struct()
    # the schema is a tree written depth first; find each leaf's path and how deep its levels go
    schema, leaves, i = meta[2], {}, 1

    def walk(prefix, d, r):
        nonlocal i
        el = schema[i]
        i += 1
        name = el[4].decode("utf-8")
        rep = el.get(3, 0)
        d2, r2 = d + (1 if rep else 0), r + (1 if rep == 2 else 0)
        here = prefix + [name]
        kids = el.get(5, 0)
        if kids:
            for _ in range(kids):
                walk(here, d2, r2)
        else:
            leaves[".".join(here)] = (el.get(1), d2, r2)

    for _ in range(schema[0].get(5, 0)):
        walk([], 0, 0)
    for name in wanted:
        if name not in leaves:
            raise ValueError(f"The file has no column {name}.")
        if leaves[name][0] != 6:                           # BYTE_ARRAY
            raise ValueError(f"The column {name} does not hold text.")
    out = {name: [] for name in wanted}
    for group in meta[4]:
        for chunk in group[1]:
            cm = chunk[3]
            name = ".".join(x.decode("utf-8") for x in cm[3])
            if name not in out:
                continue
            _, max_def, max_rep = leaves[name]
            codec, total = cm[4], cm[5]
            if codec not in (0, 1):
                raise ValueError("The file is compressed in a way this reader does not know (only Snappy is read).")
            pos = cm.get(11) or cm[9]
            if cm.get(11) and cm[9] < pos:
                pos = cm[9]
            words, seen, rows = None, 0, out[name]
            while seen < total:
                t = _Thrift(data, pos)
                head = t.struct()
                body = data[t.p:t.p + head[3]]
                pos = t.p + head[3]
                kind = head[1]
                if kind == 2:                              # the chunk's dictionary
                    page = _snappy(body) if codec == 1 else body
                    words = _strings(page, 0, head[7][1])
                    continue
                if kind == 0:
                    page = _snappy(body) if codec == 1 else body
                    h, p = head[5], 0
                    n, enc = h[1], h[2]
                    reps = defs = None
                    if max_rep:
                        size = int.from_bytes(page[p:p + 4], "little")
                        reps = _levels(page, p + 4, p + 4 + size, _width(max_rep), n)
                        p += 4 + size
                    if max_def:
                        size = int.from_bytes(page[p:p + 4], "little")
                        defs = _levels(page, p + 4, p + 4 + size, _width(max_def), n)
                        p += 4 + size
                elif kind == 3:
                    h = head[8]
                    n, enc = h[1], h[4]
                    dl, rl = h[5], h[6]
                    reps = _levels(body, 0, rl, _width(max_rep), n) if max_rep else None
                    defs = _levels(body, rl, rl + dl, _width(max_def), n) if max_def else None
                    rest = body[rl + dl:]
                    page, p = (_snappy(rest) if codec == 1 and h.get(7, True) else rest), 0
                else:
                    continue                               # an index page: nothing to read from it
                seen += n
                present = n if defs is None else sum(1 for d in defs if d == max_def)
                if enc == 0:
                    vals = _strings(page, p, present)
                elif enc in (2, 8):
                    if words is None:
                        raise ValueError("The file refers to a dictionary it does not have.")
                    idx = _levels(page, p + 1, len(page), page[p], present)
                    vals = [words[k] for k in idx]
                else:
                    raise ValueError(f"The file's values are written in a way this reader does not know ({enc}).")
                it = iter(vals)
                if not max_rep:
                    rows.extend(next(it) if (defs is None or d == max_def) else None for d in (defs or [max_def] * n))
                else:
                    for k in range(n):
                        if reps[k] == 0:
                            rows.append([])
                        if defs is None or defs[k] == max_def:
                            rows[-1].append(next(it))
    return out
