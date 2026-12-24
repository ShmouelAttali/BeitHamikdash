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
import argparse, json, os, shutil, subprocess, sys, time, urllib.request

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


RIG = 'https://api.meshy.ai/openapi/v1/rigging'


def optimize(raw, out, texture_size):
    subprocess.run([shutil.which('npx') or 'npx', '--yes', '@gltf-transform/cli@4', 'optimize', raw, out,
                    '--compress', 'meshopt', '--texture-compress', 'webp',
                    '--texture-size', str(texture_size), '--simplify', 'false'], check=True)
    print('wrote', out, os.path.getsize(out) // 1024, 'KB')


def rig(name, task_id, kind, height_m, work, texture_size):
    """Rig a finished model with Meshy (biped or quadruped) and fetch its walking clip."""
    body = {'input_task_id': task_id, 'animation_type': kind}
    if height_m:
        body['height_meters'] = height_m
    rid = call('POST', RIG, body)['result']
    while True:
        t = call('GET', f'{RIG}/{rid}')
        print(f'  rig: {t["status"]} {t.get("progress", 0)}%', flush=True)
        if t['status'] == 'SUCCEEDED':
            break
        if t['status'] in ('FAILED', 'CANCELED'):
            sys.exit(f'rig failed: {t.get("task_error")}')
        time.sleep(10)
    json.dump(t, open(os.path.join(work, f'{name}-rig.json'), 'w'), indent=1)
    r = t['result']
    # the walking file holds the rigged model and its 'Walking' clip together: ship that one
    walk = (r.get('basic_animations') or {}).get('walking_glb_url')
    raw = os.path.join(work, f'{name}-rigged-raw.glb')
    urllib.request.urlretrieve(walk or r['rigged_character_glb_url'], raw)
    optimize(raw, os.path.join(ROOT, 'public', 'models', f'{name}.glb'), texture_size)
    print('rig credits:', t.get('consumed_credits'))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('name')
    ap.add_argument('--prompt', required=True)
    ap.add_argument('--texture', default=None, help='texture prompt for the refine step')
    ap.add_argument('--polycount', type=int, default=8000)
    ap.add_argument('--texture-size', type=int, default=1024)
    ap.add_argument('--preview-only', action='store_true')
    ap.add_argument('--pose', choices=['a-pose', 't-pose'], help='for characters that will be rigged')
    ap.add_argument('--rig', choices=['biped', 'quadruped'], help='rig it and fetch a walking clip')
    ap.add_argument('--height-m', type=float, default=0, help='real height for rigging, in metres')
    ap.add_argument('--rig-task', help='only rig this earlier finished (refine) task')
    ap.add_argument('--preview-id', help='re-texture an earlier preview instead of making a new shape')
    a = ap.parse_args()

    work = os.path.join(ROOT, 'scripts', '.meshy')
    os.makedirs(work, exist_ok=True)
    if a.rig_task:
        rig(a.name, a.rig_task, a.rig or 'biped', a.height_m, work, a.texture_size)
        return
    body = {
        'mode': 'preview', 'prompt': a.prompt, 'ai_model': 'latest',
        'should_remesh': True, 'topology': 'triangle', 'target_polycount': a.polycount,
    }
    if a.pose:
        body['pose_mode'] = a.pose
    preview = a.preview_id or call('POST', API, body)['result']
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
    if a.rig:
        rig(a.name, task['id'], a.rig, a.height_m, work, a.texture_size)
    else:
        optimize(raw, os.path.join(ROOT, 'public', 'models', f'{a.name}.glb'), a.texture_size)


if __name__ == '__main__':
    main()
