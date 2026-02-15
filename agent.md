# Project: HR_TEST4 Home (React + Electron + Vite)

## Overview
This is a desktop application built with **React 19**, **Electron**, and **Vite**. It uses **TypeScript** for type safety.
The project is set up to run as a desktop application with a React-based frontend.

## Tech Stack
- **Framework**: React 19
- **Build Tool**: Vite
- **Desktop Runtime**: Electron
- **Language**: TypeScript
- **Styling**: CSS (Modules or potentially Tailwind if configured, currently looks like standard CSS/SCSS)
- **State Management**: (Check if Redux/Zustand is used, currently standard React state implied)

## File Structure

```
d:\Test\HR\HR_TEST4 Home 14-2\HR_TEST4 Home\HR_TEST\HR_TEST
├── electron/               # Electron main process source code
│   ├── main.ts             # Main process entry point
│   └── preload.ts          # Preload script for IPC
├── src/                    # React renderer process source code
│   ├── components/         # Reusable UI components
│   ├── assets/             # Images, fonts, etc.
│   ├── hooks/              # Custom React hooks
│   ├── types/              # TypeScript type definitions
│   ├── utils/              # Utility functions
│   ├── App.tsx             # Main Application component
│   └── main.tsx            # React entry point
├── dist/                   # Production build output (React)
├── dist-electron/          # Production build output (Electron)
├── public/                 # Static assets copied to build
├── scripts/                # Build/Utility scripts
├── package.json            # Dependencies and scripts include
├── tsconfig.json           # TypeScript configuration
└── vite.config.ts          # Vite configuration
```

## Setup & Commands

- **Install Dependencies**: `npm install`
- **Development**: `npm run dev` (Starts Vite server and Electron app concurrently)
- **Build**: `npm run build` (Builds React app and Electron main process)
- **Start Production**: `npm start` (Runs the built Electron app)
- **Lint**: `npm run lint`

## Guidelines for AI Agents

1.  **Code Style**:
    - Use Functional Components with Hooks.
    - Strictly type all props and state using TypeScript interfaces/types.
    - Avoid `any` types; strictly define data structures.
    - Use `async/await` for asynchronous operations.

2.  **Electron/React Communication**:
    - Use `preload.ts` and `contextBridge` for secure IPC communication.
    - Do not enable `nodeIntegration` in the renderer process.

3.  **File Naming**:
    - Components: PascalCase (e.g., `MyComponent.tsx`)
    - Utilities/Hooks: camelCase (e.g., `useCustomHook.ts`, `formatDate.ts`)

4.  **Error Handling**:
    - Implement proper error boundaries in React.
    - Log errors in the Electron main process for debugging.

5.  **Git**:
    - **Note**: Git is currently NOT INSTALLED on this environment.
    - Once installed, follow standard git flow (feature branches, PRs).
