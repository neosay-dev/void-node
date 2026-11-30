# VOID NODE

A local canvas for text, sticky notes, images, links, groups, and connections. Boards and images are saved in this browser using IndexedDB. Export JSON to back up a board or move it to another browser.

Use Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

- Double-click the canvas to create text; double-click a card to edit it.
- Drag cards to move them. Shift-click or drag a selection rectangle to select several.
- Drag a card's circular port onto another card to connect them. Double-click a connection to label it.
- Drag a card's bottom-right corner to resize it. Moving a group also moves cards fully inside it.
- Paste or drop images onto the canvas.
- Pan using Space + drag, the middle mouse button, or a trackpad. Use the zoom buttons or mouse wheel to zoom, and Fit to show the board.
- Open commands and search with Ctrl/Cmd + K. Use Ctrl/Cmd + Z to undo, Ctrl/Cmd + Shift + Z to redo, Ctrl/Cmd + D to duplicate, and Delete to remove a selection.
- Press Enter to edit a selected card, Escape to cancel editing, and Ctrl/Cmd + Enter to finish multiline text.
- Use arrow keys to navigate, Shift + arrow keys to move selected cards, and F to focus on selected cards and their neighbors.

The top panel provides import, export, theme, and viewport controls. Import replaces the board and can be undone. Invalid files leave the board intact. The save status reports storage failures; export a backup if saving fails. Clearing browser data removes local boards and images.

The site is published at http://void-node.c6t.ru/. The GitHub Actions workflow in `.github/workflows/pages.yml` tests, builds, and deploys pushes to `main`. GitHub Pages uses GitHub Actions as its publishing source. Vite uses relative asset URLs so the build works on both a custom domain and the GitHub Pages project path.
