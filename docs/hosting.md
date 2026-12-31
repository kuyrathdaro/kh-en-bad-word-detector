# Putting it online

The `Dockerfile` holds everything in one container that listens on port 7860, or on `PORT`
if the host sets it. It runs on any Docker host.

## Where admin changes are kept

In a **private Hugging Face dataset**, as `words.csv` and `examples.csv`. Hosts like Spaces
lose files on their own disk at every restart. A dataset is free, keeps the history of every
change, and `examples.csv` goes straight into the training notebook. A database would be
another account to run for two small lists.

The app refuses to start if that dataset is public, because examples can be real messages.

## On Hugging Face Spaces

**Cost:** Hugging Face's Spaces overview says creating a Docker Space needs a paid plan (PRO
for a personal account), although the basic CPU has no hourly charge. Check
<https://huggingface.co/pricing> first.

1. Create a **private dataset**, for example `detector-data`.
2. Create a fine-grained **access token** that can write to that dataset only.
3. Create a **Docker Space** on the basic CPU.
4. In the Space's settings, add these **secrets**: `API_KEY`, `ADMIN_PASSWORD` (12 or more
   characters) and `HF_TOKEN` (the token). Add `DATA_REPO` as a variable, e.g.
   `your-name/detector-data`.
5. Push this repository to the Space. The first push needs `--force`, because it replaces the
   placeholder files the new Space starts with:
   `git push --force https://huggingface.co/spaces/your-name/your-space main`

The word list is read at start. Run one copy only: a second would not see the first's changes.

## Calling it from the wedding site

Do this on the site's server, after saving the wish as waiting:

1. Send the wish to `/v1/check` with the `X-API-Key` header and a timeout of about 60 seconds.
2. `flagged: false`: show the wish. `flagged: true`: keep it hidden for the couple to decide.
3. No answer, or a 5xx: leave it waiting and try again in a minute. A sleeping host needs time
   to wake up, and answers 503 while the model loads. Never treat an error as "fine".
