"""Background music and small sound effects, made from scratch with numpy, then mixed under the voice."""
import pathlib, subprocess
import numpy as np

SR = 44100
R = np.random.default_rng(5)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
tt = lambda d: np.arange(int(d * SR)) / SR


def smooth(x, n):
    return np.convolve(x, np.ones(n) / n, 'same')


def noise(d, lo=1, hi=60):
    """soft noise: lo = smoothing (bigger = darker), hi = rumble removed"""
    x = R.normal(size=int(d * SR) + 8)[:int(d * SR)]
    x = smooth(x, lo)
    return (x - smooth(x, hi)) / (np.std(x) + 1e-9) * .2


def fade(x, a=.01, b=.05):
    n = len(x)
    i, o = min(n, int(a * SR)), min(n, int(b * SR))
    x = x.copy()
    x[:i] *= np.linspace(0, 1, i) if i else 1
    if o:
        x[-o:] *= np.linspace(1, 0, o)
    return x


def tone(f, d, k=6, h=(1, .3, .1)):
    t = tt(d)
    return sum(a * np.sin(2 * np.pi * f * (i + 1) * t) for i, a in enumerate(h)) * np.exp(-k * t)


def hits(d, times, fn):
    out = np.zeros(int(d * SR) + SR)
    for s in times:
        x = fn()
        a = int(s * SR)
        if a < len(out):
            x = x[:len(out) - a]
            out[a:a + len(x)] += x
    return out[:int(d * SR)] if d > 1 else out


def fx(name, d=None, run=False):
    if name == 'pop':
        t = tt(.09)
        return fade(np.sin(2 * np.pi * (330 * t + 2600 * t * t)) * np.exp(-28 * t) * .5, .002, .02)
    if name == 'steps':
        d = max(.5, d or 1.4)
        return hits(d, np.arange(.05, d, .24 if run else .42), lambda: fade(noise(.09, 14, 300) * np.exp(-36 * tt(.09)) + .5 * tone(82, .09, 40), .002, .02) * R.uniform(.7, 1))
    if name == 'knock':
        return hits(1.2, [0, .2, .4], lambda: tone(190, .16, 34, (1, .5, .3)) * .9)
    if name == 'door':
        return np.r_[fade(noise(.12, 8, 200) * np.exp(-20 * tt(.12)), .002, .02), np.zeros(int(.12 * SR)), tone(96, .3, 16, (1, .6, .3)) * .9]
    if name == 'thud':
        return tone(62, .5, 9, (1, .5, .2)) + np.pad(fade(noise(.1, 20, 300), .002, .05), (0, int(.5 * SR) - int(.1 * SR))) * .8
    if name == 'boom':
        t = tt(1.6)
        return np.sin(2 * np.pi * (46 * t + 16 * (1 - np.exp(-7 * t)) / 7 * 4)) * np.exp(-3 * t)
    if name == 'slap':
        return fade(noise(.16, 3, 60) * np.exp(-30 * tt(.16)) * 2, .001, .02)
    if name == 'break':
        return hits(1.1, np.sort(R.uniform(0, .4, 14)), lambda: tone(R.uniform(1800, 5200), .3, 18, (1, .4)) * .22)
    if name == 'ring':
        d = d or 2
        t = tt(d)
        return .35 * np.sin(2 * np.pi * np.where((t * 14).astype(int) % 2, 880, 1109) * t) * ((t % 1.5) < .8)
    if name == 'buzz':
        t = tt(d or .9)
        return .5 * np.sign(np.sin(2 * np.pi * 148 * t)) * ((t % .45) < .3) * .5
    if name == 'bell':
        return tone(1245, 1.4, 4, (1, .5, .3, .2)) * .5
    if name == 'ding':
        return np.r_[tone(1046, .12, 8), tone(1568, .9, 5)] * .45
    if name == 'coin':
        return np.r_[tone(1975, .07, 6), tone(2637, .5, 8)] * .35
    if name == 'paper':
        return hits(.6, [0, .16, .3], lambda: fade(noise(.12, 2, 14), .01, .06) * .8)
    if name == 'tick':
        d = d or 2
        return hits(max(1.01, d), np.arange(0, d, .5), lambda: tone(2100, .03, 160) * .5)
    if name == 'heart':
        d = max(1.1, d or 2)
        return hits(d, [x + y for x in np.arange(0, d, .86) for y in (0, .2)], lambda: tone(56, .2, 18, (1, .4)))
    if name == 'horn':
        return fade(tone(392, .5, 1, (1, .6, .5, .3)) + tone(494, .5, 1, (1, .5, .4)), .02, .08) * .3
    if name == 'shine':
        return hits(1.3, np.arange(8) * .06, lambda: tone(R.choice([1046, 1318, 1568, 2093]), .6, 6) * .16)
    if name == 'thunder':
        return fade(smooth(R.normal(size=int(2.6 * SR)), 260) * 18 * np.exp(-1.5 * tt(2.6)), .03, .6)
    return None


