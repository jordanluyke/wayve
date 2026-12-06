# Wayve

Time-scheduled audio signals. Add tones with a frequency, waveform, delay, duration, volume, and pan, then play them together.

Angular 22, standalone components, signals, and zoneless change detection. Vitest for unit tests. Sass and Font Awesome, with the same dark UI tokens as the other frontends. Conventions for new work are in `AGENTS.md`.

## Setup

```bash
npm i
npm run dev
```

Open `http://localhost:4200/`.

```bash
npm test
npm run build
```

The production build is written to `dist/wayve/browser`. `public/CNAME` is copied there for GitHub Pages (`wayve.jordanluyke.com`).

```bash
npm run deploy
```

Deploy builds that folder and pushes it to the existing `gh-pages` branch. It does not switch your current branch.

## Shared links

A link can preload tones. `start=true` used to begin playback immediately. Browsers now block audio until you interact with the page, so that link loads the tones and waits for play.

```
https://wayve.jordanluyke.com/?entries=[{"frequency":528},{"frequency":531}]&start=true
```

`frequency` is enough, and it has to be above 0 Hz and at most 24000 Hz. These fields are also accepted: `oscillationType` (`sine`, `square`, `triangle`, `sawtooth`), `delayAmount`, `delayUnit` (`ms`, `s`, `m`, `h`), `durationAmount`, `durationUnit`, `volume` (`0`–`100`), and `pan` (`-1`–`1`). Leave duration empty, or set it to 0, to hold a tone until pause. A broken `entries` value shows an error, and tones that cannot be read are skipped. Copy link writes the current tones back into a URL.

## Playback

- The audio context is created and resumed in the play gesture, including the `webkitAudioContext` fallback.
- iOS treats Web Audio as a ringer sound, so the silent switch mutes it. Play asks for a media playback session first, which stays audible with the ringer off.
- Each tone fades in and out so it does not click.
- Full volume peaks below full scale, and a compressor on the master output keeps stacked tones from hard-clipping.
- The elapsed clock follows the audio context, so it pauses when the device suspends playback.
- Returning to the tab resumes the context if a tone is still running.
