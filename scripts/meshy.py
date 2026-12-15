#!/usr/bin/env python3
"""Generate a model with Meshy (text to 3D), then shrink it for the web.

Usage:
  MESHY_API_KEY=... python3 scripts/meshy.py lamb \
      --prompt "..." --texture "..." --polycount 8000

Needs a Meshy API key, either in MESHY_API_KEY or as a network secret the
proxy adds to requests for api.meshy.ai. Writes the raw download to
scripts/.meshy/<name>-raw.glb and the web version to public/models/<name>.glb
(meshopt geometry, WebP textures at most --texture-size px).
Each run spends Meshy credits (one preview + one refine).
"""
import argparse, json, os, subprocess, sys, time, urllib.request

API = 'https://api.meshy.ai/openapi/v2/text-to-3d'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def call(method, url, body=None):
    headers = {'Content-Type': 'application/json'}
    key = os.environ.get('MESHY_API_KEY')
    if key:
        headers['Authorization'] = f'Bearer {key}'
    req = urllib.request.Request(url, method=method, headers=headers,
                                 data=json.dumps(body).encode() if body else None)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def wait(task_id, label):
    while True:
        t = call('GET', f'{API}/{task_id}')
        print(f'  {label}: {t["status"]} {t.get("progress", 0)}%', flush=True)
        if t['status'] == 'SUCCEEDED':
            return t
        if t['status'] in ('FAILED', 'CANCELED'):
            sys.exit(f'{label} failed: {t.get("task_error")}')
        time.sleep(10)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('name')
    ap.add_argument('--prompt', required=True)
    ap.add_argument('--texture', default=None, help='texture prompt for the refine step')
    ap.add_argument('--polycount', type=int, default=8000)
    ap.add_argument('--texture-size', type=int, default=1024)
    ap.add_argument('--preview-only', action='store_true')
    ap.add_argument('--preview-id', help='re-texture an earlier preview instead of making a new shape')
    a = ap.parse_args()

    work = os.path.join(ROOT, 'scripts', '.meshy')
    os.makedirs(work, exist_ok=True)
    preview = a.preview_id or call('POST', API, {
        'mode': 'preview', 'prompt': a.prompt, 'ai_model': 'latest',
        'should_remesh': True, 'topology': 'triangle', 'target_polycount': a.polycount,
    })['result']
    p = wait(preview, 'preview')
    task = p
    if not a.preview_only:
        body = {'mode': 'refine', 'preview_task_id': preview, 'enable_pbr': True}
        if a.texture:
            body['texture_prompt'] = a.texture
        task = wait(call('POST', API, body)['result'], 'refine')
    raw = os.path.join(work, f'{a.name}-raw.glb')
    urllib.request.urlretrieve(task['model_urls']['glb'], raw)
    if task.get('thumbnail_url'):
        urllib.request.urlretrieve(task['thumbnail_url'], os.path.join(work, f'{a.name}-thumb.png'))
    json.dump(task, open(os.path.join(work, f'{a.name}-task.json'), 'w'), indent=1)
    print(f'credits used: {p.get("consumed_credits", 0) + (task.get("consumed_credits", 0) if task is not p else 0)}')
    out = os.path.join(ROOT, 'public', 'models', f'{a.name}.glb')
    subprocess.run(['npx', '--yes', '@gltf-transform/cli@4', 'optimize', raw, out,
                    '--compress', 'meshopt', '--texture-compress', 'webp',
                    '--texture-size', str(a.texture_size), '--simplify', 'false'], check=True)
    print('wrote', out, os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    main()
