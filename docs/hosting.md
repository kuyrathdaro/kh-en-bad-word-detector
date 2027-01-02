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
5. Connect GitHub to the Space, as described below.
6. Open `https://your-name-your-space.hf.space/health`. It should say `{"status":"ok"}`.

### Connect GitHub to the Space

The workflow `.github/workflows/deploy-space.yml` copies `main` to the Space after each merge.
Set it up once. A phone browser is enough.

1. **Make a token.** On Hugging Face, open Settings, then Access Tokens, and create a new
   **fine-grained** token. Under the repository permissions pick only your Space and tick
   write access to its contents. This is a second token, not the dataset one. Copy it.
2. **Give it to GitHub.** In this repository on GitHub open Settings, then Secrets and
   variables, then Actions. On the **Secrets** tab add `HF_SPACE_TOKEN` and paste the token.
3. **Name the Space.** On the **Variables** tab next to it add `HF_SPACE` with your Hugging
   Face name and the Space's name, for example `your-name/your-space`, not the full link.
4. **Do the first copy.** Open the Actions tab, choose **Copy to Hugging Face Space**, and press
   **Run workflow**.

From then on every merge to `main` uploads the latest files to the Space via the Hugging Face
Hub API (skipping `.github/` and `docs/*.gif`). To pause deploys, delete the `HF_SPACE` variable.

## 2. Netlify: the pages

1. Add a new site from this GitHub repository. `netlify.toml` has the build settings.
2. Add the environment variable `VITE_API_URL` with the Space's address:
   `https://your-name-your-space.hf.space`. Then deploy again.
3. Back in the Space, add the variable `WEB_ORIGINS` with the site's address, for example
   `https://your-site.netlify.app`. Without it, browsers block the pages from using the API.

The admin page is at `https://your-site.netlify.app/admin` (`#admin` also works).

## 3. The wedding site

Do this on the site's server, never in browser code, after saving the wish as waiting:

1. Send the wish to `https://your-name-your-space.hf.space/v1/check` (or `/v1/check/batch` for
   up to 50 wishes at once) with `X-API-Key` set to your `API_KEY` or an API key created in
   `/admin` → **API keys**, and a timeout of about 60 seconds.
2. `flagged: false`: show the wish. `flagged: true`: keep it hidden for the couple to decide.
3. No answer, or anything but a 200: leave it waiting and try again in a minute, because the
   Space may be waking up. Never treat an error as "fine".

Admin changes (training data and API keys) are cached in memory and synced with `DATA_REPO`.
Run one copy of the API only so cached keys and rate limits stay consistent.

## 4. Optional: Mirror or load the model from ModelScope

Hugging Face is the default, and you don't need ModelScope unless you want a backup model
mirror (e.g., faster downloads in Asia).

1. Create an account on the international site [modelscope.ai](https://www.modelscope.ai)
   (separate from `modelscope.cn`) and generate an access token.
2. In [`notebooks/finetune_xlmr.ipynb`](../notebooks/finetune_xlmr.ipynb), add
   `MODELSCOPE_API_TOKEN` to Colab Secrets and set `PUSH_MODELSCOPE = True` in the optional
   ModelScope cell to upload your trained model and `metrics.json`.
3. To load the model from ModelScope anywhere (`model_service`, Docker, or a Space):
   - Install the lightweight client: `pip install modelscope-hub`
   - Set `MODEL_HUB=modelscope` and `MODEL=your-name/your-model` (or `MODEL=modelscope:your-name/your-model`)
   - Optionally set `MODELSCOPE_API_TOKEN` if the ModelScope model repo is private, or
     `MODELSCOPE_ENDPOINT=https://www.modelscope.cn` if using the China site.

## 5. Optional: Mirror or load the model from Kaggle Models

You can also mirror your trained model to [Kaggle Models](https://www.kaggle.com/models)
(useful if you train on Kaggle's free GPU or want another backup mirror).

1. Generate an API token at `https://www.kaggle.com/settings/api` (`KAGGLE_API_TOKEN`).
   Inside a Kaggle Notebook, `kagglehub` authenticates automatically with no token needed.
2. In [`notebooks/finetune_xlmr.ipynb`](../notebooks/finetune_xlmr.ipynb), set
   `PUSH_KAGGLE = True` and `KAGGLE_HANDLE = "your-name/xlmr-kh-en-wish-moderator/transformers/default"`
   in the optional Kaggle cell to upload your trained model and `metrics.json`.
3. To load the model from Kaggle Models anywhere (`model_service`, Docker, or a Space):
   - Install the lightweight client: `pip install kagglehub`
   - Set `MODEL_HUB=kaggle` and `MODEL=your-name/xlmr-kh-en-wish-moderator/transformers/default`
     (or `MODEL=kaggle:your-name/xlmr-kh-en-wish-moderator/transformers/default`)
   - Optionally set `MODEL_REVISION=1` to pin a version (empty = latest), and `KAGGLE_API_TOKEN`
     if the Kaggle model is private.


