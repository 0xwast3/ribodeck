# ribodeck soundtrack: 96 BPM, one bar = 2.5 s, so every bar is one camera station of the 25 s loop.
# loop: rest, burst at 0.5 s, parts snap home, paint sweep, six stations, a wide run, back to rest.
#
#   python3 sound/synth.py          # writes sound/ribodeck.wav, and sound/ribodeck.mp3 if ffmpeg is there
#   python3 sound/synth.py 8        # the same with 8 dB of drive into the limiter (default 7)
#
# Every sound is made here from sines, saws and noise. Needs numpy and scipy.
import os, sys, wave, shutil, subprocess
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
from scipy.ndimage import minimum_filter1d, uniform_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))

SR = 44100
BPM = 96
BEAT = 60 / BPM          # 0.625 s
BAR = 4 * BEAT           # 2.5 s
STEP = BEAT / 4          # one 16th
LOOP = 25.0
N_LOOPS = 4              # render A B A B, keep the second half, so tails wrap round the seam
DUR = LOOP * N_LOOPS
N = int(DUR * SR)
rng = np.random.default_rng(42)

def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)
def sec(t): return int(round(t * SR))

# ---------- buses (stereo) ----------
def bus(): return np.zeros((2, N))
DRY, VERB, DELAY, SUB, DUCK = bus(), bus(), bus(), np.zeros(N), bus()

def place(buf, sig, t, pan=0.0, gain=1.0):
    """add a mono signal at time t with equal power pan into a stereo bus"""
    i = sec(t)
    if i >= N or i + len(sig) <= 0: return
    a, b = max(0, i), min(N, i + len(sig))
    s = sig[a - i:b - i] * gain
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[0, a:b] += s * l * 1.4142
    buf[1, a:b] += s * r * 1.4142

def place_mono(buf, sig, t, gain=1.0):
    i = sec(t)
    a, b = max(0, i), min(N, i + len(sig))
    if a < b: buf[a:b] += sig[a - i:b - i] * gain

def tt(d): return np.arange(int(d * SR)) / SR

def sos(kind, f, order=2, fs=SR):
    return butter(order, f, btype=kind, fs=fs, output='sos')

def filt(x, kind, f, order=2): return sosfilt(sos(kind, f, order), x)

def sweep_filter(x, kind, f_of_t, block=128, order=2):
    """time varying butterworth, coefficients changed per block, state carried over"""
    y = np.zeros_like(x)
    zi = None
    for a in range(0, len(x), block):
        f = float(np.clip(f_of_t(a / SR), 20, SR * 0.45))
        s = sos(kind, f if kind in ('lowpass', 'highpass') else [f * 0.8, f * 1.25], order)
        if zi is None: zi = np.zeros((s.shape[0], 2))
        y[a:a + block], zi = sosfilt(s, x[a:a + block], zi=zi)
    return y

def polyblep_saw(freq, dur, phase0=0.0):
    n = int(dur * SR)
    f = np.full(n, freq) if np.isscalar(freq) else freq[:n]
    dt = f / SR
    ph = (phase0 + np.cumsum(dt)) % 1.0
    y = 2 * ph - 1
    m1 = ph < dt
    x = ph[m1] / dt[m1]; y[m1] -= x + x - x * x - 1
    m2 = ph > 1 - dt
    x = (ph[m2] - 1) / dt[m2]; y[m2] -= x * x + x + x + 1
    return y

def sat(x, d): return np.tanh(d * x) / np.tanh(d)

# ---------- harmony: A minor, i VI VII V. roots in octave 1 sit between 41 and 55 Hz ----------
CH = {
    'Am': (33, [57, 60, 64, 69]),
    'F':  (29, [53, 57, 60, 64]),
    'G':  (31, [55, 59, 62, 67]),
    'E':  (28, [52, 56, 59, 64]),
}
BARS = ['Am', 'Am', 'Am', 'F', 'F', 'G', 'E', 'Am', 'F', 'E']   # 10 bars per loop