CHORDS = {'warm': ([[60, 64, 67], [57, 60, 64], [65, 69, 72], [67, 71, 74]], 84), 'happy': ([[62, 66, 69], [67, 71, 74], [64, 67, 71], [69, 73, 76]], 108),
          'sad': ([[57, 60, 64], [53, 57, 60], [60, 64, 67], [52, 55, 59]], 66), 'tense': ([[50, 53, 57], [50, 53, 58], [48, 52, 55], [49, 52, 55]], 76), 'hope': ([[55, 59, 62], [62, 66, 69], [64, 67, 71], [60, 64, 67]], 78)}


def music(mood, d):
    ch, bpm = CHORDS.get(mood, CHORDS['warm'])
    beat = 60 / bpm
    out = np.zeros(int((d + 4) * SR))

    def put(x, s):
        a = int(s * SR)
        x = x[:max(0, len(out) - a)]
        out[a:a + len(x)] += x
    bar, n = beat * 4, 0
    pat = {'happy': [0, 2, 1, 2, 0, 2, 1, 2], 'tense': [0, 0, 1, 0, 2, 0, 1, 0]}.get(mood, [0, 1, 2, 1, 2, 1, 0, 1])
    while n * bar < d:
        c = ch[n % 4]
        L = bar + 1
        t = tt(L)
        env = np.minimum(1, t / .9) * np.minimum(1, (L - t) / 1)
        put(sum(np.sin(2 * np.pi * hz(m) * t + np.sin(t * 4.2 + m) * .06) + .4 * np.sin(2 * np.pi * hz(m) * 1.003 * t) for m in c) * env * .05, n * bar)
        put(np.sin(2 * np.pi * hz(c[0] - 24) * t) * env * .1, n * bar)
        for k, q in enumerate(pat):  # soft plucks
            if R.random() < (.95 if mood == 'happy' else .78):
                put(tone(hz(c[q] + 12), 1.5, 3.4, (1, .28, .12, .05)) * R.uniform(.06, .1), n * bar + k * beat / 2 + R.uniform(0, .012))
        if n % 2 and mood != 'tense':
            put(tone(hz(c[n % 3] + 24), 1.8, 2.6, (1, .2)) * .05, n * bar + beat * R.choice([1, 2, 3]))
        n += 1
    wet = out.copy()
    for dl, g in ((.19, .3), (.31, .22), (.47, .15)):
        k = int(dl * SR)
        wet[k:] += out[:-k] * g
    return wet[:int(d * SR)]


# ---------- background sound of the places: stereo, each made of several layers
LOOP = 24  # seconds of steady texture before it repeats (without a seam)


def spectrum(n, curve):
    """gain for every frequency from [(Hz, dB), ...]"""
    f = np.fft.rfftfreq(n, 1 / SR)
    p = np.array(curve, float)
    return 10 ** (np.interp(np.log(np.maximum(f, 1)), np.log(p[:, 0]), p[:, 1]) / 20)


def unit(x):
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-9)


def shaped(curve, wide=.7):
    """seamless stereo noise with the given colour; wide = 0 is mono"""
    n = LOOP * SR
    g = spectrum(n, curve)
    mid, l, r = (np.fft.irfft(np.fft.rfft(R.normal(size=n)) * g, n) for _ in range(3))
    return unit(np.stack([mid * (1 - wide) + l * wide, mid * (1 - wide) + r * wide]))


