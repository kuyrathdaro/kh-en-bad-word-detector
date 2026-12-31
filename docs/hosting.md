# Putting it online for free

Two parts on two hosts:

| Part | Host | Files |
|---|---|---|
| API and model | Hugging Face **Gradio Space** on ZeroGPU | `app.py`, `requirements.txt`, top of `README.md` |
| Check and admin pages | **Netlify** static site | `web/`, `netlify.toml` |

The pages hold no secrets. The admin types the password, and it goes only to the API.

## What to know first

- Hugging Face's docs say free accounts can host up to 2 Gradio Spaces on ZeroGPU, if the
  email is verified and the account is over 30 days old. Docker Spaces need a paid plan.
- **Checks from the website and other apps run on the Space's CPU.** GPU time is limited to a
  few minutes a day per caller, so wedding wishes would stop being checked when it ran out.
  Only the Space's own page uses the GPU.
- ZeroGPU is meant for GPU apps. If Hugging Face changes its rules, the `Dockerfile` runs the
  same API on any other Docker host with at least 2 GB of memory.
- A free Space sleeps when nobody uses it. The first check after that fails or is slow while
  it wakes up.

## 1. Hugging Face: the API

1. Create a **private dataset**, for example `detector-data`. Admin changes are kept there,
   because the Space loses its own files at every restart. It is free, keeps a history, and
   `examples.csv` goes straight into the training notebook. The API refuses to start if the
   dataset is public, because examples can be real messages.
2. Create a fine-grained **access token** that can write to that dataset only.
3. Create a **Space**: SDK Gradio, hardware ZeroGPU, visibility public.
4. In the Space's settings add these **secrets**:
   - `API_KEY`: a long random text. Your apps send it.
   - `ADMIN_PASSWORD`: 12 or more characters.
   - `HF_TOKEN`: the token from step 2.

   and this **variable**: `DATA_REPO`, for example `your-name/detector-data`.
5. Push this repository to the Space. The first push needs `--force`, because it replaces the
   placeholder files the new Space starts with:
   `git push --force https://huggingface.co/spaces/your-name/your-space main`
6. Open `https://your-name-your-space.hf.space/health`. It should say `{"status":"ok"}`.

## 2. Netlify: the pages

1. Add a new site from this GitHub repository. `netlify.toml` has the build settings.
2. Add the environment variable `VITE_API_URL` with the Space's address:
   `https://your-name-your-space.hf.space`. Then deploy again.
3. Back in the Space, add the variable `WEB_ORIGINS` with the site's address, for example
   `https://your-site.netlify.app`. Without it, browsers block the pages from using the API.

The admin page is at `https://your-site.netlify.app/#admin`.

## 3. The wedding site

Do this on the site's server, never in browser code, after saving the wish as waiting:

1. Send the wish to `https://your-name-your-space.hf.space/v1/check` with the `X-API-Key`
   header and a timeout of about 60 seconds.
2. `flagged: false`: show the wish. `flagged: true`: keep it hidden for the couple to decide.
3. No answer, or anything but a 200: leave it waiting and try again in a minute, because the
   Space may be waking up. Never treat an error as "fine".

The word list is read at start. Run one copy of the API only: a second would not see the
first's changes.
