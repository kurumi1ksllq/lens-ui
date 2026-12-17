/**
 * 给 `dist/` 写 package.json。
 *
 * 按源码包的 manifest 生成一份指向**产物**的清单：两套产物都自包含
 * （core 已内联），`pnpm add file:<repo>/dist/react` / `file:<repo>/dist/css`
 * 就能直接装，不需要任何未发布的 registry 包。
 */
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

async function readSource(root, dir) {
  return JSON.parse(await readFile(resolve(root, `packages/${dir}/package.json`), 'utf8'));
}

/**
 * @param {string} root 仓库根
 * @param {'css'|'react'} which
 */
export async function writeDistManifest(root, which) {
  const source = await readSource(root, which);
  const base = {
    name: source.name,
    version: source.version,
    description: source.description,
    type: 'module',
    license: source.license,
  };

  const manifest =
    which === 'css'
      ? {
          ...base,
          main: './lens.js',
          exports: {
            '.': './lens.js',
            './lens.js': './lens.js',
            './lens.css': './lens.css',
            './package.json': './package.json',
          },
          sideEffects: ['*.css'],
          files: ['lens.js', 'lens.css'],
        }
      : {
          ...base,
          main: './index.js',
          exports: {
            '.': './index.js',
            './styles.css': './styles.css',
            './package.json': './package.json',
          },
          sideEffects: ['*.css'],
          files: ['index.js', 'styles.css'],
          // core 已内联进 index.js（不发 npm，宿主拿不到 @lens/core），
          // 只剩 React 作为 peer 由宿主提供。
          peerDependencies: source.peerDependencies,
        };

  const path = resolve(root, 'dist', which, 'package.json');
  await writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`);
  return path;
}
