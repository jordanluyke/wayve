You are an expert in TypeScript, Angular, and accessible web audio. You write functional, maintainable, and accessible code following Angular and TypeScript best practices.

## Running

```bash
npm run dev # ng serve
npm test # unit tests
npm run build # dist/wayve/browser, including public/CNAME
npm run deploy # push that build to the existing gh-pages branch
```

There is no backend. A shared link is the page URL plus an `entries` query parameter.

## Layout

```
src/app/pages/    routed pages, lazy-loaded
src/app/shared/   presentational components
src/app/core/     singleton services
src/app/lib/      pure helpers
src/styles.scss   global styles, buttons, and form controls
public/           static files, including CNAME
test/             unit tests, mirroring src/
```

Specs cover the lib helpers, `ToneSession`, and `WebAudioEngine`. Engine tests fake the audio context. Session tests inject `AUDIO_ENGINE`.

`@/` maps to `src/`.

## TypeScript

- Use strict type checking
- Prefer type inference when the type is obvious
- Avoid `any`; use `unknown` when the type is uncertain

## Angular

- Standalone components. Do not set `standalone: true`
- Do not set `changeDetection: ChangeDetectionStrategy.OnPush`. OnPush is the default
- Signals for state. `computed()` for derived state. Use `update` or `set`, never `mutate`
- `input()`, `output()`, and `model()` instead of the decorator equivalents
- `inject()` instead of constructor injection
- `@Service()` for singleton services, not `@Injectable({ providedIn: 'root' })`
- Native control flow (`@if`, `@for`, `@switch`)
- Class and style bindings. Do not use `ngClass` or `ngStyle`
- Host bindings belong in the component `host` object
- Lazy-load feature routes
- External templates and styles use paths relative to the component file
- Zoneless is the default. Do not add `zone.js` or call `provideZonelessChangeDetection()`

## Styles

Sass. Global classes are `.btn`, `.btn-ready`, `.btn-ghost`, `.form-control`, `.form-control.invalid`, `.icon`, `.banner`, `.banner.alert`, `.field-error`, `.sr-only`, and `.tone-grid`. Tokens live in `src/styles/_variables.scss` and as CSS variables on `:root`. Icons are Font Awesome.

## Tones

- Tone fields stay strings until they are scheduled. `parseNumber` accepts a decimal comma
- The list always ends with one `temp` draft row. A non-empty frequency commits it and appends a new blank row. Play, share, and validation ignore draft rows. An empty frequency on a draft is not an error
- `ToneSession` owns the list, playback, the one-time link load, and the clock. The page attaches the window and stops playback on destroy. Rows emit patches
- Updates and removes are ignored while playing, and the rows are disabled
- Volume and pan clamp on blur
- Sync native `<select>` values in `afterRenderEffect`. The browser shows the first option when the value is set before the options exist

## Links

- No `entries` param is a no-op. Invalid JSON or a non-array is the link error. Bad items are dropped
- `loadLink` runs once
- Share URLs omit draft rows, ids, and default fields, and always set `start=true`

## Audio

- Call `ensureContext()` synchronously inside the play click, then await `resume()`. Both stay on the gesture stack
- `start=true` loads the tones and waits for play
- On iOS, set `navigator.audioSession.type` to `playback` and start a one-sample silent buffer in that same gesture
- Schedule tones on the audio clock. Elapsed time reads `currentTime`
- Start playback with a short lookahead, and shift every tone by the same offset so a clock jump at context start cannot drop a short tone or pull tones apart
- If a schedule would land in the past, shift the whole plan forward
- Envelopes stay above zero gain. Volume `0` and pan `0` are real values
- Full volume is quadratic gain times `VOICE_HEADROOM` (`0.25`). The master compressor does the rest
- An empty or `0` duration holds until stop
- If `createStereoPanner` is missing, connect the gain node straight to the master
- A finite tone may already be scheduled to stop, so a second `stop()` must be caught

## Accessibility

Meet WCAG AA: contrast, visible focus, labels on every control, and a disabled play control when nothing can play. Invalid fields use `aria-invalid` and `aria-describedby`.