# ---------- drums ----------
def kick(vel=1.0):
    d = tt(0.55)
    f = 46 + 120 * np.exp(-d / 0.035) + 30 * np.exp(-d / 0.006)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-d / 0.20)
    click = filt(rng.standard_normal(len(d)), 'bandpass', [1800, 7000]) * np.exp(-d / 0.0035) * 0.8
    return sat(body * 1.1 + click, 1.6) * vel

def snare(vel=1.0):
    d = tt(0.6)
    body = np.sin(2 * np.pi * 185 * d + 2.5 * np.exp(-d / 0.01)) * np.exp(-d / 0.09) * 0.7
    nz = filt(rng.standard_normal(len(d)), 'bandpass', [1200, 7500]) * np.exp(-d / 0.16)
    clap = np.zeros(len(d))
    for k, o in enumerate([0, 0.011, 0.023]):
        i = sec(o); seg = filt(rng.standard_normal(len(d) - i), 'bandpass', [900, 3500]) * np.exp(-d[:len(d) - i] / (0.012 if k < 2 else 0.07))
        clap[i:] += seg * 0.7
    return (body + nz * 0.8 + clap * 0.6) * vel

def hat(vel=1.0, open_=False):
    d = tt(0.35 if open_ else 0.08)
    x = filt(rng.standard_normal(len(d)), 'highpass', 7200, 4)
    return x * np.exp(-d / (0.11 if open_ else 0.022)) * vel

# ---------- 808: pitched sub hit, held until the next note, a little drive for small speakers ----------
def bass808(root, dur, slide_from=None):
    d = tt(dur + 0.03)
    f0 = mtof(root)
    f = f0 * (1 + 0.85 * np.exp(-d / 0.018))
    if slide_from is not None:
        f = f * (1 + (mtof(slide_from) / f0 - 1) * np.exp(-d / 0.05))
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.minimum(1, d / 0.003) * np.exp(-d / 1.6)
    env *= np.clip((dur + 0.03 - d) / 0.03, 0, 1)          # short release into the next note
    s = np.sin(ph) * env
    grit = filt(sat(s * 1.0, 3.6), 'lowpass', 1500)          # harmonics you can hear on a phone
    return s * 0.8 + grit * 0.55

# ---------- reese: two detuned saws and a sub saw, filter breathing, driven ----------
def reese(root, dur, lfo_rate=0.8, bright=1.0):
    f0 = mtof(root + 12)
    x = (polyblep_saw(f0 * 2 ** (0.14 / 12), dur, 0.1) + polyblep_saw(f0 * 2 ** (-0.14 / 12), dur, 0.6)
         + 0.6 * polyblep_saw(f0 / 2, dur, 0.3))
    x = sweep_filter(x, 'lowpass', lambda s: (260 + 700 * bright * (0.5 - 0.5 * np.cos(2 * np.pi * lfo_rate * s))), order=4)
    d = tt(dur)
    env = np.minimum(1, d / 0.02) * np.clip((dur - d) / 0.06, 0, 1)
    return sat(x * 0.6, 2.0) * env

# ---------- pad: saw stack, dark, slow filter ----------
def pad(notes, dur, cutoff=900):
    out = np.zeros(int(dur * SR))
    for m in notes:
        for det in (-0.09, 0.0, 0.11):
            out += polyblep_saw(mtof(m) * 2 ** (det / 12), dur, rng.random())
    out = sweep_filter(out, 'lowpass', lambda s: cutoff * (0.75 + 0.25 * np.sin(2 * np.pi * s / dur)), order=2)
    d = tt(dur)
    env = np.minimum(1, d / 0.35) * np.clip((dur - d) / 0.4, 0, 1)
    return out * env / (len(notes) * 3)