def sway(lo, hi, parts=5):
    """slow, seamless, irregular rise and fall between lo and hi"""
    t = np.arange(LOOP * SR) / (LOOP * SR)
    x = sum(np.sin(2 * np.pi * (k * t + R.random())) / k ** .5 for k in range(1, parts + 1))
    return lo + (hi - lo) * (x - x.min()) / (x.max() - x.min())


def grains(rate, kernel):
    """thousands of tiny hits (drops, crackles) spread over left and right"""
    n, k = LOOP * SR, int(rate * LOOP)
    K, out = np.fft.rfft(kernel, n), np.zeros((2, n))
    at, g, p = R.integers(0, n, k), R.uniform(.2, 1, k) * R.choice([-1, 1], k), R.random(k)
    np.add.at(out[0], at, g * np.sqrt(1 - p))
    np.add.at(out[1], at, g * np.sqrt(p))
    return unit(np.fft.irfft(np.fft.rfft(out) * K, n))


def ping(f, d, k):
    return np.sin(2 * np.pi * f * tt(d)) * np.exp(-k * tt(d))


TEXTURES = {}


def once(name, make):
    """textures are slow to make, so each is made once per run"""
    if name not in TEXTURES:
        TEXTURES[name] = make()
    return TEXTURES[name]


def piece(x, d):
    """d seconds of mono noise from somewhere in a texture"""
    return loop(x, d)[0]


def loop(x, d):
    """d seconds of a texture, starting anywhere in it"""
    return np.take(x, np.arange(int(d * SR)) + R.integers(x.shape[1]), axis=1, mode='wrap')


def place(out, x, s, g=1, pan=.5):
    a = int(s * SR)
    x = x[:max(0, out.shape[1] - a)]
    pan = pan[:len(x)] if np.ndim(pan) else pan
    out[0, a:a + len(x)] += x * g * np.sqrt(1 - pan)
    out[1, a:a + len(x)] += x * g * np.sqrt(pan)


def echo(x, sec, wet, dark=3000):
    """a soft room or open-air tail"""
    n = x.shape[1] + int(sec * SR)
    n += -n % 4096
    tail = R.normal(size=(2, int(sec * SR))) * np.exp(-6 * tt(sec) / sec)
    y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(tail, n) * spectrum(n, [(150, -20), (400, 0), (dark, 0), (dark * 3, -24)]), n)[:, :x.shape[1]]
    return x * (1 - wet) + y / (np.std(y) + 1e-9) * np.std(x) * wet


def voices(n, f0, syllable, rate, reach):
    """people talking far away: many voices without words"""
    out = np.zeros((2, LOOP * SR))
    vowels = [(750, 1250), (500, 1850), (320, 2200), (480, 900), (350, 800), (620, 1700)]
    for _ in range(n):
        base, pan, near, s = R.uniform(*f0), R.random(), R.uniform(.35, 1), R.uniform(0, 1.5)
        while s < LOOP - 1:
            for _ in range(R.integers(3, 10)):  # one phrase
                d = R.uniform(*syllable)
                t = tt(d)
                a, b = vowels[R.integers(6)]
                k = base / 150 if base > 220 else 1  # children: smaller mouth
                k = min(k, 1.35)
                f = base * R.uniform(.88, 1.2) * (1 + R.uniform(-.14, .14) * t / d)
                ph = 2 * np.pi * np.cumsum(f) / SR
                x = 0
                for h in range(1, int(3200 / base) + 1):
                    q = h * base
                    x = x + (np.exp(-((q - a * k) / 130) ** 2) + .55 * np.exp(-((q - b * k) / 190) ** 2) + .05) * np.sin(h * ph)
                if s + d < LOOP:
                    place(out, x * np.sin(np.pi * t / d) ** .7, s, near * R.uniform(.5, 1), pan)
                s += d * R.uniform(.85, 1.2)
            s += R.exponential(rate) + .2
    return unit(echo(unit(out), .9, reach))


