"""The background music: every mood has its own instruments, speed and scale, and every story (seed) its own key, chords and tune."""
import numpy as np

SR = 44100
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
tt = lambda d: np.arange(int(d * SR)) / SR

# chords: [root above the key, minor?] for each bar; several rows = several possible songs
MOODS = {
    'sad': dict(bpm=(56, 64), scale=(0, 2, 3, 5, 7, 8, 10), gain=1.0, songs=(((0, 1), (8, 0), (3, 0), (10, 0)), ((0, 1), (5, 1), (8, 0), (7, 1)), ((0, 1), (3, 0), (5, 1), (0, 1)))),
    'happy': dict(bpm=(104, 118), scale=(0, 2, 4, 7, 9), gain=1.0, songs=(((0, 0), (5, 0), (7, 0), (0, 0)), ((0, 0), (9, 1), (5, 0), (7, 0)), ((0, 0), (7, 0), (5, 0), (7, 0)))),
    'tense': dict(bpm=(84, 94), scale=(0, 1, 3, 5, 7, 8), gain=.95, songs=(((0, 1), (0, 1), (1, 0), (0, 1)), ((0, 1), (8, 0), (0, 1), (1, 0)))),
    'hope': dict(bpm=(76, 86), scale=(0, 2, 4, 5, 7, 9, 11), gain=1.05, songs=(((5, 0), (7, 0), (9, 1), (0, 0)), ((0, 0), (7, 0), (9, 1), (5, 0)), ((9, 1), (5, 0), (0, 0), (7, 0)))),
    'warm': dict(bpm=(70, 80), scale=(0, 2, 4, 7, 9), gain=.95, songs=(((0, 0), (9, 1), (5, 0), (7, 0)), ((0, 0), (4, 1), (5, 0), (0, 0)), ((0, 0), (5, 0), (2, 1), (7, 0)))),
}


def shape(x, a, r):
    n, i, o = len(x), int(a * SR), int(r * SR)
    i, o = min(n, i), min(n, o)
    x[:i] *= np.sin(np.linspace(0, np.pi / 2, i)) if i else 1
    if o:
        x[n - o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2
    return x


def piano(m, d):
    f, t = hz(m), tt(d + 1.4)
    x = sum(np.sin(2 * np.pi * f * h * (1 + .0004 * h * h) * t) / h ** 1.7 * np.exp(-(1.1 + .55 * h) * t * (f / 260) ** .4) for h in range(1, 7))
    return shape(x, .006, .5)


def strum(m, d):                       # dotara / ukulele: short and bright
    f, t = hz(m), tt(min(d + .5, 1.3))
    return shape(sum(np.sin(2 * np.pi * f * h * t) * abs(np.sin(h * .9)) / h ** .9 * np.exp(-(3.4 + 1.3 * h) * t) for h in range(1, 9)), .002, .1)


def guitar(m, d):                      # soft nylon string
    f, t = hz(m), tt(d + 1.2)
    return shape(sum(np.sin(2 * np.pi * f * h * t) * abs(np.sin(h * .62)) / h ** 1.3 * np.exp(-(1.5 + .8 * h) * t) for h in range(1, 7)), .004, .4)


def flute(m, d, rng):                  # bamboo flute: slides in, then vibrato, a little breath
    t = tt(d + .12)
    f = hz(m) * (1 - .035 * np.exp(-t * 22)) * (1 + .0055 * np.sin(2 * np.pi * 5 * t) * np.clip((t - .25) / .5, 0, 1))
    p = 2 * np.pi * np.cumsum(f) / SR
    n = rng.normal(size=len(t))
    n = np.convolve(n, np.ones(9) / 9, 'same') - np.convolve(n, np.ones(60) / 60, 'same')
    return shape(np.sin(p) + .22 * np.sin(2 * p) + .09 * np.sin(3 * p) + .045 * n, .09, .18)


def strings(m, d, slow=.7):
    f, t = hz(m), tt(d + .8)
    x = sum(np.sin(2 * np.pi * f * k * h * t + h * j + .15 * np.sin(2 * np.pi * 4.6 * t + j)) / h ** 1.55 for j, k in enumerate((.9965, 1, 1.0035)) for h in range(1, 7))
    return shape(x / 3, slow, .8)


def bell(m, d):
    f, t = hz(m), tt(1.6)
    return shape(np.sin(2 * np.pi * f * t) * np.exp(-4 * t) + .35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-9 * t), .002, .2)