# ---------- FM pluck and bell ----------
def fm(freq, dur, ratio=2.0, index=3.0, decay=0.22, idx_decay=0.08):
    d = tt(dur)
    mod = np.sin(2 * np.pi * freq * ratio * d) * index * np.exp(-d / idx_decay)
    return np.sin(2 * np.pi * freq * d + mod) * np.exp(-d / decay) * np.minimum(1, d / 0.002)

# ---------- effects ----------
def impact():
    d = tt(2.4)
    f = 30 + 70 * np.exp(-d / 0.18)
    boom = sat(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-d / 0.9), 2.0)
    crash = filt(rng.standard_normal(len(d)), 'lowpass', 9000) * np.exp(-d / 0.55)
    metal = sum(np.sin(2 * np.pi * p * d + rng.random() * 6) * np.exp(-d / (0.9 - k * 0.12)) for k, p in enumerate([417, 1131, 1873, 2629, 3517]))
    return boom, crash * 0.55 + metal * 0.05

def clack(pitch=1.0):
    d = tt(0.32)
    tr = rng.standard_normal(len(d)) * np.exp(-d / 0.002)
    ring = sweep_filter(tr, 'bandpass', lambda s: 3200 * pitch, block=len(d)) * 3
    ring *= np.exp(-d / 0.045)
    thump = np.sin(2 * np.pi * 150 * pitch * d) * np.exp(-d / 0.035) * 0.5
    ping = (np.sin(2 * np.pi * 1480 * pitch * d) + 0.6 * np.sin(2 * np.pi * 1480 * 2.76 * pitch * d)) * np.exp(-d / 0.12) * 0.12
    return ring + thump + ping

def whoosh(dur, f0, f1, curve=2.0):
    x = rng.standard_normal(int(dur * SR))
    y = sweep_filter(x, 'bandpass', lambda s: f0 * (f1 / f0) ** ((s / dur) ** curve), block=256)
    d = tt(dur)
    return y * np.sin(np.pi * np.clip(d / dur, 0, 1)) ** 1.5

def riser(dur):
    x = rng.standard_normal(int(dur * SR))
    y = sweep_filter(x, 'bandpass', lambda s: 300 * (9000 / 300) ** ((s / dur) ** 1.6), block=256)
    d = tt(dur)
    tone = polyblep_saw(110 * 2 ** (np.linspace(0, 2, len(d))), dur) * 0.15
    tone = filt(tone, 'lowpass', 2500)
    return (y + tone) * (d / dur) ** 2.2

def motor(dur):
    d = tt(dur)
    f = 85 + 120 * (d / dur) ** 1.4 + 4 * np.sin(2 * np.pi * 13 * d)
    x = polyblep_saw(f, dur)
    x = filt(x, 'bandpass', [180, 1400])
    return x * np.sin(np.pi * d / dur) ** 0.7 * (0.8 + 0.2 * np.sin(2 * np.pi * 21 * d))