def bird(kind):
    """one call of one of four birds"""
    def note(a, b, d, bend=0):
        t = tt(d)
        f = a + (b - a) * t / d + bend * np.sin(np.pi * t / d)
        p = 2 * np.pi * np.cumsum(f) / SR
        return (np.sin(p) + .18 * np.sin(2 * p)) * np.sin(np.pi * t / d) ** .8
    gap = lambda d: np.zeros(int(d * SR))
    if kind == 0:  # sparrow
        return np.concatenate([np.r_[note(R.uniform(3300, 4200), R.uniform(2700, 3200), .07), gap(R.uniform(.06, .16))] for _ in range(R.integers(2, 6))])
    if kind == 1:  # cuckoo, rising
        return np.concatenate([np.r_[note(900 + 60 * i, 1150 + 70 * i, .16), note(1150 + 70 * i, 1420 + 80 * i, .24, 60), gap(.38)] for i in range(R.integers(2, 5))])
    if kind == 2:  # doel: whistled tune
        return np.concatenate([np.r_[note(f := R.uniform(2000, 3000), f * R.uniform(.8, 1.25), R.uniform(.08, .2), R.uniform(-300, 300)), gap(.04)] for _ in range(R.integers(4, 8))])
    return np.concatenate([np.r_[note(2500, 2900, .045), gap(.045)] for _ in range(R.integers(5, 11))])  # trill


def events(d, every, fn, first=.4):
    """fn() -> (sound, loudness, pan), again and again with irregular pauses"""
    out, s = np.zeros((2, int(d * SR))), R.uniform(0, first * every)
    while s < d:
        x, g, p = fn()
        if s + len(x) / SR <= d:  # never cut one off in the middle
            place(out, x, s, g, p)
        s += every * R.uniform(.45, 1.55)
    return out


