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

`src/app/lib/math.ts` is tested by `test/app/lib/math.spec.ts`.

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

## Styles

Sass. Global classes are `.btn`, `.btn-ready`, `.btn-ghost`, `.form-control`, and `.icon`. Tokens live in `src/styles/_variables.scss` and as CSS variables on `:root`. Icons are Font Awesome.

## Audio

- Create and resume the `AudioContext` inside the play click, before any await
- `start=true` loads the tones and waits for play
- Schedule tones on the audio clock. Elapsed time reads `currentTime`
- Envelopes stay above zero gain. Volume `0` and pan `0` are real values
- A finite tone may already be scheduled to stop, so a second `stop()` must be caught

## Accessibility

Meet WCAG AA: contrast, visible focus, labels on every control, and a disabled play control when nothing can play.
