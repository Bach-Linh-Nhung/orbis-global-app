import { spawn } from 'node:child_process';

const procs = [
  spawn('npm', ['--workspace', 'apps/api', 'run', 'dev'], { stdio: 'inherit', shell: true }),
  spawn('npm', ['--workspace', 'apps/web', 'run', 'dev'], { stdio: 'inherit', shell: true }),
];

process.on('SIGINT', () => {
  for (const p of procs) p.kill('SIGINT');
  process.exit(0);
});
