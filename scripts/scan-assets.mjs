/**
 * 扫描 docs/public 下的听力音频与真题 PDF，生成站内资料清单。
 *
 * 为什么需要这一步：纯静态站点无法在运行时读取目录，所以构建前把
 * docs/public/audio 与 docs/public/pdfs 里的文件做成一份 JSON 清单，
 * 资料馆页面据此渲染"已上传 / 待上传"的真实状态，避免点开 404。
 */
import { existsSync } from 'node:fs'
import { readdir, stat, mkdir, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const publicDir = join(projectRoot, 'docs', 'public')
const outFile = join(projectRoot, 'docs', '.vitepress', 'theme', 'data', 'assets.generated.json')

const groups = [
  { kind: 'pdf', dir: join(publicDir, 'pdfs'), exts: ['.pdf'] },
  { kind: 'audio', dir: join(publicDir, 'audio'), exts: ['.mp3', '.m4a', '.wav', '.ogg', '.flac'] }
]

async function walk(dir) {
  if (!existsSync(dir)) return []
  const files = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await walk(full)))
    else files.push(full)
  }
  return files
}

const manifest = { generatedAt: new Date().toISOString(), pdf: [], audio: [] }

for (const group of groups) {
  const files = (await walk(group.dir)).filter((file) =>
    group.exts.includes(extname(file).toLowerCase())
  )
  const entries = await Promise.all(
    files.map(async (file) => {
      const info = await stat(file)
      const path = '/' + relative(publicDir, file).split(sep).join('/')
      return { path, name: basename(file), size: info.size }
    })
  )
  entries.sort((a, b) => a.path.localeCompare(b.path, 'zh-CN'))
  manifest[group.kind] = entries
}

await mkdir(dirname(outFile), { recursive: true })
await writeFile(outFile, JSON.stringify(manifest, null, 2) + '\n', 'utf8')

console.log(
  `[assets] pdf ${manifest.pdf.length} 个，audio ${manifest.audio.length} 个 -> ${relative(projectRoot, outFile)}`
)