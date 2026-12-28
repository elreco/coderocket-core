// Best-effort prevention for common pasted credentials. This is not a DLP guarantee.
export function containsCredential(value: unknown): boolean {
  const text = typeof value === 'string' ? value : JSON.stringify(value) || ''
  return /(?:\b\d{4,18}:(?:TEST|LIVE):[\w-]{10,}|\b\d{6,15}:[A-Za-z0-9_-]{30,}|\b(?:sk-(?:proj-)?|(?:sk|rk)_(?:test|live)_|whsec_|gh[pousr]_|github_pat_|GOCSPX-|re_)[\w-]{20,}|-{5}BEGIN [\w ]*PRIVATE KEY-{5}|https?:\/\/[^\s/@:]+:[^\s/@]+@|https?:\/\/(?:[\w-]+\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+|https:\/\/(?:hooks\.slack\.com\/services|hooks\.zapier\.com\/hooks\/catch)\/[^\s"]+|\b(?:ntn_|xox[baprs]-|pat[A-Za-z0-9]{12,}\.)[A-Za-z0-9_-]{10,}|\bBearer\s+[\w.~-]{20,})/i.test(
    text,
  )
}
