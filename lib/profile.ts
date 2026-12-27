import { z } from 'zod'
import { ensure } from './base'
import { containsCredential } from './credentials'
import { tg } from './telegram'

const commands = z
  .array(
    z
      .object({
        command: z.string().regex(/^[a-z0-9_]{1,32}$/),
        description: z.string().trim().min(1).max(256),
      })
      .strict(),
  )
  .max(100)
  .refine((rows) => new Set(rows.map((r) => r.command)).size === rows.length)
const changes = z
  .object({
    name: z.string().trim().min(1).max(64).optional(),
    short_description: z.string().trim().max(120).optional(),
    description: z.string().trim().max(512).optional(),
    commands: commands.optional(),
    photo: z.string().max(138000).nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0)

// The editor always produces a 640 x 640 baseline JPEG from a new canvas.
// Reject other formats, multipart filenames, metadata segments and oversized inputs.
function upload(jpeg: string) {
  ensure(/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/.test(jpeg), 'photo')
  const buf = Buffer.from(jpeg.slice(23), 'base64')
  ensure(
    buf.length > 100 && buf.readUInt16BE() === 0xffd8 && buf.readUInt16BE(buf.length - 2) === 0xffd9,
    'photo',
  )
  let frame = false,
    scan = false
  for (let at = 2; at + 4 <= buf.length - 2;) {
    const marker = buf.readUInt16BE(at),
      size = buf.readUInt16BE(at + 2)
    ensure(size >= 2 && at + size + 2 <= buf.length - 2, 'photo')
    ensure([0xffe0, 0xffdb, 0xffc0, 0xffc2, 0xffc4, 0xffdd, 0xffda].includes(marker), 'photo')
    if (marker === 0xffc0 || marker === 0xffc2) {
      ensure(
        !frame && size >= 8 && buf.readUInt16BE(at + 5) === 640 && buf.readUInt16BE(at + 7) === 640,
        'photo',
      )
      frame = true
    }
    if (marker === 0xffda) {
      scan = true
      break
    }
    at += size + 2
  }
  ensure(frame && scan, 'photo')
  const body = new FormData()
  body.set('photo', JSON.stringify({ type: 'static', photo: 'attach://portrait' }))
  body.set('portrait', new Blob([new Uint8Array(buf)], { type: 'image/jpeg' }), 'portrait.jpg')
  return body
}

async function currentPhoto(token: string, user_id: number) {
  const result = await tg(token, 'getUserProfilePhotos', { user_id, limit: 1 })
  const thumb = result.photos?.[0]?.[0]
  if (!thumb) return null
  const file = await tg(token, 'getFile', { file_id: thumb.file_id })
  ensure(file.file_size <= 120000 && /^photos\/[\w-]+\.jpg$/.test(file.file_path), 'photo')
  const r = await fetch('https://api.telegram.org/file/bot' + token + '/' + file.file_path, {
    redirect: 'error',
    signal: AbortSignal.timeout(4500),
  })
  ensure(r.ok, 'photo')
  const bytes = Buffer.from(await r.arrayBuffer())
  ensure(bytes.length <= 120000 && bytes[0] === 255 && bytes[1] === 216, 'photo')
  return 'data:image/jpeg;base64,' + bytes.toString('base64')
}

// A locally configured token can be reassigned to another project at any time.
// Bind writes to the identity that the user actually previewed.
export async function profile(token: string | undefined, request: unknown) {
  ensure(token, 'token')
  const input = z
    .union([
      z.object({ read: z.literal(true) }).strict(),
      z
        .object({
          target: z.string().regex(/^\d+$/),
          changes,
        })
        .strict(),
    ])
    .parse(request)
  const me = await tg(token, 'getMe')
  ensure(me.is_bot && Number.isSafeInteger(me.id), 'identity')
  const target = String(me.id)
  if ('read' in input) {
    const [about, bio, menu, photo] = await Promise.all([
      tg(token, 'getMyDescription'),
      tg(token, 'getMyShortDescription'),
      tg(token, 'getMyCommands'),
      currentPhoto(token, me.id).catch(() => undefined),
    ])
    return {
      target,
      username: me.username,
      name: me.first_name,
      description: about.description,
      short_description: bio.short_description,
      commands: menu,
      photo,
    }
  }
  ensure(target === input.target, 'identity', 409)
  const { photo, ...text } = input.changes
  ensure(!containsCredential(text), 'credential')
  const body = photo == null ? null : upload(photo)
  const calls = {
    name: 'setMyName',
    short_description: 'setMyShortDescription',
    description: 'setMyDescription',
    commands: 'setMyCommands',
  }
  const done: string[] = []
  try {
    for (const [key, value] of Object.entries(text)) {
      await tg(token, calls[key as keyof typeof calls], { [key]: value })
      done.push(key)
    }
    if (photo !== undefined) {
      if (body) await tg(token, 'setMyProfilePhoto', body)
      else await tg(token, 'removeMyProfilePhoto')
      done.push('photo')
    }
  } catch {
    return { done, complete: false }
  }
  return { done, complete: true }
}
