# Wordlgen Generator (Electron)

Generate a standalone Wordlgen HTML file from a five-letter word. The app copies the HTML to your clipboard and opens it in your default browser.

## Development

- Install dependencies: `npm install`
- Run the app: `npm run start`

## Packaging (Windows)

- Build a portable .exe: `npm run dist`

The output will be placed in the `dist` folder.

## Notes

- The generated HTML is saved to your Documents folder with a timestamped file name.
- Only A–Z letters are accepted (exactly five characters).
