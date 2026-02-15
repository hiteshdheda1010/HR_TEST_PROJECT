# React + Electron + Vite Desktop Application

This is a desktop application built with React, Electron, and Vite.

## Getting Started

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

This will start the Vite dev server and launch the Electron app in development mode with DevTools open.

### Build

```bash
npm run build
```

This compiles the React app and Electron main process for production.

### Launch the Application

#### Option 1: Use the Launcher File (Easiest)
Double-click **`launch.bat`** in the project folder to start the application immediately.

#### Option 2: Use npm
```bash
npm start
```

#### Option 3: Build and Run
```bash
npm run build
npm start
```

## Project Structure

```
├── src/                    # React app source
│   ├── App.tsx
│   ├── main.tsx
│   └── ...
├── electron/               # Electron main process
│   ├── main.ts            # Main window creation
│   └── preload.ts         # Preload script
├── public/                # Static assets
├── dist/                  # Built React app (production)
├── dist-electron/         # Built Electron main process
├── launch.bat             # Windows launcher script
├── vite.config.ts         # Vite configuration
├── tsconfig.electron.json # TypeScript config for Electron
└── package.json           # Project dependencies and scripts
```

## Features

- ✨ React 19 with TypeScript
- ⚡ Vite for fast development and building
- 🖥️ Electron for desktop application
- 🔒 Context isolation for security
- 🛠️ Development tools enabled in dev mode

## Scripts

- `npm run dev` - Start development server and Electron app
- `npm start` - Launch the built application
- `npm run build` - Build for production
- `npm run lint` - Run ESLint
- `npm run preview` - Preview the built React app

## Notes

- The application uses context isolation for security (Node.js integration disabled)
- DevTools are automatically opened in development mode
- The app will automatically reload when you make changes to the React code during development

Enjoy building your desktop application!

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
