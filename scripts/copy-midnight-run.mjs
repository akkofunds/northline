import { cpSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../games/midnight-run/dist/', import.meta.url));
const destination = fileURLToPath(new URL('../dist/midnight-run/', import.meta.url));
mkdirSync(destination, { recursive: true });
cpSync(source, destination, { recursive: true });
console.log('Midnight Run available at /midnight-run/');
