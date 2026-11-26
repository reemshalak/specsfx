# SpecsFX Studio web: studio, library and live sync

The page has three sections:
- **Studio:** a three.js 3D view of the product, pedestal and backdrop, with move/rotate/scale gizmos (W/E/R), light orbs and sliders, a camera frame and ratio, a timeline (drag presets in; move, resize and remove clips; play) and templates.
- **Library:** big cards with filters, search, a spinning 3D detail view and downloads.
- **Shots:** a storyboard of your takes.

It pairs automatically with the Lens on the shared code **DEMO**. Use **Change code** to switch.


A static page (`index.html`, `app.js`) that:

- **lists your takes**: every shot the Lens sends with "Send to library" lands as `shots/<id>.json` in a Supabase Storage bucket. Each card shows the product, ratio, length, date and preset clips, with download links for the manifest and the product `.glb`.
- **live-syncs the studio**: one row in the `scene_state` table, keyed by a 4-letter session code, holds the product, position (x/y/z cm), turn, scale, backdrop, lights and clips. Drag, turn or resize the product on the page and the Lens eases to it. Move it in the Lens and the page follows.

With no keys the page runs in **sample mode**: it shows clearly labelled sample cards, a "Sync not connected" pill, and a studio view that only changes this page.

## 1. Supabase setup (once)

Create a free project at supabase.com, then run this in **SQL Editor**:

```sql
-- live studio state, one row per session code
create table if not exists public.scene_state (
  code        text primary key check (code ~ '^[A-Z0-9]{4}$'),
  product     text,
  x real, y real, z real,
  rot_y       real default 0,
  scale       real default 1,
  backdrop    text,
  key_light   real, fill_light real, rim_light real,
  clips       jsonb default '[]'::jsonb,
  real_world  boolean default false,
  updated_by  text check (updated_by in ('lens','web')),
  rev         bigint default 0,
  updated_at  timestamptz default now()
);
alter table public.scene_state enable row level security;
-- demo policy: anyone with the anon key can read and write. The session code is the shared
-- secret; tighten this (auth, expiry) before a public launch.
create policy "scene_state anon read"   on public.scene_state for select to anon using (true);
create policy "scene_state anon insert" on public.scene_state for insert to anon with check (true);
create policy "scene_state anon update" on public.scene_state for update to anon using (true) with check (true);
-- push changes to the web page instantly (Realtime)
alter publication supabase_realtime add table public.scene_state;

-- library bucket: public read, anon uploads into shots/ and products/
insert into storage.buckets (id, name, public) values ('specsfx-library', 'specsfx-library', true)
on conflict (id) do nothing;
create policy "library anon upload" on storage.objects for insert to anon
  with check (bucket_id = 'specsfx-library' and (storage.foldername(name))[1] in ('shots','products'));
create policy "library anon read" on storage.objects for select to anon
  using (bucket_id = 'specsfx-library');
```

Optionally, upload the product models once so the **Product .glb** buttons work. Put them in the bucket as `products/SodaCan.glb`, `products/SerumBottle.glb` and `products/PerfumeBottle.glb`, taken from `Assets/GeneratedMeshes/`. Without them the button links to a missing file.

## 2. Keys (never committed)