def bed(name, d):
    """d seconds of one background sound, or None if there is no such sound"""
    if name in TEXTURES and name not in ('road', 'train'):
        return loop(TEXTURES[name], d)
    if name == 'rain':
        x = shaped([(100, -30), (500, -10), (1500, -3), (4000, 0), (9000, -8), (16000, -24)]) * sway(.8, 1.1) + .55 * grains(420, ping(2600, .02, 260)) + .45 * grains(140, ping(1150, .04, 130)) + .3 * grains(40, ping(620, .06, 80))
    elif name == 'rainTin':
        x = .5 * shaped([(100, -24), (400, -6), (1500, 0), (4000, -8), (12000, -26)]) * sway(.8, 1.1) + .8 * grains(260, ping(1750, .06, 75) + .6 * ping(2890, .06, 95)) + .7 * grains(120, ping(820, .09, 50) + .5 * ping(1330, .09, 60))
    elif name == 'rainIn':
        x = shaped([(80, -18), (250, -2), (700, 0), (1500, -9), (4000, -26), (12000, -50)]) * sway(.75, 1.1) + .4 * grains(26, ping(780, .06, 70)) + .25 * grains(9, ping(1250, .05, 80))
    elif name == 'wind':
        x = shaped([(60, -24), (180, -4), (350, 0), (700, -10), (2500, -34)]) * sway(.25, 1.2) + .6 * shaped([(200, -30), (600, -4), (900, 0), (1500, -9), (5000, -36)]) * sway(.05, 1.1, 7) + .16 * shaped([(1500, -26), (3500, 0), (8000, -6), (14000, -30)]) * sway(.1, 1.2, 9)
    elif name == 'water':
        x = shaped([(80, -26), (300, -4), (700, 0), (1800, -8), (6000, -24)]) * sway(.45, 1.15, 9)
        for f, r in ((520, 9), (760, 12), (1100, 8)):
            t = tt(.09)
            x = x + .3 * grains(r, np.sin(2 * np.pi * (f * t + f * 3 * t * t)) * np.exp(-34 * t) * np.minimum(1, t / .006))
    elif name == 'road':
        x = loop(once('road', lambda: shaped([(60, -16), (150, -4), (500, 0), (1200, -4), (3000, -16), (9000, -38)]) * sway(.75, 1.1)), d)

        def car():
            n, L = R.uniform(2.5, 4.5), R.random() < .5
            v = piece(once('car', lambda: shaped([(80, -10), (250, 0), (900, 0), (2200, -8), (7000, -28)], 0)), n)
            e, p = np.exp(-((tt(n) - n / 2) / (n / 6)) ** 2)[:len(v)], np.linspace(0, 1, len(v))
            return v * e, R.uniform(.8, 1.6), p if L else 1 - p

        def horn():
            f, n = R.choice([370, 415, 466]), R.uniform(.12, .4)
            y = fade(sum(np.sin(2 * np.pi * f * h * tt(n)) / h for h in (1, 2, 3, 4)) + np.sin(2 * np.pi * f * 1.26 * tt(n)), .02, .06)
            return np.r_[y, np.zeros(int(.12 * SR)), y] if R.random() < .5 else y, .35, R.random()
        return x + events(d, 5, car) + echo(events(d, 11, horn, 1), .6, .5, 1800)
    elif name == 'crowd':
        x = voices(16, (95, 230), (.09, .24), .5, .5) + .22 * shaped([(100, -16), (400, 0), (1500, -4), (5000, -22)])
    elif name == 'kids':
        x = voices(11, (270, 430), (.08, .26), .8, .55)
    elif name == 'hush':
        x = shaped([(60, -8), (150, 0), (500, -6), (1500, -16), (6000, -34)], .4)
    elif name == 'sizzle':
        x = .7 * shaped([(600, -30), (2500, -6), (6000, 0), (11000, -6), (17000, -24)]) * sway(.5, 1.1, 8) + .7 * grains(170, ping(4200, .008, 500)) + .4 * grains(14, ping(700, .05, 90))
    elif name == 'fire':
        x = .6 * shaped([(60, -10), (200, 0), (600, -8), (2500, -28)]) * sway(.6, 1.2, 9) + .45 * grains(22, ping(2300, .012, 420)) + .4 * grains(7, ping(1100, .03, 190))
    elif name == 'engine':
        t = np.arange(LOOP * SR) / SR
        hum = sum(np.sin(2 * np.pi * 42 * h * t + .5 * np.sin(2 * np.pi * t * 5 / LOOP) + h) / h ** .6 for h in range(1, 15))
        x = unit(np.stack([hum, hum])) * sway(.75, 1.1) * .8 + .7 * shaped([(80, -8), (300, 0), (900, -4), (3000, -20)]) + .22 * grains(7, ping(1500, .03, 160))
    elif name == 'crickets':
        out = np.zeros((2, int(d * SR)))
        for f, every, pan, g in ((4300, .46, .2, 1), (4750, .39, .85, .6), (3900, .71, .55, .45)):
            call = np.concatenate([np.r_[np.sin(2 * np.pi * f * tt(.022)) * np.sin(np.pi * tt(.022) / .022), np.zeros(int(.012 * SR))] for _ in range(4)])
            s = R.uniform(0, 1)
            while s < d:
                place(out, call, s, g * R.uniform(.8, 1), pan)
                s += every * R.uniform(.97, 1.03) + (R.uniform(.8, 2.5) if R.random() < .05 else 0)
        return echo(out, .4, .25, 6000)
    elif name == 'birds':
        kinds = R.permutation(4)[:3]
        return echo(events(d, 1.5, lambda: (bird(R.choice(kinds, p=[.5, .3, .2])), R.uniform(.25, 1), R.uniform(.05, .95))), .8, .3, 5000)
    elif name == 'monitor':
        out = np.zeros((2, int(d * SR)))
        for s in np.arange(R.uniform(0, .5), d, 1.15):
            place(out, fade(np.sin(2 * np.pi * 960 * tt(.11)), .008, .03), s, 1, .7)
        return echo(out, .7, .4)
    elif name == 'typing':
        def burst():
            n = R.integers(4, 16)
            k = np.zeros(int(n * .2 * SR) + SR)
            at = 0
            for _ in range(n):
                c = R.normal(size=int(.018 * SR)) * np.exp(-230 * tt(.018)) + .7 * ping(R.uniform(1300, 2100), .018, 210)
                k[at:at + len(c)] += c * R.uniform(.5, 1)
                at += int(R.uniform(.07, .19) * SR)
            return k, R.uniform(.5, 1), R.choice([.2, .75])
        return echo(events(d, 2.4, burst), .35, .3)
    elif name == 'train':
        x = loop(once('train', lambda: shaped([(60, -8), (200, 0), (700, -4), (2000, -14), (7000, -34)]) * sway(.6, 1.1)), d)
        clack = np.r_[ping(420, .14, 34) + .6 * ping(910, .14, 50), ping(390, .2, 34) + .6 * ping(860, .2, 50)]
        return x + echo(events(d, 1.3, lambda: (clack, R.uniform(1, 1.8), .5)), .8, .4, 2000)
    elif name == 'thunderFar':
        def roll():
            n = R.uniform(3, 5)
            y = piece(once('roll', lambda: shaped([(40, -14), (90, -2), (220, 0), (500, -5), (1500, -24), (6000, -60)], 0)), n)
            t = tt(n)[:len(y)]
            return fade(y * np.exp(-1.1 * t) * (1 + .7 * np.sin(2 * np.pi * R.uniform(1.4, 2.6) * t)), .25, .8), R.uniform(.6, 1), R.uniform(.25, .75)
        return events(d, 17, roll, .8) if d > 6 else np.zeros((2, int(d * SR)))
    else:
        return None
    return loop(once(name, lambda: x), d)


