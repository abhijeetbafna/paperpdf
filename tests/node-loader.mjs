import fs from 'node:fs';
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread } from 'node:worker_threads';

const WORKER_SPECIFIER_SUFFIX = 'pdf.worker.min.mjs?url';

export async function resolve(specifier, context, nextResolve) {
  if (specifier.includes(WORKER_SPECIFIER_SUFFIX) || specifier.endsWith('pdf.worker.mjs?url')) {
    const resolvedWorker = await nextResolve('pdfjs-dist/legacy/build/pdf.worker.mjs', context);
    return {
      shortCircuit: true,
      url: `virtual-pdf-worker:${resolvedWorker.url}`,
    };
  }

  if (specifier === 'pdfjs-dist') {
    return nextResolve('pdfjs-dist/legacy/build/pdf.mjs', context);
  }

  if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL) {
    const hasExtension = /\.[a-zA-Z0-9]+(\?.*)?$/.test(specifier);
    if (!hasExtension) {
      const parentPath = context.parentURL.startsWith('file:')
        ? fileURLToPath(context.parentURL)
        : process.cwd();
      const parentDir = path.dirname(parentPath);
      const baseTarget = path.resolve(parentDir, specifier);

      const candidates = [
        `${baseTarget}.ts`,
        `${baseTarget}.tsx`,
        `${baseTarget}.mts`,
        `${baseTarget}.mjs`,
        `${baseTarget}.js`,
        path.join(baseTarget, 'index.ts'),
        path.join(baseTarget, 'index.tsx'),
        path.join(baseTarget, 'index.mjs'),
        path.join(baseTarget, 'index.js'),
      ];

      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return {
            shortCircuit: true,
            url: pathToFileURL(candidate).href,
          };
        }
      }
    }
  }

  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('virtual-pdf-worker:')) {
    const workerUrl = url.slice('virtual-pdf-worker:'.length);
    return {
      format: 'module',
      shortCircuit: true,
      source: `export default ${JSON.stringify(workerUrl)};\n`,
    };
  }

  return nextLoad(url, context);
}

if (isMainThread && !globalThis.__paperpdfLoaderRegistered) {
  globalThis.__paperpdfLoaderRegistered = true;
  register(import.meta.url, pathToFileURL('./'));
}