def drum(kind, rng):
    if kind == 'low':                  # dhol, left hand
        t = tt(.34)
        return shape(np.sin(2 * np.pi * (72 * t + 3.2 * (1 - np.exp(-26 * t)))) * np.exp(-11 * t), .002, .08)
    if kind == 'tap':                  # dhol, right hand
        t = tt(.12)
        return shape((.7 * np.sin(2 * np.pi * 330 * t) + .4 * np.sin(2 * np.pi * 512 * t) + .25 * rng.normal(size=len(t))) * np.exp(-42 * t), .001, .03)
    if kind == 'shake':
        t = tt(.07)
        return shape(np.diff(rng.normal(size=len(t) + 1)) * np.exp(-50 * t) * .4, .008, .03)
    t = tt(.9)                         # 'deep': far away heartbeat
    return shape(np.sin(2 * np.pi * (46 * t + 1.4 * (1 - np.exp(-20 * t)))) * np.exp(-6 * t), .006, .3)


def tune(rng, song, scale, key, lo, busy):
    """a melody of 8 bars as [beat, length, note]: phrase A, answer, A again, ending on the key note"""
    notes = sorted(key + s + 12 * o for s in scale for o in range(-1, 4) if lo <= key + s + 12 * o <= lo + 19)
    chord = lambda b: {(key + song[b % 4][0] + i) % 12 for i in (0, 3 if song[b % 4][1] else 4, 7)}
    rhythms = {2: [(0, 1), (1, .5), (1.5, .5), (2, 1), (3, 1)], 1: [(0, 1.5), (1.5, .5), (2, 2)], 0: [(0, 3)]}
    A = [rhythms[busy], rhythms[busy] if rng.random() < .5 else rhythms[max(0, busy - 1)]]
    out, i, moves = [], len(notes) // 2, {}
    for b in range(8):
        for n, (at, L) in enumerate(A[b % 2]):
            again = b in (4, 5) and (b - 4, n) in moves
            if again:
                i = moves[b - 4, n]
            else:
                i = int(np.clip(i + rng.choice([-2, -1, -1, 1, 1, 2]), 0, len(notes) - 1))
            if at in (0, 2):           # strong beats sit on the chord
                near = [k for k in range(len(notes)) if notes[k] % 12 in chord(b)]
                i = min(near, key=lambda k: abs(k - i)) if near else i
            moves[b, n] = i
            if b == 7 and at >= 2:
                continue
            out.append((b * 4 + at, L, notes[i]))
    return out


def room(x, sec, wet, rng):
    n = 1 << int(np.ceil(np.log2(x.shape[1] + sec * SR)))
    tail = rng.normal(size=(2, int(sec * SR))) * np.exp(-6.5 * tt(sec) / sec)
    f = np.fft.rfftfreq(n, 1 / SR)
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(tail, n) / (1 + (f / 2600) ** 2) * (f > 160), n)[:, :x.shape[1]]
    return x + y / (np.std(y) + 1e-9) * np.std(x) * wet


