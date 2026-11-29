# BrilliMoves

BrilliMoves is a chess analysis and play website built with Next.js, React, TypeScript, Material UI, chess.js, and Stockfish 16.

## Requirements
- Node.js 20 LTS recommended (Node.js 18.17+ is required by Next.js 14)
- npm

## Run on Windows
1. Extract the ZIP file.
2. Open the extracted `BrilliMoves` folder in VS Code (the folder containing `package.json`).
3. In the VS Code terminal, run `npm.cmd install`. This avoids PowerShell's `npm.ps1` execution-policy issue.
4. Once installation finishes, run `npm.cmd run dev`.
5. Open the local URL shown in the terminal, usually http://localhost:3000.

The install script copies Stockfish's browser worker files into `public/stockfish` using Node.js, so it works on Windows without Bash. If the install script reports that Stockfish files were not found, share the full terminal error.

## Features
- Analyze PGN, Lichess game URLs, and the latest game for a chess.com username/profile
- Stockfish evaluations, best-move arrows, evaluation graph, and move classifications
- Play against Stockfish at adjustable difficulty
- Daily/next Lichess puzzles with hints
- Save analyzed games in the current browser using IndexedDB

Saved games stay in the browser and are not synced across devices. Lichess and chess.com imports and puzzle loading require an internet connection.
