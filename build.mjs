import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('dist',{recursive:true});
writeFileSync('dist/.keep','Vercel functions serve the application.\n');