# loudness of each sound while it is heard, in dB against the voice
LEVEL = {'rain': -17, 'rainTin': -17, 'rainIn': -18, 'wind': -20, 'water': -17, 'road': -17, 'crowd': -17, 'kids': -18, 'hush': -30, 'sizzle': -21, 'fire': -19, 'engine': -18,
         'crickets': -23, 'birds': -19, 'monitor': -23, 'typing': -24, 'train': -18, 'thunderFar': -14}
VOICE = .14  # loudness of the voice in the mix


def level(x, db):
    """set the loudness of the parts where something is heard"""
    n = SR // 20
    k = x.shape[1] // n
    if not k:
        return x
    p = np.mean(x[:, :k * n].reshape(2, k, n) ** 2, axis=(0, 2))
    p = p[p > p.max() * .05] if p.max() > 0 else p
    x = x / (np.sqrt(p.mean()) + 1e-9)
    return np.tanh(x / 4) * 4 * VOICE * 10 ** (db / 20)  # rounds off single hard clicks


AUDIO = ('.mp3', '.wav', '.m4a', '.ogg', '.flac', '.aac', '.opus')


def recordings(folder):
    """the user's own sounds: sounds/bazaar.mp3 for a place, sounds/rain.mp3 for one sound"""
    folder = pathlib.Path(folder)
    return {f.stem: f for f in sorted(folder.iterdir()) if f.suffix.lower() in AUDIO} if folder.is_dir() else {}


