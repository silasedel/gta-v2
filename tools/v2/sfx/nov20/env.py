"""Print an RMS envelope (dBFS) for a time range. Usage: env.py FILE START END STEP"""
import subprocess
import sys

import numpy as np

SR = 48000


def main():
    path, a, b, step = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4])
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
        capture_output=True,
        check=True,
    ).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)[int(a * SR):int(b * SR)]
    w = int(step * SR)
    n = len(x) // w
    e = 20 * np.log10(np.sqrt(np.mean(x[: n * w].reshape(n, w) ** 2, axis=1)) + 1e-9)
    line = []
    for i, v in enumerate(e):
        line.append(f'{a + i * step:.2f}:{v:.0f}')
    print(' '.join(line))


if __name__ == '__main__':
    main()