def music(mood, d, seed=1):
    """d seconds of stereo music. Same mood + same seed = the same theme, so it comes back in a story like a memory"""
    M = MOODS.get(mood, MOODS['warm'])
    mood = mood if mood in MOODS else 'warm'
    key = 57 + int(np.random.default_rng([seed, 99]).integers(-4, 5))      # one key for the whole story
    rng = np.random.default_rng([seed, sorted(MOODS).index(mood)])
    song = M['songs'][rng.integers(len(M['songs']))]
    beat = 60 / rng.uniform(*M['bpm'])
    out, cache, style = np.zeros((2, int((d + 6) * SR))), {}, int(rng.integers(3))

    def put(x, beats, g, pan=.5):
        a = int(max(0, beats * beat + rng.normal(0, .004)) * SR)
        x = x[:max(0, out.shape[1] - a)]
        out[0, a:a + len(x)] += x * g * np.sqrt(1 - pan)
        out[1, a:a + len(x)] += x * g * np.sqrt(pan)

    def note(fn, m, beats, *k):
        q = (fn.__name__, m, beats, k)
        if q not in cache:
            cache[q] = fn(m, beats * beat, *k)
        return cache[q]
    lead = tune(rng, song, M['scale'], key, {'sad': key + 9, 'happy': key + 12, 'hope': key + 12, 'warm': key + 7}.get(mood, key), {'happy': 2, 'warm': 1, 'hope': 1}.get(mood, 1 if rng.random() < .5 else 0))
    if mood == 'tense':
        lead = []
    bars = int(np.ceil(d / (beat * 4)))
    for b in range(bars):
        r, minor = song[b % 4]
        root = key + r - (12 if r > 6 else 0)
        c, at, turn = [root, root + (3 if minor else 4), root + 7], b * 4, b // 8
        if mood == 'sad':              # slow piano, low strings, flute alone above
            for k, m in ((0, root - 12), (1, c[0]), (2, c[2]), (3, c[1] + (12 if style else 0))):
                put(note(piano, m, 2), at + k, .22 if k else .3, .4)
            for m in c[:2] if b < 4 else c:
                put(note(strings, m, 4, 1.2), at, .075, .6)
        elif mood == 'happy':          # dotara, dhol, shaker, bells
            for k, up in ((0, 0), (1, 1), (1.5, 1), (2.5, 1), (3, 1), (3.5, 0)) if style else ((0, 0), (.5, 1), (1.5, 1), (2, 0), (2.5, 1), (3.5, 1)):
                for j, m in enumerate(c + [c[0] + 12]):
                    put(note(strum, m, .5), at + k + j * .02, .13 if up else .17, .35)
            for k in (0, 2):
                put(note(guitar, root - 12 if k == 0 else root - 5, 1), at + k, .32)
            for k in (0, 1.5, 2, 3.25) if style == 1 else (0, 1.75, 2.5):
                put(drum('low', rng), at + k, .3)
            for k in (1, 3, 3.5) if style != 2 else (1, 2.75, 3):
                put(drum('tap', rng), at + k, .13, .62)
            for k in np.arange(0, 4, .5):
                put(drum('shake', rng), at + k, .05 if k % 1 else .03, .75)
        elif mood == 'tense':          # drone, heartbeat, nervous strings
            for m, g in ((root - 12, .16), (root - 5, .07), (root + (1 if b % 4 == 3 else 0), .06)):
                put(note(strings, m, 4, .4), at, g, .5)
            for k in (0, .5, 2, 2.5) if style else (0, .5):
                put(drum('deep', rng), at + k, .5 if k % 1 == 0 else .3)
            for k in np.arange(0, 4, .5):
                put(note(strum, c[[0, 2, 1, 2][int(k * 2) % 4]] + (0 if b % 2 else 12), .25), at + k, .07 + .05 * (k / 4), .3 + .4 * (int(k * 2) % 2))
            if b % 4 == 2:
                put(note(piano, key + 24 + int(rng.choice([0, 1, 7, 8])), 3), at + 1, .1, .7)
        elif mood == 'hope':           # climbing piano, strings that open up
            for k, m in enumerate((c[0] - 12, c[0], c[2], c[0] + 12, c[1] + 12, c[0] + 12, c[2], c[1])):
                put(note(piano, m, 1), at + k / 2, .24 if k == 0 else .15, .4)
            for m in c + [c[0] + 12]:
                put(note(strings, m, 4), at, .05 + .025 * (b % 8) / 7, .6)
            if turn:
                put(drum('low', rng), at, .16)
        else:                          # warm: finger-picked guitar, soft pad
            for k, m in enumerate((c[0] - 12, c[2], c[0] + 12, c[1] + 12, c[2], c[0] + 12, c[1] + 12, c[2]) if style else (c[0] - 12, c[0], c[2], c[1] + 12, c[0] + 12, c[1] + 12, c[2], c[0])):
                put(note(guitar, m, 1), at + k / 2, .27 if k == 0 else .17, .42)
            for m in c:
                put(note(strings, m, 4, 1), at, .035, .6)
        for q, L, m in lead:           # the tune: 8 bars; rests now and then so it does not tire the listener
            if q // 4 != b % 8 or (turn % 3 == 2 and mood != 'happy') or (b < 2 and mood in ('warm', 'hope')):
                continue
            if mood == 'sad':
                put(flute(m, L * beat, rng), at + q % 4, .15, .55)
            elif mood == 'happy':
                put(note(bell, m + 12, L), at + q % 4, .13, .65) if turn % 2 else put(flute(m, L * beat * .8, rng), at + q % 4, .15, .6)
            elif mood == 'hope':
                put(note(strings, m, L, .12), at + q % 4, .15, .55)
            elif style == 2:
                put(flute(m, L * beat, rng), at + q % 4, .1, .6)
            else:
                put(note(piano, m, L), at + q % 4, .17, .6)
    out = room(out, {'happy': .9, 'tense': 2.2, 'sad': 2.4}.get(mood, 1.7), {'happy': .16, 'warm': .25}.get(mood, .4), rng)[:, :int(d * SR)]
    return out / (np.std(out) + 1e-9) * M['gain']