def recorded(path, d, cache={}):
    """d seconds of a recording; a short one is repeated with a soft join"""
    if path not in cache:
        x = decode(path, 2)
        k = min(SR, x.shape[1] // 4)
        if k < 100:
            raise SystemExit(f'{path} is empty or too short')
        w = np.sin(np.linspace(0, np.pi / 2, k))
        x[:, :k] = x[:, :k] * w + x[:, -k:] * w[::-1]
        cache[path] = x[:, :-k]
    x = cache[path]
    return np.take(x, np.arange(int(d * SR)), axis=1, mode='wrap')


def ambience(cues, N, folder):
    """every background sound of the story; places melt into each other"""
    out, files, used, unknown, played = np.zeros((2, N)), recordings(folder), set(), set(), set()
    X = .6  # seconds a sound reaches into its neighbours
    for q in cues:
        a, b = max(0, q['t'] - X), min(N / SR, q['t'] + q['d'] + X)
        d, name, own = b - a, q['n'], q.get('set') and q['set'] + ('-night' if q.get('night') else '')
        if d <= 0:
            continue
        if own in files:  # one recording stands for all the sounds of the place
            if (own, q['t']) in played:
                continue
            played.add((own, q['t']))
            x, db, g = recorded(files[own], d), -17, 1
            used.add(own)
        elif name in files:
            x, db, g = recorded(files[name], d), LEVEL.get(name, -18), q.get('g', 1)
            used.add(name)
        else:
            x, db, g = bed(name, d), LEVEL.get(name), q.get('g', 1)
            if x is None:
                unknown.add(name)
                continue
        x = level(x, db) * g
        i = min(int(2 * X * SR), x.shape[1] // 2)
        w = np.sin(np.linspace(0, np.pi / 2, i))
        x[:, :i] *= w
        x[:, x.shape[1] - i:] *= w[::-1]
        s = int(a * SR)
        x = x[:, :N - s]
        out[:, s:s + x.shape[1]] += x
    if used:
        print('your own recordings used:', ', '.join(sorted(files[k].name for k in used)))
    if set(files) - used:
        print('recordings not used in this story:', ', '.join(sorted(files[k].name for k in set(files) - used)))
    return out, unknown


def decode(path, ch=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x if ch == 1 else x.reshape(-1, ch).T.copy()


def build(voice, cues, out, music_gain=1.0, own_music=None):
    d = cues['dur']
    N = int(d * SR)
    v = decode(voice)[:N]
    v = np.pad(v, (0, N - len(v)))
    act = np.abs(v) > .02
    ref = np.sqrt(np.mean(v[act] ** 2)) if act.any() else .1
    v *= VOICE / max(ref, 1e-4)
    m = np.zeros(N)
    if own_music:
        x = decode(own_music)
        x = np.tile(x, N // max(1, len(x)) + 1)[:N]
        m = x / (np.std(x) + 1e-9) * .042
    else:
        parts = cues['music']
        for i, p in enumerate(parts):
            a, b = p['t'], parts[i + 1]['t'] if i + 1 < len(parts) else d
            if p['mood'] in (None, 'none', 'off') or b - a < .5:
                continue
            x = fade(music(p['mood'], min(b + 1.2, d) - a), .8, 1.2)
            s = int(a * SR)
            x = x[:N - s]
            m[s:s + len(x)] += x / (np.std(x) + 1e-9) * .042
    n = int(.12 * SR)  # duck the music while the voice speaks
    k = np.sqrt(np.convolve(v[::100] ** 2, np.ones(n // 100) / (n // 100), 'same'))
    k = np.clip(k / .09, 0, 1)
    k = np.convolve(k, np.ones(176) / 176, 'same')
    k = np.interp(np.arange(N), np.arange(len(k)) * 100, k)
    s = np.zeros(N)
    is_bed = lambda q: q.get('bed') or q['n'] in LEVEL  # also a background sound asked for in sfx
    beds, unknown = ambience([{**q, 'd': q.get('d') or 4} for q in cues['cues'] if is_bed(q)], N, pathlib.Path(out).parent / 'sounds')
    for q in cues['cues']:
        if is_bed(q):
            continue
        x = fx(q['n'], q.get('d'), q.get('run'))
        if x is None:
            unknown.add(q['n'])
            continue
        a = int(q['t'] * SR)
        x = x[:max(0, N - a)]
        s[a:a + len(x)] += x * .2 * q.get('g', 1)
    if unknown:
        print('unknown sounds skipped:', ', '.join(sorted(unknown)))
    beds *= cues.get('ambGain', 1)
    # music gives way (up to 4 dB) where a place is heard; both step back while the voice speaks
    w = SR // 100
    p = np.sqrt(np.convolve(np.mean(beds[:, ::w] ** 2, axis=0), np.ones(100) / 100, 'same'))[:len(range(0, N, w))]
    m *= 1 - .37 * np.interp(np.arange(N), np.arange(len(p)) * w, np.clip(p / (VOICE * .09), 0, 1))
    mix = v + m * (1 - .58 * k) * music_gain + s + beds * (1 - .3 * k)
    mix = np.tanh(mix * 1.1) / 1.1
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'loudnorm=I=-14:TP=-1.2:LRA=11', '-ar', '48000', '-ac', '2', str(out)], stdin=subprocess.PIPE)
    p.communicate(mix.T.astype(np.float32).tobytes())
    if p.returncode:
        raise SystemExit('the mix failed')
