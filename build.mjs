import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { benchmark, budgets, samples } from './docs/samples.js'
import { files } from './site-files.mjs'

const docs = new URL('./docs/', import.meta.url)
export async function buildSite(root) {
  const source = await readdir(docs, { withFileTypes: true })
  if (source.length !== files.size || source.some(item => !item.isFile() || !files.has(item.name))) {
    throw new Error('Unexpected docs/ contents')
  }
  const payloads = new Map()
  for (const {id} of samples) for (const budget of budgets) {
    const name = 'api/bench/' + id + '-' + budget + '.json'
    payloads.set(name, JSON.stringify(await benchmark(id, budget)))
  }
  const directories = ['', 'api/', 'api/bench/']
  const allowed = new Set([...directories, ...files.keys(), ...payloads.keys()])
  // Reject stale files and links rather than deleting an unknown output tree.
  for (const relative of directories) {
    const target = new URL(relative, root)
    const path = new URL(target.href.replace(/\/$/, ''))
    await mkdir(path).catch(error => { if (error.code !== 'EEXIST') throw error })
    if (!(await lstat(path)).isDirectory()) throw new Error('Expected a regular build directory')
    for (const item of await readdir(target, { withFileTypes: true })) {
      const name = relative + item.name + (item.isDirectory() ? '/' : '')
      if (!allowed.has(name) || (!item.isFile() && !item.isDirectory()) ||
          (item.isFile() && (await lstat(new URL(name, root))).nlink !== 1)) {
        throw new Error('Unexpected build file. Use a clean output directory.')
      }
    }
  }
  for (const name of files.keys()) await writeFile(new URL(name, root), await readFile(new URL(name, docs)))
  for (const [name, result] of payloads) await writeFile(new URL(name, root), result)
}
if (import.meta.main) await buildSite(new URL('./dist/', import.meta.url))
