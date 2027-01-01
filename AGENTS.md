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

`npm run check:steady` taps through the app in Chrome at three screen sizes and fails if anything moved.
Run it after every change to the interface. Add new screens to `parts` in `scripts/check-steady.mjs`.

## Checks

`npm run lint`, `npm test`, `npm run build` and `npm run check:steady`.
