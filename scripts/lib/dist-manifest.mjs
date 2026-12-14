/**
 * 给 `dist/` 写 package.json。
 *
 * 之前 dist 里只有散文件（demo.html / lens.css / lens.js / index.js / styles.css），
 * 想当第三方包用必须先手写包装：没有 exports、没有 peerDependencies，
 * `@lens/core` 还是 external bare import。这里按源码包的 manifest 生成一份
 * 指向**产物**的清单，`pnpm pack dist/react` 就能直接发布。
 */
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

async function readSource(root, dir) {
  return JSON.parse(await readFile(resolve(root, `packages/${dir}/package.json`), 'utf8'));
}

/** `workspace:*` 只对 pnpm workspace 有效；对外 manifest 要写成真实版本范围。 */
async function coreRange(root) {
  const {version} = await readSource(root, 'core');
  return `^${version}`;
}

/**
 * @param {string} root 仓库根
 * @param {'css'|'react'} which
 */
export async function writeDistManifest(root, which) {
  const source = await readSource(root, which);
  const core = await coreRange(root);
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
          // core 在产物里是 external bare import，宿主必须自己装。
          // 不能写 `workspace:*` —— 那是 pnpm 内部协议，npm 消费者解析不了。
          dependencies: {'@lens/core': core},
          peerDependencies: source.peerDependencies,
        };

  const path = resolve(root, 'dist', which, 'package.json');
  await writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`);
  return path;
}