# ---------- the score ----------
kicks = []
def build_loop(L, variant):
    global rng
    rng = np.random.default_rng(100 + variant)      # the same pass sounds the same every time, so the seam is exact
    T = L * LOOP
    # bar 0: rest, the burst at 0.5 s, the parts snap home, the paint sweep into the drop at 2.5 s
    boom, crash = impact()
    place_mono(SUB, boom, T + 0.5, 0.9)
    place(DRY, crash, T + 0.5, 0, 0.75); place(VERB, crash, T + 0.5, 0, 0.7)
    w = whoosh(0.45, 4000, 300, 1.0); place(DRY, w, T + 0.5, -0.3, 0.25); place(DRY, w, T + 0.52, 0.3, 0.25)
    for i in range(16):
        t = T + 0.9 + 1.2 * (i / 15) ** 0.85 + rng.uniform(-0.02, 0.02)
        c = clack(0.8 + 0.5 * i / 15)
        pan = rng.uniform(-0.65, 0.65)
        place(DRY, c, t, pan, 0.5); place(VERB, c, t, pan, 0.16)
    m = motor(1.3); place(DRY, m, T + 0.85, 0.0, 0.10)
    p = whoosh(0.75, 350, 7000, 1.8); place(DRY, p, T + 1.78, 0.0, 0.32); place(VERB, p, T + 1.78, 0, 0.2)
    p0 = pad(CH['Am'][1], 2.6, 600); place(DRY, p0, T + 0.45, 0, 0.32); place(VERB, p0, T + 0.45, 0, 0.12)

    for b in range(1, 10):
        t0 = T + b * BAR
        name = BARS[b]
        root, notes = CH[name]
        run = b in (7, 8)
        ret = b == 9
        # pad under everything
        pd = pad([n - 12 for n in notes[:3]] + [notes[3]], BAR + 0.25, 1400 if run else 950)
        place(DUCK, pd, t0, 0, 0.7); place(VERB, pd, t0, 0, 0.18)
        if ret:
            # back to rest: drums out, the sub holds the dominant, the riser lands on the next burst
            place_mono(SUB, bass808(root, BAR - 0.1), t0, 0.75)
            dl = whoosh(1.2, 5000, 200, 0.7); place(DRY, dl, t0, 0, 0.18); place(VERB, dl, t0, 0, 0.18)
            r = riser(3.0); place(DRY, r, t0, 0, 0.30); place(VERB, r, t0, 0, 0.18)       # peaks on the next burst, 0.5 s into the loop
            continue
        # drums: half time on the stations, double time on the run
        kpat = [0, 7, 10] if not run else [0, 3, 7, 10, 14]
        spat = [8] if not run else [4, 12]
        for s in kpat:
            kicks.append(t0 + s * STEP)
            place(DRY, kick(1.0 if s == 0 else 0.85), t0 + s * STEP, 0, 0.9)
        for s in spat:
            sn = snare(1.0); place(DRY, sn, t0 + s * STEP, 0, 0.75); place(VERB, sn, t0 + s * STEP, 0, 0.3)
        if not run and b % 2 == 0:
            place(DRY, snare(0.35), t0 + 14 * STEP, 0.1, 0.45)
        for s in range(16):
            if b == 1 and variant == 0 and s % 2: continue
            v = [0.55, 0.25, 0.4, 0.3][s % 4] * rng.uniform(0.85, 1.1)
            place(DRY, hat(v), t0 + s * STEP + rng.uniform(-0.003, 0.003), 0.25 * np.sin(s), 0.55)
            if run and s % 4 == 3:
                place(DRY, hat(0.25), t0 + (s + 0.5) * STEP, -0.3, 0.5)
        if b in (3, 5) or run:
            place(DRY, hat(0.35, True), t0 + 6 * STEP, 0.35, 0.4)
        # 808 on the kicks, a slide into the last hit of every other bar
        hits = kpat if not run else [0, 7, 10]
        for k, s in enumerate(hits):
            nxt = hits[k + 1] if k + 1 < len(hits) else 16
            dur = (nxt - s) * STEP
            note = root if not (s == 10 and b % 2 == 0) else root + 12
            slide = root if note != root else None
            place_mono(SUB, bass808(note, dur, slide), t0 + s * STEP, 0.8)
        # reese growl on the run, and late in the second pass
        if run or (variant == 1 and b in (5, 6)):
            rz = reese(root, BAR, 0.8 if run else 0.4, 1.0 if run else 0.6)
            place(DUCK, rz, t0, -0.15, 0.26); place(DUCK, rz, t0 + 0.012, 0.15, 0.26)
        # research arp: chord tones, eighths at first, sixteenths later, brighter on the run
        arp = notes + [notes[1] + 12, notes[2] + 12]
        order = [0, 2, 1, 3, 5, 3, 4, 2]
        sub_div = 2 if (b <= 2 and variant == 0) else 1
        for s in range(0, 16, sub_div):
            m = arp[order[(s // sub_div) % len(order)]] + (12 if run and s % 4 == 2 else 0)
            pl = fm(mtof(m), 0.4, 2.0, 2.6 if run else 1.8, 0.16 if not run else 0.12)
            pan = 0.45 * np.sin(s * 0.9 + b)
            g = 0.17 * (1.15 if s % 4 == 0 else 0.85)
            place(DUCK, pl, t0 + s * STEP, pan, g); place(DELAY, pl, t0 + s * STEP, pan, g * 0.7)
        # second pass: a slow bell line over the middle stations
        if variant == 1 and b in (3, 4, 5, 6):
            mel = {3: [72, 71], 4: [69, 72], 5: [74, 71], 6: [68, 71]}[b]
            for k, mn in enumerate(mel):
                bl = fm(mtof(mn), 1.6, 3.5, 2.2, 0.9, 0.25)
                place(DRY, bl, t0 + k * 2 * BEAT, -0.2 + 0.4 * k, 0.07); place(VERB, bl, t0 + k * 2 * BEAT, 0, 0.08)
        # telemetry blips while the camera reads each part
        if not run:
            for s in range(16):
                if rng.random() < 0.10:
                    f = mtof(rng.choice([81, 84, 88, 93, 96]))
                    d = tt(0.06)
                    bp = np.sin(2 * np.pi * f * d) * np.exp(-d / 0.012)
                    place(DRY, bp, t0 + s * STEP, rng.uniform(-0.8, 0.8), 0.08)
        # the camera moves to the next station
        if 1 <= b <= 6 or b == 7:
            wv = whoosh(0.5, 600, 3000, 1.0)
            place(DRY, wv, t0 + BAR - 0.45, -0.5, 0.06); place(DRY, wv, t0 + BAR - 0.40, 0.5, 0.06)
    # the scan line crosses the 3D view every 5 s, left to right: a soft hiss that pans with it
    for k in range(5):
        ts = T + 1.1 + 5 * k
        d = tt(3.4)
        x = sweep_filter(rng.standard_normal(len(d)), 'bandpass', lambda s: 2500 + 1500 * s / 3.4, block=512)
        env = np.sin(np.pi * np.clip(d / 3.4, 0, 1)) ** 2 * 0.05
        u = np.clip(-0.06 + 1.4 * d / 3.4, 0, 1)
        i = sec(ts); j = min(N, i + len(d))
        if i < N:
            seg = (x * env)[:j - i]
            DRY[0, i:j] += seg * np.cos(u[:j - i] * np.pi / 2) * 1.4
            DRY[1, i:j] += seg * np.sin(u[:j - i] * np.pi / 2) * 1.4

for L in range(N_LOOPS):
    build_loop(L, L % 2)

# ---------- sidechain: everything melodic breathes with the kick ----------
t = np.arange(N) / SR
gain = np.ones(N)
for k in kicks:
    i = sec(k); j = min(N, i + sec(0.5))
    d = t[i:j] - k
    g = 1 - 0.65 * np.exp(-d / 0.13) * np.minimum(1, d / 0.004 + 0.3)
    gain[i:j] = np.minimum(gain[i:j], g)

# ---------- space ----------
def ir(rt60, seed, pre=0.02):
    r = np.random.default_rng(seed)
    d = tt(rt60 * 1.2)
    n = r.standard_normal(len(d)) * np.exp(-d * 6.9 / rt60)
    n = filt(n, 'lowpass', 6500)
    n = filt(n, 'highpass', 180)
    out = np.zeros(sec(pre) + len(n)); out[sec(pre):] = n
    return out / np.sqrt(np.sum(out ** 2))

verb = np.stack([fftconvolve(VERB[0], ir(2.4, 1))[:N], fftconvolve(VERB[1], ir(2.4, 2))[:N]])
# ping pong dotted eighth for the arp
dly = np.zeros((2, N))
dt_ = sec(BEAT * 0.75)
src = filt(DELAY[0] + DELAY[1], 'lowpass', 4500) * 0.5
fb = 0.38
buf = src.copy()
for k in range(1, 7):
    sh = np.zeros(N); sh[dt_ * k:] = src[:N - dt_ * k] * fb ** (k - 1)
    dly[(k - 1) % 2] += sh
dly = filt(dly, 'highpass', 300)

sub = filt(SUB, 'highpass', 28, 2)
mix = DRY + DUCK * gain + verb * 0.55 + dly * 0.35 * gain
mix += np.stack([sub, sub]) * 0.62

# ---------- master: low cut, glue, soft clip, limiter ----------
mix = sosfilt(sos('highpass', 24, 2), mix, axis=1)
def env_follow(x, att, rel):
    # one pole on a decimated control signal, then upsampled
    dec = 32
    a = np.max(np.abs(x[:, :len(x[0]) // dec * dec]).reshape(2, -1, dec), axis=2).max(axis=0)
    ga, gr = np.exp(-1 / (att * SR / dec)), np.exp(-1 / (rel * SR / dec))
    e = np.zeros_like(a); s = 0.0
    for i, v in enumerate(a):
        s = ga * s + (1 - ga) * v if v > s else gr * s + (1 - gr) * v
        e[i] = s
    e = np.repeat(e, dec)
    return np.pad(e, (0, len(x[0]) - len(e)), mode='edge')

def compress(x, thr, ratio, att, rel):
    e = env_follow(x, att, rel)
    lvl = 20 * np.log10(e + 1e-9)
    over = np.maximum(0, lvl - thr)
    g = 10 ** (-(over * (1 - 1 / ratio)) / 20)
    return x * g

pk = np.max(np.abs(mix)); mix /= pk
mix = compress(mix, -10, 2.2, 0.012, 0.18)
DRIVE = float(sys.argv[1]) if len(sys.argv) > 1 else 7.0
mix *= 10 ** (DRIVE / 20)
ax = np.abs(mix)                                                      # soft knee clip above 0.7
mix = np.sign(mix) * np.where(ax < 0.7, ax, 0.7 + 0.3 * np.tanh((ax - 0.7) / 0.3))
# lookahead limiter, peaks read at 4x so the true peak stays under the ceiling
ceil = 10 ** (-1.2 / 20)
look = sec(0.005)
pk = np.zeros(N)
CH_ = SR * 5
for a0 in range(0, N, CH_):
    lo, hi = max(0, a0 - 64), min(N, a0 + CH_ + 64)
    up = np.abs(resample_poly(mix[:, lo:hi], 4, 1, axis=1)).max(axis=0)
    up = up[:(hi - lo) * 4].reshape(-1, 4).max(axis=1)
    pk[a0:min(N, a0 + CH_)] = up[a0 - lo:a0 - lo + min(CH_, N - a0)]
need = np.minimum(1, ceil / np.maximum(pk, 1e-9))
g = minimum_filter1d(need, 2 * look + 1)
rel = np.exp(-1 / (0.08 * SR))
gs = np.empty(N); v = 1.0
for i in range(N):                       # release: the gain comes back slowly
    v = g[i] if g[i] < v else 1 - (1 - v) * rel
    gs[i] = v
gs = uniform_filter1d(gs, look)
mix = mix * np.minimum(gs, need)

# keep the second half: loops 3 and 4, with the tails of loop 2 already sounding at the start
a, b = sec(2 * LOOP), sec(4 * LOOP)
out = mix[:, a:b]
pcm = (np.clip(out.T, -1, 1) * 32767).astype(np.int16)
wav = os.path.join(HERE, 'ribodeck.wav')
with wave.open(wav, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('wrote', wav, f'{out.shape[1] / SR:.1f} s')
if shutil.which('ffmpeg'):
    mp3 = os.path.join(HERE, 'ribodeck.mp3')
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '320k', '-metadata', 'title=ribodeck', mp3], check=True)
    print('wrote', mp3)