| Where | File | Keys |
|---|---|---|
| Lens | `Assets/Scripts/ConfigLocal.ts` (gitignored; template `ConfigExample.ts`) | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_BUCKET` |
| Web | `web/config.local.js` (gitignored; template `config.example.js`) | the same three values |

Use the project URL and the **anon** key from Project Settings → API. Never use the service-role key.

## 3. Run

```bash
python3 -m http.server 8765   # from the repo root, so the page can load the product models from ../Assets/GeneratedMeshes
```

Open http://localhost:8765/web/. Product models load from `../Assets/GeneratedMeshes/` first, then from the bucket's `products/` folder, then fall back to a simple stand-in shape. The data in `web/data.js` comes from the Lens; regenerate it with `node tools/export_web_data.mjs`.

- **Pair:** both sides default to **DEMO**, so there's nothing to type. The Lens Shots tab shows `Web sync code DEMO · connected`.
- **Deploy:** drag the `web/` folder onto Netlify, or run `vercel deploy web`. Add `config.local.js` to that deployment only, never to git.

## How the sync works

- **Lens → web:** about every 0.5 s the Lens builds its scene row. When the row changed, it upserts it, at most once a second (`POST /rest/v1/scene_state?on_conflict=code`, `updated_by = 'lens'`). The page gets it through Supabase Realtime.
- **Web → Lens:**
  - The page upserts at most 5 times a second, with `updated_by = 'web'` and `rev` set to a millisecond timestamp.
  - The Lens polls the row about once a second over InternetModule, which works in the Lens Studio preview. When it sees a newer `rev` written by the web, it eases position, rotation and scale over about half a second, and switches product, backdrop and lights.
  - On a device, the poll can be replaced by a Realtime WebSocket subscription; the row format stays the same.
- **Offline:** the Lens logs `[SpecsFX][Sync] … offline? retrying quietly` once and backs off from 5 s to 30 s. The page keeps changes locally and shows the state in its pill.
- **Logs:** `[SpecsFX][Sync]` in the Lens log and in the browser console.

## Tests without keys

- `SYNC01_LiveSync` (LEAF, Lens side) checks that, with no keys, sync is off quietly. It checks that the code shows in Shots, that `sceneRow()` describes the scene, and that a web-written row eases the product to the new x, turn and scale and switches the backdrop and key light.
- `SYNC02_LiveRoundTrip` (LEAF, needs keys, with the page open on the same code) runs the real round trip. The Lens moves the product and switches the backdrop, and the page receives it. The page sets x, turn, backdrop and adds a Snow clip, and the Lens eases to it.

## Free 3D generation (Hugging Face Spaces, no card)

The Lens ("Describe a product" and "From photo" in the Product tab) and the web studio ("Make a product in 3D") both call one Supabase Edge Function, `gen3d` ([supabase/functions/gen3d/index.ts](../supabase/functions/gen3d/index.ts)).

**What `gen3d` calls.** It uses free public Hugging Face Spaces through `npm:@gradio/client`:

| Input | Path |
|---|---|
| Photo | `tencent/Hunyuan3D-2` (`/shape_generation`) → if busy or erroring, `trellis-community/TRELLIS` (`/generate_and_extract_glb`) |
| Text | `black-forest-labs/FLUX.1-schnell` (`/infer`) makes a clean product image → then the photo path |

The official Hunyuan3D-2 Space has text-to-3D switched off, and its texture step was broken when tested on 2026-11-26. So results are **untextured meshes**, and the apps give them a material.

**Jobs and polling:**
- `{mode, prompt|imageUrl}` returns a `jobId` straight away while the job runs in the background.
- Post `{jobId}` every 4 s. It answers `RUN`, then `DONE` with `url`, or `FAIL` with `reason`.
- The GLB is saved to `specsfx-library/products/gen-<jobId>.glb`. The result marker goes to `products/jobs/<jobId>.done.json` or `.fail.json`.

**Fallbacks:**

| Step | Text prompt | Photo |
|---|---|---|
| 1 | Spaces (above) | Spaces (above) |
| 2 | Snap3D through the Remote Service Gateway | Tripo3D, if `TRIPO_API_KEY` has credits |
| 3 | The bundled model stays | The bundled model stays |

Logs: `[SpecsFX][Gen3D]` in the Lens and the function, `[SpecsFX][Web]` on the page.

**Speed and quota:**
- A text job (FLUX, then Hunyuan) took about 13 s when tested. A photo job took about 4 s plus queue time.
- Spaces run on free ZeroGPU quota. Without a token you share a small anonymous allowance, and it runs out fast: it was used up after a few test runs.
- A free Hugging Face **read token** gives a larger daily allowance tied to your account.

### 1. Free Hugging Face token (no card)
1. Sign up at huggingface.co. An email address is enough.
2. Go to **Settings → Access Tokens → Create new token**, choose type **Read**, and create it.
3. Keep it to yourself: it goes only into Supabase in step 3, never into the repo or a chat.

### 2. Supabase CLI (once)

```bash
brew install supabase/tap/supabase
```

```bash
supabase login
```

```bash
supabase link --project-ref cchapydovpouxbedfdmb
```

### 3. Secret + deploy
Run this in your own terminal, typing your token after `=`:

```bash
supabase secrets set HF_TOKEN=your-hf-read-token
```

```bash
supabase functions deploy gen3d
```

The token is optional: without it, the function calls the Spaces anonymously. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are given to the function automatically.

### 4. Check it

```bash
curl -s -X POST "https://cchapydovpouxbedfdmb.supabase.co/functions/v1/gen3d" -H "Content-Type: application/json" -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $SUPABASE_ANON_KEY" -d '{"mode":"text","prompt":"neon energy drink can"}'
```

This returns `{"ok":true,"status":"RUN","jobId":"…"}`. Post `{"jobId":"…"}` until `DONE`.

**Local test against the live Spaces (no deploy):**

```bash
SUPABASE_URL=… SUPABASE_ANON_KEY=… deno run -A supabase/functions/gen3d/index.ts
```

This serves on :8000; post the same JSON. With only the anon key, results can still be written under `products/`.

**Image-to-3D input:** the uploaded sample photo, `products/serum-sample.jpg` in the bucket, or `TRIPO_SAMPLE_IMAGE_URL` from `ConfigLocal.ts` when it's set.
