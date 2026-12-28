"""Corrects the colour description of an H.264 film made by Blender, in place.

Blender converts the pictures with the BT.709 matrix, but writes "matrix 0" (pictures are RGB) into the film. Android then has to guess
how to turn it back into colours, and some decoders guess wrong. This sets the matrix to 1 (BT.709), both in the 'colr' box and in the
stream's own description (SPS), and says that the range is the limited one. It also prints profile and level.

    python tools/efai_universe/mp4_colour.py FILM.mp4..."""
import struct, sys


def raw(b):
    out, z = bytearray(), 0
    for x in b:
        if z >= 2 and x == 3:
            z = 0; continue
        out.append(x); z = z + 1 if x == 0 else 0
    return out


def escaped(b):
    out, z = bytearray(), 0
    for x in b:
        if z >= 2 and x <= 3:
            out.append(3); z = 0
        out.append(x); z = z + 1 if x == 0 else 0
    return bytes(out)


def fix(sps):
    bits = ''.join(f'{x:08b}' for x in raw(sps))
    # video_signal_type: present 1, format 5 (not said), range, colour description present 1, then primaries 1, transfer 1 or 13, matrix 0
    for tr in (1, 13):
        for rng in '01':
            key = '1' + '101' + rng + '1' + f'{1:08b}{tr:08b}'
            i = bits.find(key)
            if i >= 0:
                m = i + len(key); bits = bits[:i + 4] + '0' + bits[i + 5:i + 14] + f'{1:08b}' + f'{1:08b}' + bits[m + 8:]
                return escaped(bytes(int(bits[k:k + 8], 2) for k in range(0, len(bits), 8)))
    raise SystemExit('no colour description in the stream')


def find(b, path, start, end):
    """the places of nested boxes: [(offset of the size field, end)]"""
    p = start
    while p + 8 <= end:
        n = struct.unpack('>I', b[p:p + 4])[0]
        if b[p + 4:p + 8] == path[0]:
            if len(path) == 1:
                return [(p, p + n)]
            skip = {b'stsd': 16, b'avc1': 86}.get(path[0], 8)
            return [(p, p + n)] + find(b, path[1:], p + skip, p + n)
        p += n
    raise SystemExit('box not found: ' + path[0].decode())


for name in sys.argv[1:]:
    b = bytearray(open(name, 'rb').read()); top = [b'moov', b'trak', b'mdia', b'minf', b'stbl', b'stsd', b'avc1']
    if b.find(b'moov') < b.find(b'mdat'):
        raise SystemExit('the index must be at the end of the film')
    c, _ = find(b, top + [b'colr'], 0, len(b))[-1]
    b[c + 12:c + 19] = struct.pack('>HHHB', 1, 1, 1, 0)
    chain = find(b, top + [b'avcC'], 0, len(b)); at = chain[-1][0] + 8; n = struct.unpack('>H', b[at + 6:at + 8])[0]
    new = fix(bytes(b[at + 8:at + 8 + n])); b[at + 6:at + 8 + n] = struct.pack('>H', len(new)) + new
    for p, _ in chain:
        b[p:p + 4] = struct.pack('>I', struct.unpack('>I', b[p:p + 4])[0] + len(new) - n)
    open(name, 'wb').write(b)
    print(name, 'profile', b[at + 1], 'level', b[at + 3] / 10, len(b), 'bytes')
