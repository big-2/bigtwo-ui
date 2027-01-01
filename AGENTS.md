# Web client and apps

## Nothing on screen may move by itself

A tap, or something that finishes loading, must never move or resize anything else on the screen.
Only cards move, and only as part of the game.

- Content that changes sits in a space that already fits everything it can hold. Wrap it in `Steady`
  (`src/components/Steady.tsx`) with its longest alternatives, or give it one line with `truncate`.
- Something that may or may not show keeps its space, or sits over the page (`fixed` or `absolute`).
- While something loads, show the same layout without the values. Do not show a message that is later replaced.
- A picked item changes colour. It never changes font size, weight or padding. ESLint refuses the first two.
- Numbers that change use `figures` or `tabular-nums`, with a `min-w` when something follows them.

## Nothing may flash past

Go from one screen straight to the next. A screen or a text that shows for a moment on the way looks broken.

- Keep what is on screen until the next thing is ready ("Play again" keeps the results until the cards are
  dealt), or show the next screen's own layout at once (`Waiting`). Never pass through a third screen.
- Start from what is known: read stored state in the `useState` initialiser, not in an effect after the first paint.
- Text about waiting gets the class `late`, which shows it only after a second. Do not write "Loading…" without it.
- Do not change a button's label or dim it while its request is out. `.press` dims it after half a second.
- In a room, a tap shows its result at once, in the place that was tapped. The server's answer fills in the rest.

`npm run check:steady` taps through the app in Chrome at three screen sizes, also in a room with a
made-up server (`scripts/fake-room.mjs`), and fails if anything moved or flashed.
Run it after every change to the interface. Add new screens to `parts` in `scripts/check-steady.mjs`.

## Checks

`npm run lint`, `npm test`, `npm run build` and `npm run check:steady`.
